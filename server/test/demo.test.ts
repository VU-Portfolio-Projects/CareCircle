import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { cleanupDemoCircles, demoClockShift } from "../src/demo.js";
import { restoreUrl } from "../src/handler.js";
import { testPool } from "./db.js";

const db = testPool();
let now = new Date("2026-10-10T05:30:00Z"); // 11 am in Kochi
const build = (limit = 300) => buildApp({ db, jwtSecret: "test", now: () => now, prefix: "/api", demoHourlyLimit: limit }).app;

beforeEach(async () => {
  now = new Date("2026-10-10T05:30:00Z");
  await db.query("TRUNCATE circles CASCADE");
});
afterAll(() => db.end());

describe("per-visitor demo circles", () => {
  it("gives each visitor their own circle, so one visitor's taps don't change another's", async () => {
    const app = build();
    const a = (await app.inject({ method: "POST", url: "/api/demo", payload: { role: "patient" } })).json();
    const b = (await app.inject({ method: "POST", url: "/api/demo", payload: { role: "patient" } })).json();
    expect(a.me.circleId).not.toBe(b.me.circleId);
    expect(a.me.isDemo).toBe(true);
    const ha = { authorization: `Bearer ${a.token}` };
    const hb = { authorization: `Bearer ${b.token}` };
    const amlo = (t: { doses: Array<{ id: string; status: string; medicine: { name: string } }> }) => t.doses.find((d) => d.medicine.name === "Amlodipine")!;
    const ta = (await app.inject({ url: "/api/today", headers: ha })).json();
    await app.inject({ method: "POST", url: `/api/doses/${encodeURIComponent(amlo(ta).id)}/taken`, headers: ha, payload: {} });
    expect(amlo((await app.inject({ url: "/api/today", headers: ha })).json()).status).toBe("taken_late");
    expect(amlo((await app.inject({ url: "/api/today", headers: hb })).json()).status).toBe("missed");
  });

  it("switches between the circle's three people, and only in a demo circle", async () => {
    const app = build();
    const a = (await app.inject({ method: "POST", url: "/api/demo", payload: { role: "caregiver" } })).json();
    const r = await app.inject({ method: "POST", url: "/api/demo/switch", headers: { authorization: `Bearer ${a.token}` }, payload: { role: "family" } });
    expect(r.json().me.name).toBe("Arjun Iyer");
    expect(r.json().me.circleId).toBe(a.me.circleId);
    expect((await app.inject({ method: "POST", url: "/api/demo", payload: { role: "admin" } })).statusCode).toBe(400);
  });

  it("moves a night-time visitor to lunchtime in Kochi, and leaves daytime alone", async () => {
    expect(demoClockShift(new Date("2026-10-10T05:30:00Z"))).toBe(0); // 11:00 am
    expect(demoClockShift(new Date("2026-10-10T20:30:00Z"))).toBe(13 * 60 + 10 - 2 * 60); // 2:00 am -> 1:10 pm
    expect(demoClockShift(new Date("2026-10-10T17:30:00Z"))).toBe(1440 - 23 * 60 + 13 * 60 + 10); // 11 pm -> 1:10 pm next day
    now = new Date("2026-10-10T20:30:00Z");
    const app = build();
    const a = (await app.inject({ method: "POST", url: "/api/demo", payload: { role: "caregiver" } })).json();
    const t = (await app.inject({ url: "/api/today", headers: { authorization: `Bearer ${a.token}` } })).json();
    expect(t.nowMinute).toBe(13 * 60 + 10);
    expect(t.summary.taken).toBeGreaterThan(0); // the morning already happened
    const c = (await app.inject({ url: "/api/circle", headers: { authorization: `Bearer ${a.token}` } })).json();
    expect(c.clockShifted).toBe(true);
  });

  it("limits how many demo circles can be made in an hour", async () => {
    const app = build(2);
    for (let i = 0; i < 2; i++) expect((await app.inject({ method: "POST", url: "/api/demo", payload: { role: "patient" } })).statusCode).toBe(201);
    expect((await app.inject({ method: "POST", url: "/api/demo", payload: { role: "patient" } })).json().error.code).toBe("demo_busy");
  });

  it("deletes demo circles after two days and keeps real ones", async () => {
    const app = build();
    await app.inject({ method: "POST", url: "/api/demo", payload: { role: "patient" } });
    const fresh = (await app.inject({ method: "POST", url: "/api/demo", payload: { role: "patient" } })).json();
    await db.query("UPDATE circles SET created_at = now() - interval '49 hours' WHERE id <> $1", [fresh.me.circleId]);
    expect(await cleanupDemoCircles(db)).toBe(1);
    expect(await cleanupDemoCircles(db)).toBe(0);
    expect((await db.query("SELECT count(*)::int AS n FROM circles")).rows[0].n).toBe(1);
  });
});

describe("Vercel routing", () => {
  it("puts back the original path from the rewrite", () => {
    expect(restoreUrl("/api?__path=today")).toBe("/api/today");
    expect(restoreUrl("/api?__path=today&date=2026-10-03")).toBe("/api/today?date=2026-10-03");
    expect(restoreUrl("/api?__path=doses%2Fabc%2540x%2Ftaken")).toBe("/api/doses/abc%40x/taken");
    expect(restoreUrl("/api/health")).toBe("/api/health");
  });
});
