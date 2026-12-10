import { one, type Db } from "./db.js";
import { localNow } from "./domain/schedule.js";
import { seedCircle, type SeedRole } from "./seed.js";
import { HttpError } from "./service.js";

const IST = 330;
/** The demo is about the waking day. Outside these hours a new demo circle's clock is moved to lunchtime. */
const DAY_STARTS = 7 * 60;
const DAY_ENDS = 22 * 60;
const LUNCHTIME = 13 * 60 + 10;
/** Demo circles are deleted this long after they were created. */
export const DEMO_TTL_HOURS = 48;

/**
 * How far to move a new demo circle's clock so the visitor lands in a
 * believable part of Lakshmi's day. During the day in Kochi, not at all.
 * At night, forward to the next 1:10 pm: the clock then runs normally.
 */
export function demoClockShift(now: Date): number {
  const { minute } = localNow(now, IST);
  if (minute >= DAY_STARTS && minute < DAY_ENDS) return 0;
  return (LUNCHTIME - minute + 1440) % 1440;
}

/**
 * Creates a private demo circle for one visitor: a fresh copy of Lakshmi's
 * circle, written relative to now, so it always shows a day in progress and
 * nobody else's taps change it.
 */
export async function createDemoCircle(db: Db, now: Date, hourlyLimit: number) {
  const recent = await one<{ n: number }>(db, "SELECT count(*)::int AS n FROM circles WHERE is_demo AND created_at > now() - interval '1 hour'");
  if ((recent?.n ?? 0) >= hourlyLimit) throw new HttpError(429, "demo_busy", "A lot of people are trying the demo right now. Try again in a few minutes.");
  const clockShiftMin = demoClockShift(now);
  return seedCircle(db, new Date(now.getTime() + clockShiftMin * 60_000), { demo: { clockShiftMin } });
}

export const isSeedRole = (r: unknown): r is SeedRole => r === "patient" || r === "caregiver" || r === "family";

/** Deletes demo circles older than the TTL. Safe to run any number of times. */
export async function cleanupDemoCircles(db: Db): Promise<number> {
  const r = await db.query(`DELETE FROM circles WHERE is_demo AND created_at < now() - make_interval(hours => $1)`, [DEMO_TTL_HOURS]);
  return r.rowCount ?? 0;
}
