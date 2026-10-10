import { buildApp } from "./app.js";
import { openDb } from "./db.js";
import { seed } from "./seed.js";

// DEMO_NOW pins the clock to a moment (it then runs forward normally), so the demo can be shown at lunchtime at 2 am.
const startedAt = Date.now();
const pinned = process.env.DEMO_NOW ? Date.parse(process.env.DEMO_NOW) : NaN;
const now = Number.isFinite(pinned) ? () => new Date(pinned + (Date.now() - startedAt)) : () => new Date();

const db = openDb(process.env.DATABASE_PATH ?? "carecircle.db");
if (process.env.SEED_DEMO !== "false" && seed(db, now())) console.log("Seeded demo data. Sign in as priya@carecircle.app / carecircle");

const secret = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
if (secret === "dev-only-secret-change-me" && process.env.NODE_ENV === "production") throw new Error("Set JWT_SECRET in production.");

const { app } = buildApp({ db, jwtSecret: secret, now, corsOrigins: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : true, logger: true });
await app.listen({ port: Number(process.env.PORT ?? 4600), host: process.env.HOST ?? "0.0.0.0" });
