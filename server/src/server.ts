import { buildApp } from "./app.js";
import { createPool, migrate } from "./db.js";
import { clockFrom, readEnv } from "./env.js";
import { seedShared } from "./seed.js";

// Local API server. On Vercel the same app runs as a function (see api/index.ts at the repo root).
const env = readEnv();
const now = clockFrom(env.pinnedNow);
const db = createPool(env.databaseUrl);
await migrate(db, console.log);
if (process.env.SEED_DEMO !== "false" && (await seedShared(db, now()))) console.log("Seeded the shared demo circle. Sign in as priya@carecircle.app / carecircle");

const { app } = buildApp({ db, jwtSecret: env.jwtSecret, now, corsOrigins: env.corsOrigins, logger: true, prefix: "/api", demoHourlyLimit: env.demoHourlyLimit });
await app.listen({ port: Number(process.env.PORT ?? 4600), host: process.env.HOST ?? "127.0.0.1" });
