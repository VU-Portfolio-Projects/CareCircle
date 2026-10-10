import cors from "@fastify/cors";
import Fastify, { type FastifyRequest } from "fastify";
import { SignJWT, jwtVerify } from "jose";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db.js";
import { CareService, HttpError, type Me } from "./service.js";

declare module "fastify" {
  interface FastifyRequest {
    me?: Me;
  }
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${scryptSync(pw, salt, 32).toString("base64url")}`;
}
function checkPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(".");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, "base64url"), expected.length), expected);
}

export function buildApp({ db, jwtSecret, now, corsOrigins = true, logger = false }: { db: Db; jwtSecret: string; now?: () => Date; corsOrigins?: string[] | true; logger?: boolean }) {
  const app = Fastify({ logger });
  const svc = new CareService(db, now);
  const key = new TextEncoder().encode(jwtSecret);
  app.register(cors, { origin: corsOrigins, methods: ["GET", "POST", "PATCH", "DELETE"] });

  const auth = async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) throw new HttpError(401, "unauthenticated", "Sign in to continue.");
    try {
      const { payload } = await jwtVerify(h.slice(7), key, { algorithms: ["HS256"] });
      req.me = svc.me(String(payload.sub));
    } catch {
      throw new HttpError(401, "unauthenticated", "Your session has ended. Sign in again.");
    }
  };
  const pre = { preHandler: auth };

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message, detail: err.detail } });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: { code: "invalid_request", message: err.message } });
    req.log.error(err);
    return reply.code(500).send({ error: { code: "internal_error", message: "Something went wrong on our side. Try again." } });
  });

  app.get("/health", async () => ({ ok: true }));

  app.post("/auth/login", async (req) => {
    const b = z.object({ email: z.string().trim().toLowerCase(), password: z.string() }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, "invalid_request", "Enter your email and password.");
    const u = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(b.data.email) as { id: string; password_hash: string } | undefined;
    if (!u || !checkPassword(b.data.password, u.password_hash)) throw new HttpError(401, "invalid_credentials", "That email and password don't match.");
    const token = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(u.id).setIssuedAt().setExpirationTime("30d").sign(key);
    return { token, me: svc.me(u.id) };
  });

  app.get("/circle", pre, async (req) => svc.circle(req.me!));
  app.get<{ Querystring: { date?: string } }>("/today", pre, async (req) => {
    const d = req.query.date;
    return svc.today(req.me!, d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined);
  });
  app.get("/adherence", pre, async (req) => ({ days: svc.adherence(req.me!) }));

  app.post<{ Params: { id: string } }>("/doses/:id/taken", pre, async (req) => {
    const b = z.object({ confirmEarly: z.boolean().optional() }).safeParse(req.body ?? {});
    return svc.markTaken(req.me!, decodeURIComponent(req.params.id), { confirmEarly: b.success ? b.data.confirmEarly : false });
  });
  app.post<{ Params: { id: string } }>("/doses/:id/skipped", pre, async (req) => {
    const b = z.object({ reason: z.string() }).safeParse(req.body);
    return svc.markSkipped(req.me!, decodeURIComponent(req.params.id), b.success ? b.data.reason : "");
  });
  app.post<{ Params: { id: string } }>("/doses/:id/undo", pre, async (req, reply) => {
    svc.undo(req.me!, decodeURIComponent(req.params.id));
    return reply.code(204).send();
  });

  app.get("/medicines", pre, async (req) => ({ medicines: svc.medicines(req.me!) }));
  app.post("/medicines", pre, async (req, reply) => reply.code(201).send(svc.addMedicine(req.me!, req.body)));
  app.patch<{ Params: { id: string } }>("/medicines/:id", pre, async (req) => svc.updateMedicine(req.me!, req.params.id, req.body));
  app.post<{ Params: { id: string } }>("/medicines/:id/stop", pre, async (req, reply) => {
    svc.stopMedicine(req.me!, req.params.id);
    return reply.code(204).send();
  });
  app.post<{ Params: { id: string } }>("/medicines/:id/refill", pre, async (req) => {
    const b = z.object({ units: z.number() }).safeParse(req.body);
    return svc.refill(req.me!, req.params.id, b.success ? b.data.units : 0);
  });

  app.get("/appointments", pre, async (req) => ({ appointments: svc.appointments(req.me!) }));
  app.post("/appointments", pre, async (req, reply) => reply.code(201).send(svc.addAppointment(req.me!, req.body)));
  app.post<{ Params: { id: string } }>("/appointments/:id/companion", pre, async (req) => {
    const b = z.object({ going: z.boolean() }).safeParse(req.body);
    return svc.setCompanion(req.me!, req.params.id, b.success ? b.data.going : true);
  });

  // serverNow lets the app say "5 min ago" relative to the same clock that wrote the entries.
  app.get("/activity", pre, async (req) => ({ items: svc.activity(req.me!), serverNow: (now ?? (() => new Date()))().toISOString() }));

  return { app, svc };
}
