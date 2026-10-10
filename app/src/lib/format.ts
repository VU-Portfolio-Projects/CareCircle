export function timeLabel(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export const timeFromHHMM = (t: string) => timeLabel(Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)));

/** Morning / Afternoon / Evening / Night, the way people talk about medicine times. */
export function partOfDay(minute: number): string {
  if (minute < 12 * 60) return "Morning";
  if (minute < 17 * 60) return "Afternoon";
  if (minute < 21 * 60) return "Evening";
  return "Night";
}

const longDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("en-IN", { weekday: "narrow", timeZone: "UTC" });
export const dateLabel = (iso: string) => longDate.format(new Date(`${iso}T00:00:00Z`));
export const dayLetter = (iso: string) => shortDay.format(new Date(`${iso}T00:00:00Z`));

export function ago(iso: string, now = new Date()): string {
  const min = Math.round((now.getTime() - Date.parse(iso)) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export const firstName = (n: string) => n.split(" ")[0] ?? n;

/** "1 tablet", "2 tablets", "½ tablet". */
export function amount(units: number, form: string): string {
  const n = units === 0.5 ? "½" : units === 1.5 ? "1½" : String(units);
  return `${n} ${form}${units > 1 ? "s" : ""}`;
}

/** Groups doses into time slots: everything Amma takes at 8 am is one moment, not five. */
export function slots<T extends { minute: number }>(items: T[]): Array<{ minute: number; items: T[] }> {
  const map = new Map<number, T[]>();
  for (const i of items) map.set(i.minute, [...(map.get(i.minute) ?? []), i]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([minute, list]) => ({ minute, items: list }));
}

export function scheduleWords(s: { kind: string; times: string[]; days?: number[]; everyDays?: number }): string {
  const times = s.times.map(timeFromHHMM).join(", ");
  if (s.kind === "daily") return `Every day at ${times}`;
  if (s.kind === "weekdays") {
    const names = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
    return `${(s.days ?? []).map((d) => names[d]).join(", ")} at ${times}`;
  }
  return `Every ${s.everyDays} days at ${times}`;
}
