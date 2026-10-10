/**
 * Medicine schedules and dose states.
 *
 * Everything is in the cared-for person's local time (the circle's timezone):
 * a dose is "8:00 am on 10 October" where they live, wherever the family
 * checking on it happens to be.
 */

export type Schedule =
  | { kind: "daily"; times: string[] }
  | { kind: "weekdays"; days: number[]; times: string[] } // 0 = Sunday
  | { kind: "every"; everyDays: number; times: string[] }; // counted from the start date

export interface MedicineLike {
  id: string;
  schedule: Schedule;
  startDate: string; // YYYY-MM-DD, local
  endDate: string | null; // last day of a course, inclusive
  unitsPerDose: number;
}

export interface Dose {
  id: string; // `${medicineId}@${date}T${time}`
  medicineId: string;
  date: string;
  time: string; // HH:MM local
  /** Minutes since local midnight. */
  minute: number;
}

export type DoseStatus = "upcoming" | "due" | "taken" | "taken_late" | "skipped" | "missed";

/** A dose can be marked from 30 minutes before its time. */
export const DUE_FROM_MIN = 30;
/** After two hours unmarked it counts as missed (it can still be marked taken, as "late"). */
export const MISSED_AFTER_MIN = 120;
/** Marking more than 3 hours early needs a confirmation: it's probably the wrong dose. */
export const EARLY_CONFIRM_MIN = 180;

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const isTime = (t: string) => TIME.test(t);
export const toMinute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Does this medicine have doses on this date? */
export function activeOn(m: MedicineLike, date: string): boolean {
  if (date < m.startDate) return false;
  if (m.endDate && date > m.endDate) return false;
  const s = m.schedule;
  if (s.kind === "daily") return true;
  if (s.kind === "weekdays") return s.days.includes(weekdayOf(date));
  return daysBetween(m.startDate, date) % s.everyDays === 0;
}

export function dosesOn(m: MedicineLike, date: string): Dose[] {
  if (!activeOn(m, date)) return [];
  return [...new Set(m.schedule.times)]
    .sort()
    .map((time) => ({ id: `${m.id}@${date}T${time}`, medicineId: m.id, date, time, minute: toMinute(time) }));
}

export function parseDoseId(id: string): { medicineId: string; date: string; time: string } | null {
  const m = /^(.+)@(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(id);
  return m ? { medicineId: m[1]!, date: m[2]!, time: m[3]! } : null;
}

/** Local date and minute for a moment, given the timezone's UTC offset in minutes. */
export function localNow(now: Date, offsetMin: number): { date: string; minute: number } {
  const local = new Date(now.getTime() + offsetMin * 60_000);
  return { date: local.toISOString().slice(0, 10), minute: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

export interface DoseLog {
  status: "taken" | "skipped";
  /** Local date and minute the dose was actually taken (or skipped). */
  atDate: string;
  atMinute: number;
}

/** Minutes from the scheduled time to `at` (negative = before). Works across midnight. */
function offset(dose: Dose, at: { date: string; minute: number }): number {
  return daysBetween(dose.date, at.date) * 1440 + at.minute - dose.minute;
}

export function statusOf(dose: Dose, log: DoseLog | undefined, now: { date: string; minute: number }): DoseStatus {
  if (log?.status === "skipped") return "skipped";
  if (log?.status === "taken") return offset(dose, { date: log.atDate, minute: log.atMinute }) > MISSED_AFTER_MIN ? "taken_late" : "taken";
  const d = offset(dose, now);
  if (d > MISSED_AFTER_MIN) return "missed";
  if (d >= -DUE_FROM_MIN) return "due";
  return "upcoming";
}

/** How many units a day this medicine uses on average, for refill forecasts. */
export function unitsPerDay(m: MedicineLike): number {
  const s = m.schedule;
  const perDoseDay = new Set(s.times).size * m.unitsPerDose;
  if (s.kind === "daily") return perDoseDay;
  if (s.kind === "weekdays") return (perDoseDay * new Set(s.days).size) / 7;
  return perDoseDay / s.everyDays;
}

/**
 * Days until the stock runs out, counting only days the medicine is still
 * prescribed. Null when it's not using stock.
 */
export function daysOfStock(m: MedicineLike, stock: number, today: string): number | null {
  const perDay = unitsPerDay(m);
  if (perDay <= 0) return null;
  const days = Math.floor(stock / perDay);
  if (m.endDate) return Math.min(days, Math.max(0, daysBetween(today, m.endDate) + 1));
  return days;
}

/** Is the stock going to run out before the course ends (or within `warnDays`, for ongoing medicines)? */
export function needsRefill(m: MedicineLike, stock: number, today: string, warnDays = 7): boolean {
  const perDay = unitsPerDay(m);
  if (perDay <= 0) return false;
  const lasts = Math.floor(stock / perDay);
  if (m.endDate) {
    const remaining = daysBetween(today, m.endDate) + 1;
    return lasts < remaining && lasts <= warnDays;
  }
  return lasts <= warnDays;
}
