import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { demoMember } from "@/lib/server/accounts";
import { cleanupDemoCircles, createDemoCircle, demoClockShift } from "@/lib/server/demo";
import { CareService, HttpError } from "@/lib/server/service";
import { testPool } from "./db";

const db = testPool();
let now = new Date("2026-10-10T05:30:00Z"); // 11 am in Kochi
const svc = new CareService(db, () => now);

beforeEach(async () => {
  now = new Date("2026-10-10T05:30:00Z");
  await db.query("TRUNCATE circles CASCADE");
});
afterAll(() => db.end());

describe("per-visitor demo circles", () => {
  it("gives each visitor their own circle, so one visitor's taps don't change another's", async () => {
    const a = await svc.me((await createDemoCircle(db, now, 300)).users.patient.id);
    const b = await svc.me((await createDemoCircle(db, now, 300)).users.patient.id);
    expect(a.circleId).not.toBe(b.circleId);
    expect(a.isDemo).toBe(true);
    const amlo = async (me: typeof a) => (await svc.today(me)).doses.find((d) => d.medicine.name === "Amlodipine")!;
    await svc.markTaken(a, (await amlo(a)).id);
    expect((await amlo(a)).status).toBe("taken_late");
    expect((await amlo(b)).status).toBe("missed");
  });

  it("switches between the circle's three people, and only in a demo circle", async () => {
    const a = await svc.me((await createDemoCircle(db, now, 300)).users.caregiver.id);
    const arjun = await svc.me(await demoMember(db, a, "family"));
    expect(arjun.name).toBe("Arjun Iyer");
    expect(arjun.circleId).toBe(a.circleId);
    const { seedCircle } = await import("@/lib/server/seed");
    const real = await seedCircle(db, now);
    await expect(demoMember(db, await svc.me(real.users.caregiver.id), "family")).rejects.toBeInstanceOf(HttpError);
  });

  it("moves a night-time visitor to lunchtime in Kochi, and leaves daytime alone", async () => {
    expect(demoClockShift(new Date("2026-10-10T05:30:00Z"))).toBe(0); // 11:00 am
    expect(demoClockShift(new Date("2026-10-10T20:30:00Z"))).toBe(13 * 60 + 10 - 2 * 60); // 2:00 am -> 1:10 pm
    expect(demoClockShift(new Date("2026-10-10T17:30:00Z"))).toBe(1440 - 23 * 60 + 13 * 60 + 10); // 11 pm -> 1:10 pm next day
    now = new Date("2026-10-10T20:30:00Z");
    const me = await svc.me((await createDemoCircle(db, now, 300)).users.caregiver.id);
    const t = await svc.today(me);
    expect(t.nowMinute).toBe(13 * 60 + 10);
    expect(t.summary.taken).toBeGreaterThan(0); // the morning already happened
    expect((await svc.circle(me)).clockShifted).toBe(true);
  });

  it("limits how many demo circles can be made in an hour", async () => {
    await createDemoCircle(db, now, 2);
    await createDemoCircle(db, now, 2);
    await expect(createDemoCircle(db, now, 2)).rejects.toThrow("A lot of people");
  });

  it("deletes demo circles after two days and keeps real ones", async () => {
    await createDemoCircle(db, now, 300);
    const fresh = await createDemoCircle(db, now, 300);
    await db.query("UPDATE circles SET created_at = now() - interval '49 hours' WHERE id <> $1", [fresh.circleId]);
    expect(await cleanupDemoCircles(db)).toBe(1);
    expect(await cleanupDemoCircles(db)).toBe(0);
    expect((await db.query("SELECT count(*)::int AS n FROM circles")).rows[0].n).toBe(1);
  });
});
