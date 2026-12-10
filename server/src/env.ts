import { z } from "zod";

const Env = z.object({
  DATABASE_URL: z.string().min(1, "Set DATABASE_URL to a Postgres connection string."),
  JWT_SECRET: z.string().optional(),
  DEMO_NOW: z.string().optional(),
  CORS_ORIGINS: z.string().optional(),
  DEMO_HOURLY_LIMIT: z.coerce.number().int().positive().default(300),
  NODE_ENV: z.string().optional(),
  VERCEL_ENV: z.string().optional(),
});

const DEV_SECRET = "dev-only-secret-change-me";

/** Reads and checks the environment once. Throws with a plain message when something required is missing. */
export function readEnv(source: NodeJS.ProcessEnv = process.env) {
  const r = Env.safeParse(source);
  if (!r.success) throw new Error(r.error.issues.map((i) => i.message).join(" "));
  const e = r.data;
  const production = e.NODE_ENV === "production" || e.VERCEL_ENV === "production" || e.VERCEL_ENV === "preview";
  const jwtSecret = e.JWT_SECRET ?? DEV_SECRET;
  if (production && (jwtSecret === DEV_SECRET || jwtSecret.length < 32)) throw new Error("Set JWT_SECRET (32+ characters) in production.");
  const pinned = e.DEMO_NOW ? Date.parse(e.DEMO_NOW) : NaN;
  return {
    databaseUrl: e.DATABASE_URL,
    jwtSecret,
    production,
    /** DEMO_NOW pins the clock to a moment, which then runs forward normally. For local demos and screenshots. */
    pinnedNow: Number.isFinite(pinned) ? pinned : null,
    corsOrigins: e.CORS_ORIGINS ? e.CORS_ORIGINS.split(",").map((s) => s.trim()) : production ? false : true,
    demoHourlyLimit: e.DEMO_HOURLY_LIMIT,
  } as const;
}
export type Env = ReturnType<typeof readEnv>;

export function clockFrom(pinnedNow: number | null): () => Date {
  if (pinnedNow == null) return () => new Date();
  const startedAt = Date.now();
  return () => new Date(pinnedNow + (Date.now() - startedAt));
}
