import cors from "@fastify/cors";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { checkPassword } from "./auth.js";
import { one, type Db } from "./db.js";
import { createDemoCircle, isSeedRole } from "./demo.js";
import { CareService, HttpError, publicMe, type Ctx } from "./service.js";

declare module "fastify" {
  interface FastifyRequest {
    me?: Ctx;
  }
}

export interface AppOptions {
  db: Db;
  jwtSecret: string;
  now?: () => Date;
  corsOrigins?: string[] | boolean;
  logger?: boolean;
  /** Every route lives under this prefix. "/api" locally and on Vercel; tests use "". */
  prefix?: string;
  demoHourlyLimit?: number;
}

export function buildApp({ db, jwtSecret, now = () => new Date(), corsOrigins = true, logger = false, prefix = "", demoHourlyLimit = 300 }: AppOptions) {
  const app = Fastify({ logger });
  const svc = new CareService(db, now);
  const key = new TextEncoder().encode(jwtSecret);
  app.register(cors, { origin: corsOrigins, methods: ["GET", "POST", "PATCH", "DELETE"] });

  const sign = (userId: string) => new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("30d").sign(key);

  const auth = async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) throw new HttpError(401, "unauthenticated", "Sign in to continue.");
    let sub: string;
    try {
      sub = String((await jwtVerify(h.slice(7), key, { algorithms: ["HS256"] })).payload.sub);
    } catch {
      throw new HttpError(401, "unauthenticated", "Your session has ended. Sign in again.");
    }
    req.me = await svc.me(sub);
  };
  const pre = { preHandler: auth };

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message, detail: err.detail } });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: { code: "invalid_request", message: err.message } });
    req.log.error(err);
    return reply.code(500).send({ error: { code: "internal_error", message: "Something went wrong on our side. Try again." } });
  });

  const routes = async (r: FastifyInstance) => {
    r.get("/health", async () => {
      await db.query("SELECT 1");
      return { ok: true };
    });

    r.post("/auth/login", async (req) => {
      const b = z.object({ email: z.string().trim().toLowerCase(), password: z.string() }).safeParse(req.body);
      if (!b.success) throw new HttpError(400, "invalid_request", "Enter your email and password.");
      const u = await one<{ id: string; password_hash: string }>(db, "SELECT id, password_hash FROM users WHERE lower(email) = $1", [b.data.email]);
      if (!u || !checkPassword(b.data.password, u.password_hash)) throw new HttpError(401, "invalid_credentials", "That email and password don't match.");
      return { token: await sign(u.id), me: publicMe(await svc.me(u.id)) };
    });

    // A fresh private copy of Lakshmi's circle for one visitor, signed in as the person they picked.
    r.post("/demo", async (req, reply) => {
      const role = (req.body as { role?: unknown } | undefined)?.role;
      if (!isSeedRole(role)) throw new HttpError(400, "invalid_request", "Pick who to try it as.");
      const circle = await createDemoCircle(db, now(), demoHourlyLimit);
      const id = circle.users[role].id;
      return reply.code(201).send({ token: await sign(id), me: publicMe(await svc.me(id)) });
    });

    // Inside a demo circle, switch to one of its other people without signing in again.
    r.post("/demo/switch", pre, async (req) => {
      const role = (req.body as { role?: unknown } | undefined)?.role;
      if (!isSeedRole(role)) throw new HttpError(400, "invalid_request", "Pick who to switch to.");
      if (!req.me!.isDemo) throw new HttpError(403, "forbidden", "Switching people only works in a demo circle.");
      const u = await one<{ id: string }>(db, "SELECT id FROM users WHERE circle_id = $1 AND role = $2 ORDER BY name LIMIT 1", [req.me!.circleId, role]);
      if (!u) throw new HttpError(404, "not_found", "Nobody in this circle has that role.");
      return { token: await sign(u.id), me: publicMe(await svc.me(u.id)) };
    });

    r.get("/circle", pre, async (req) => svc.circle(req.me!));
    r.get<{ Querystring: { date?: string } }>("/today", pre, async (req) => {
      const d = req.query.date;
      return svc.today(req.me!, d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined);
    });
    r.get("/adherence", pre, async (req) => ({ days: await svc.adherence(req.me!) }));

    r.post<{ Params: { id: string } }>("/doses/:id/taken", pre, async (req) => {
      const b = z.object({ confirmEarly: z.boolean().optional() }).safeParse(req.body ?? {});
      return svc.markTaken(req.me!, decodeURIComponent(req.params.id), { confirmEarly: b.success ? b.data.confirmEarly : false });
    });
    r.post<{ Params: { id: string } }>("/doses/:id/skipped", pre, async (req) => {
      const b = z.object({ reason: z.string() }).safeParse(req.body);
      return svc.markSkipped(req.me!, decodeURIComponent(req.params.id), b.success ? b.data.reason : "");
    });
    r.post<{ Params: { id: string } }>("/doses/:id/undo", pre, async (req, reply) => {
      await svc.undo(req.me!, decodeURIComponent(req.params.id));
      return reply.code(204).send();
    });

    r.get("/medicines", pre, async (req) => ({ medicines: await svc.medicines(req.me!) }));
    r.post("/medicines", pre, async (req, reply) => reply.code(201).send(await svc.addMedicine(req.me!, req.body)));
    r.patch<{ Params: { id: string } }>("/medicines/:id", pre, async (req) => svc.updateMedicine(req.me!, req.params.id, req.body));
    r.post<{ Params: { id: string } }>("/medicines/:id/stop", pre, async (req, reply) => {
      await svc.stopMedicine(req.me!, req.params.id);
      return reply.code(204).send();
    });
    r.post<{ Params: { id: string } }>("/medicines/:id/refill", pre, async (req) => {
      const b = z.object({ units: z.number() }).safeParse(req.body);
      return svc.refill(req.me!, req.params.id, b.success ? b.data.units : 0);
    });

    r.get("/appointments", pre, async (req) => ({ appointments: await svc.appointments(req.me!) }));
    r.post("/appointments", pre, async (req, reply) => reply.code(201).send(await svc.addAppointment(req.me!, req.body)));
    r.post<{ Params: { id: string } }>("/appointments/:id/companion", pre, async (req) => {
      const b = z.object({ going: z.boolean() }).safeParse(req.body);
      return svc.setCompanion(req.me!, req.params.id, b.success ? b.data.going : true);
    });

    // serverNow is the circle's own clock, so "5 min ago" matches the clock that wrote the entries.
    r.get("/activity", pre, async (req) => ({ items: await svc.activity(req.me!), serverNow: svc.clock(req.me!).toISOString() }));
  };
  app.register(routes, { prefix });

  return { app, svc };
}
