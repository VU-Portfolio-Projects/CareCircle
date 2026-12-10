import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { DEMO_PASSWORD, seedCircle } from "../src/seed.js";
import { testPool } from "./db.js";

// 11:00 am IST on Saturday 10 October 2026.
let now = new Date("2026-10-10T05:30:00Z");
const db = testPool();
let app: ReturnType<typeof buildApp>["app"];

beforeEach(async () => {
  now = new Date("2026-10-10T05:30:00Z");
  await db.query("TRUNCATE circles CASCADE");
  await seedCircle(db, now);
  app = buildApp({ db, jwtSecret: "test", now: () => now }).app;
});
afterAll(() => db.end());

async function as(who: "lakshmi" | "priya" | "arjun") {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: `${who}@carecircle.app`, password: DEMO_PASSWORD } });
  return { authorization: `Bearer ${r.json().token}` };
}
const get = async (h: Record<string, string>, url: string) => (await app.inject({ url, headers: h })).json();
const post = (h: Record<string, string>, url: string, payload: unknown = {}) => app.inject({ method: "POST", url, headers: h, payload: payload as object });
const doseOf = (today: { doses: Array<{ id: string; time: string; status: string; medicine: { name: string } }> }, name: string, time: string) =>
  today.doses.find((d) => d.medicine.name === name && d.time === time)!;

describe("today", () => {
  it("shows the morning's doses, with this morning's amlodipine missed", async () => {
    const t = await get(await as("lakshmi"), "/today");
    expect(t.date).toBe("2026-10-10");
    expect(doseOf(t, "Metformin", "08:00").status).toBe("taken");
    expect(doseOf(t, "Amlodipine", "08:00").status).toBe("missed");
    expect(doseOf(t, "Amoxicillin", "14:00").status).toBe("upcoming");
    expect(t.next.medicine.name).toBe("Amoxicillin");
  });

  it("raises the alerts the family needs", async () => {
    const t = await get(await as("priya"), "/today");
    const kinds = t.alerts.map((a: { kind: string }) => a.kind);
    expect(kinds).toContain("missed"); // amlodipine
    expect(kinds).toContain("refill"); // atorvastatin, 5 left
    expect(kinds).toContain("companion"); // cardiology in 2 days, nobody going
    // The antibiotic course ends tomorrow with exactly enough left, so no refill nag for it.
    expect(t.alerts.some((a: { title: string }) => a.title.startsWith("Amoxicillin"))).toBe(false);
  });
});

describe("marking doses", () => {
  it("marks a dose once, takes stock once, even if two people tap at the same time", async () => {
    const [amma, priya] = [await as("lakshmi"), await as("priya")];
    const before = (await get(priya, "/medicines")).medicines.find((m: { name: string }) => m.name === "Amlodipine").stock;
    const id = encodeURIComponent(doseOf(await get(amma, "/today"), "Amlodipine", "08:00").id);
    const [a, b] = await Promise.all([post(amma, `/doses/${id}/taken`), post(priya, `/doses/${id}/taken`)]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect([a.json().replayed, b.json().replayed].sort()).toEqual([false, true]);
    const after = (await get(priya, "/medicines")).medicines.find((m: { name: string }) => m.name === "Amlodipine");
    expect(after.stock).toBe(before - 1);
    expect(doseOf(await get(amma, "/today"), "Amlodipine", "08:00").status).toBe("taken_late");
  });

  it("stays correct when many people tap the same dose at once", async () => {
    const people = [await as("lakshmi"), await as("priya"), await as("arjun")];
    const before = (await get(people[1]!, "/medicines")).medicines.find((m: { name: string }) => m.name === "Amlodipine").stock;
    const id = encodeURIComponent(doseOf(await get(people[0]!, "/today"), "Amlodipine", "08:00").id);
    const results = await Promise.all(Array.from({ length: 9 }, (_, i) => post(people[i % 3]!, `/doses/${id}/taken`)));
    expect(results.every((r) => r.statusCode === 200)).toBe(true);
    expect(results.filter((r) => r.json().replayed === false)).toHaveLength(1);
    expect((await get(people[1]!, "/medicines")).medicines.find((m: { name: string }) => m.name === "Amlodipine").stock).toBe(before - 1);
  });

  it("asks before marking a dose that's hours away", async () => {
    const amma = await as("lakshmi");
    const id = encodeURIComponent(doseOf(await get(amma, "/today"), "Metformin", "20:00").id);
    const r = await post(amma, `/doses/${id}/taken`);
    expect(r.statusCode).toBe(409);
    expect(r.json().error.message).toContain("isn't due until 8 pm");
    expect((await post(amma, `/doses/${id}/taken`, { confirmEarly: true })).statusCode).toBe(200);
  });

  it("needs a reason to skip, and records who skipped", async () => {
    const amma = await as("lakshmi");
    const id = encodeURIComponent(doseOf(await get(amma, "/today"), "Amlodipine", "08:00").id);
    expect((await post(amma, `/doses/${id}/skipped`, { reason: " " })).json().error.code).toBe("reason_required");
    expect((await post(amma, `/doses/${id}/skipped`, { reason: "Dizzy this morning" })).statusCode).toBe(200);
    const feed = await get(await as("arjun"), "/activity");
    expect(feed.items[0].text).toContain("Dizzy this morning");
  });

  it("refuses doses that were never prescribed, or are in the future", async () => {
    const amma = await as("lakshmi");
    const t = await get(amma, "/today");
    const medId = doseOf(t, "Metformin", "08:00").id.split("@")[0];
    expect((await post(amma, `/doses/${encodeURIComponent(`${medId}@2026-10-10T09:15`)}/taken`)).statusCode).toBe(404);
    expect((await post(amma, `/doses/${encodeURIComponent(`${medId}@2026-10-11T08:00`)}/taken`)).json().error.code).toBe("future_dose");
  });

  it("lets you undo within 15 minutes, and gives the stock back", async () => {
    const amma = await as("lakshmi");
    const id = encodeURIComponent(doseOf(await get(amma, "/today"), "Amlodipine", "08:00").id);
    await post(amma, `/doses/${id}/taken`);
    now = new Date(now.getTime() + 10 * 60_000);
    expect((await post(amma, `/doses/${id}/undo`)).statusCode).toBe(204);
    await post(amma, `/doses/${id}/taken`);
    now = new Date(now.getTime() + 20 * 60_000);
    expect((await post(amma, `/doses/${id}/undo`)).json().error.code).toBe("too_late_to_undo");
    expect((await post(await as("priya"), `/doses/${id}/undo`)).statusCode).toBe(204); // caregivers can correct mistakes
  });
});

describe("permissions", () => {
  it("only caregivers can change medicines", async () => {
    const body = { name: "Pantoprazole", strength: "40 mg", schedule: { kind: "daily", times: ["07:30"] }, unitsPerDose: 1, startDate: "2026-10-10", stock: 30, pill: { shape: "oval", colors: ["#F2C94C"] } };
    expect((await post(await as("arjun"), "/medicines", body)).statusCode).toBe(403);
    expect((await post(await as("lakshmi"), "/medicines", body)).statusCode).toBe(403);
    expect((await post(await as("priya"), "/medicines", body)).statusCode).toBe(201);
  });
  it("Amma can't assign herself a companion; family can volunteer once", async () => {
    const appts = (await get(await as("priya"), "/appointments")).appointments;
    const cardio = appts.find((a: { title: string }) => a.title.startsWith("Cardiology"));
    expect((await post(await as("lakshmi"), `/appointments/${cardio.id}/companion`, { going: true })).statusCode).toBe(403);
    expect((await post(await as("arjun"), `/appointments/${cardio.id}/companion`, { going: true })).json().companion.name).toBe("Arjun Iyer");
    expect((await post(await as("priya"), `/appointments/${cardio.id}/companion`, { going: true })).json().error.code).toBe("taken");
  });
  it("can't read another circle's data", async () => {
    await seedCircle(db, now, { demo: { clockShiftMin: 0 } });
    const other = (await db.query("SELECT m.id FROM medicines m JOIN circles c ON c.id = m.circle_id WHERE c.is_demo LIMIT 1")).rows[0].id;
    const r = await post(await as("priya"), `/medicines/${other}/refill`, { units: 5 });
    expect(r.statusCode).toBe(404);
  });
});

describe("changing a schedule keeps history honest", () => {
  it("starts a new version today; last week still shows the old schedule", async () => {
    const priya = await as("priya");
    const meds = (await get(priya, "/medicines")).medicines;
    const metformin = meds.find((m: { name: string }) => m.name === "Metformin");
    const r = await app.inject({
      method: "PATCH",
      url: `/medicines/${metformin.id}`,
      headers: priya,
      payload: { ...metformin, schedule: { kind: "daily", times: ["08:00"] }, endDate: null },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().id).not.toBe(metformin.id);
    const today = await get(priya, "/today");
    expect(today.doses.filter((d: { medicine: { name: string } }) => d.medicine.name === "Metformin").map((d: { time: string }) => d.time)).toEqual(["08:00"]);
    expect(doseOf(today, "Metformin", "08:00").status).toBe("taken"); // this morning's mark moved across
    const lastWeek = await get(priya, "/today?date=2026-10-03");
    expect(lastWeek.doses.filter((d: { medicine: { name: string } }) => d.medicine.name === "Metformin")).toHaveLength(2);
    const updated = (await get(priya, "/medicines")).medicines.find((m: { name: string }) => m.name === "Metformin");
    expect(updated.week.flatMap((w: { doses: unknown[] }) => w.doses).length).toBeGreaterThan(7); // history includes the old version
  });
});
