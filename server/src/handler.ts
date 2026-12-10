import type { IncomingMessage, ServerResponse } from "node:http";
import { attachDatabasePool } from "@vercel/functions";
import { buildApp } from "./app.js";
import { createPool, type Db } from "./db.js";
import { cleanupDemoCircles } from "./demo.js";
import { clockFrom, readEnv } from "./env.js";

/**
 * The Fastify app as a Vercel Function. Built once per function instance and
 * reused across requests (Fluid Compute), with one small Postgres pool.
 */
let ready: Promise<{ app: ReturnType<typeof buildApp>["app"]; db: Db }> | null = null;

function init() {
  ready ??= (async () => {
    const env = readEnv();
    const db = createPool(env.databaseUrl);
    attachDatabasePool(db);
    const { app } = buildApp({ db, jwtSecret: env.jwtSecret, now: clockFrom(env.pinnedNow), corsOrigins: env.corsOrigins, prefix: "/api", demoHourlyLimit: env.demoHourlyLimit });
    await app.ready();
    return { app, db };
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/**
 * Vercel rewrites /api/<path> to this function as /api?__path=<path>. Put the
 * original path back before Fastify routes the request.
 */
export function restoreUrl(url: string): string {
  const u = new URL(url, "http://x");
  const path = u.searchParams.get("__path");
  if (path == null) return url;
  u.searchParams.delete("__path");
  const qs = u.searchParams.toString();
  return `/api/${path.replace(/^\/+/, "")}${qs ? `?${qs}` : ""}`;
}

export async function handle(req: IncomingMessage, res: ServerResponse) {
  try {
    const { app } = await init();
    req.url = restoreUrl(req.url ?? "/");
    app.server.emit("request", req, res);
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: { code: "internal_error", message: "Something went wrong on our side. Try again." } }));
  }
}

/** Nightly job: delete demo circles past their two days. */
export async function cleanup() {
  const { db } = await init();
  return cleanupDemoCircles(db);
}
