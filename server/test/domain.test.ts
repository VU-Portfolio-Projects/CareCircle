import { describe, expect, it } from "vitest";
import { can } from "../src/domain/roles.js";
import { activeOn, addDays, daysOfStock, dosesOn, localNow, needsRefill, parseDoseId, statusOf, unitsPerDay, type MedicineLike } from "../src/domain/schedule.js";

const med = (o: Partial<MedicineLike> = {}): MedicineLike => ({ id: "m1", schedule: { kind: "daily", times: ["08:00", "20:00"] }, startDate: "2026-10-01", endDate: null, unitsPerDose: 1, ...o });

describe("which days have doses", () => {
  it("handles daily, weekly and every-n-days schedules", () => {
    expect(dosesOn(med(), "2026-10-10").map((d) => d.time)).toEqual(["08:00", "20:00"]);
    const sundays = med({ schedule: { kind: "weekdays", days: [0], times: ["13:30"] } });
    expect(activeOn(sundays, "2026-10-11")).toBe(true); // Sunday
    expect(activeOn(sundays, "2026-10-12")).toBe(false);
    const alternate = med({ schedule: { kind: "every", everyDays: 2, times: ["09:00"] } });
    expect(["2026-10-01", "2026-10-02", "2026-10-03"].map((d) => activeOn(alternate, d))).toEqual([true, false, true]);
  });
  it("respects the start and end of a course", () => {
    const course = med({ startDate: "2026-10-05", endDate: "2026-10-09" });
    expect(activeOn(course, "2026-10-04")).toBe(false);
    expect(activeOn(course, "2026-10-09")).toBe(true);
    expect(activeOn(course, "2026-10-10")).toBe(false);
  });
  it("gives every dose a stable id that can be parsed back", () => {
    const [d] = dosesOn(med(), "2026-10-10");
    expect(d!.id).toBe("m1@2026-10-10T08:00");
    expect(parseDoseId(d!.id)).toEqual({ medicineId: "m1", date: "2026-10-10", time: "08:00" });
    expect(parseDoseId("nonsense")).toBeNull();
  });
  it("ignores duplicate times", () => {
    expect(dosesOn(med({ schedule: { kind: "daily", times: ["08:00", "08:00"] } }), "2026-10-10")).toHaveLength(1);
  });
});

describe("dose status", () => {
  const [eight] = dosesOn(med(), "2026-10-10");
  const at = (hhmm: string, date = "2026-10-10") => ({ date, minute: Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) });
  it("is upcoming, then due from half an hour before, then missed after two hours", () => {
    expect(statusOf(eight!, undefined, at("07:20"))).toBe("upcoming");
    expect(statusOf(eight!, undefined, at("07:30"))).toBe("due");
    expect(statusOf(eight!, undefined, at("10:00"))).toBe("due");
    expect(statusOf(eight!, undefined, at("10:01"))).toBe("missed");
  });
  it("tells taken from taken late", () => {
    expect(statusOf(eight!, { status: "taken", atDate: "2026-10-10", atMinute: 8 * 60 + 25 }, at("12:00"))).toBe("taken");
    expect(statusOf(eight!, { status: "taken", atDate: "2026-10-10", atMinute: 11 * 60 }, at("12:00"))).toBe("taken_late");
  });
  it("works across midnight", () => {
    const [late] = dosesOn(med({ schedule: { kind: "daily", times: ["23:30"] } }), "2026-10-10");
    expect(statusOf(late!, undefined, at("00:30", "2026-10-11"))).toBe("due");
    expect(statusOf(late!, undefined, at("02:00", "2026-10-11"))).toBe("missed");
  });
  it("converts to local time", () => {
    expect(localNow(new Date("2026-10-10T20:00:00Z"), 330)).toEqual({ date: "2026-10-11", minute: 90 }); // 1:30 am IST
  });
});

describe("refills", () => {
  it("knows how fast each schedule uses stock", () => {
    expect(unitsPerDay(med())).toBe(2);
    expect(unitsPerDay(med({ schedule: { kind: "weekdays", days: [0], times: ["13:30"] } }))).toBeCloseTo(1 / 7);
    expect(unitsPerDay(med({ unitsPerDose: 0.5, schedule: { kind: "every", everyDays: 2, times: ["09:00"] } }))).toBe(0.25);
  });
  it("warns a week ahead for ongoing medicines", () => {
    expect(daysOfStock(med(), 10, "2026-10-10")).toBe(5);
    expect(needsRefill(med(), 14, "2026-10-10")).toBe(true);
    expect(needsRefill(med(), 16, "2026-10-10")).toBe(false);
  });
  it("doesn't nag about a course that will finish before the stock runs out", () => {
    const course = med({ endDate: addDays("2026-10-10", 2) }); // 3 more days, 6 doses
    expect(needsRefill(course, 6, "2026-10-10")).toBe(false);
    expect(needsRefill(course, 4, "2026-10-10")).toBe(true);
  });
});

describe("roles", () => {
  it("only lets caregivers change prescriptions", () => {
    expect(can("caregiver", "edit_medicines")).toBe(true);
    expect(can("family", "edit_medicines")).toBe(false);
    expect(can("patient", "edit_medicines")).toBe(false);
    expect(can("patient", "mark_dose")).toBe(true);
    expect(can("family", "mark_dose")).toBe(true);
  });
});
