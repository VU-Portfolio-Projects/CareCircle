import { z } from "zod";

const Env = z.object({
  SESSION_SECRET: z.string().optional(),
  DEMO_NOW: z.string().optional(),
  DEMO_HOURLY_LIMIT: z.coerce.number().int().positive().default(300),
  NODE_ENV: z.string().optional(),
  VERCEL_ENV: z.string().optional(),
});

const DEV_SECRET = "dev-only-secret-change-me-dev-only-secret";

/** Reads and checks the environment. Throws with a plain message when something required is missing. */
export function readEnv(source: NodeJS.ProcessEnv = process.env) {
  const e = Env.parse(source);
  const production = e.NODE_ENV === "production" || e.VERCEL_ENV === "production" || e.VERCEL_ENV === "preview";
  const sessionSecret = e.SESSION_SECRET ?? DEV_SECRET;
  if (production && (sessionSecret === DEV_SECRET || sessionSecret.length < 32)) throw new Error("Set SESSION_SECRET (32+ characters) in production.");
  const pinned = e.DEMO_NOW ? Date.parse(e.DEMO_NOW) : NaN;
  return {
    sessionSecret,
    production,
    /** DEMO_NOW pins the clock to a moment, which then runs forward. For local demos, screenshots and browser tests only. */
    pinnedNow: Number.isFinite(pinned) ? pinned : null,
    demoHourlyLimit: e.DEMO_HOURLY_LIMIT,
  } as const;
}

const startedAt = Date.now();
export function clockFrom(pinnedNow: number | null): () => Date {
  if (pinnedNow == null) return () => new Date();
  return () => new Date(pinnedNow + (Date.now() - startedAt));
}
