import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { login } from "@/lib/server/accounts";
import { DEMO_PASSWORD, seedCircle } from "@/lib/server/seed";
import { CareService, HttpError, type Ctx, type TodayView } from "@/lib/server/service";
import { testPool } from "./db";

// 11:00 am IST on Saturday 10 October 2026.
let now = new Date("2026-10-10T05:30:00Z");
const db = testPool();
const svc = new CareService(db, () => now);

beforeEach(async () => {
  now = new Date("2026-10-10T05:30:00Z");
  await db.query("TRUNCATE circles CASCADE");
  await seedCircle(db, now);
});
afterAll(() => db.end());

const as = async (who: "lakshmi" | "priya" | "arjun"): Promise<Ctx> => svc.me(await login(db, `${who}@carecircle.app`, DEMO_PASSWORD));
const doseOf = (t: TodayView, name: string, time: string) => t.doses.find((d) => d.medicine.name === name && d.time === time)!;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof HttpError) return e.code;
    throw e;
  }
};
const stockOf = async (me: Ctx, name: string) => (await svc.medicines(me)).find((m) => m.name === name)!.stock;

describe("signing in", () => {
  it("accepts the right password and refuses the wrong one", async () => {
    expect(await login(db, "PRIYA@carecircle.app", DEMO_PASSWORD)).toBeTruthy();
    expect(await code(login(db, "priya@carecircle.app", "nope"))).toBe("invalid_credentials");
  });
});

describe("today", () => {
  it("shows the morning's doses, with this morning's amlodipine missed", async () => {
    const t = await svc.today(await as("lakshmi"));
    expect(t.date).toBe("2026-10-10");
    expect(doseOf(t, "Metformin", "08:00").status).toBe("taken");
    expect(doseOf(t, "Amlodipine", "08:00").status).toBe("missed");
    expect(doseOf(t, "Amoxicillin", "14:00").status).toBe("upcoming");
    expect(t.next!.medicine.name).toBe("Amoxicillin");
  });

  it("raises the alerts the family needs", async () => {
    const t = await svc.today(await as("priya"));
    const kinds = t.alerts.map((a) => a.kind);
    expect(kinds).toContain("missed"); // amlodipine
    expect(kinds).toContain("refill"); // atorvastatin, 5 left
    expect(kinds).toContain("companion"); // cardiology in 2 days, nobody going
    // The antibiotic course ends tomorrow with exactly enough left, so no refill nag for it.
    expect(t.alerts.some((a) => a.title.startsWith("Amoxicillin"))).toBe(false);
  });
});

describe("marking doses", () => {
  it("marks a dose once, takes stock once, even if two people tap at the same time", async () => {
    const [amma, priya] = [await as("lakshmi"), await as("priya")];
    const before = await stockOf(priya, "Amlodipine");
    const id = doseOf(await svc.today(amma), "Amlodipine", "08:00").id;
    const [a, b] = await Promise.all([svc.markTaken(amma, id), svc.markTaken(priya, id)]);
    expect([a.replayed, b.replayed].sort()).toEqual([false, true]);
    expect(await stockOf(priya, "Amlodipine")).toBe(before - 1);
    expect(doseOf(await svc.today(amma), "Amlodipine", "08:00").status).toBe("taken_late");
  });

  it("stays correct when many people tap the same dose at once", async () => {
    const people = [await as("lakshmi"), await as("priya"), await as("arjun")];
    const before = await stockOf(people[1]!, "Amlodipine");
    const id = doseOf(await svc.today(people[0]!), "Amlodipine", "08:00").id;
    const results = await Promise.all(Array.from({ length: 9 }, (_, i) => svc.markTaken(people[i % 3]!, id)));
    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
    expect(await stockOf(people[1]!, "Amlodipine")).toBe(before - 1);
  });

  it("asks before marking a dose that's hours away", async () => {
    const amma = await as("lakshmi");
    const id = doseOf(await svc.today(amma), "Metformin", "20:00").id;
    await expect(svc.markTaken(amma, id)).rejects.toThrow("isn't due until 8 pm");
    expect((await svc.markTaken(amma, id, { confirmEarly: true })).replayed).toBe(false);
  });

  it("needs a reason to skip, and records who skipped", async () => {
    const amma = await as("lakshmi");
    const id = doseOf(await svc.today(amma), "Amlodipine", "08:00").id;
    expect(await code(svc.markSkipped(amma, id, " "))).toBe("reason_required");
    await svc.markSkipped(amma, id, "Dizzy this morning");
    expect((await svc.activity(await as("arjun")))[0]!.text).toContain("Dizzy this morning");
  });

  it("refuses doses that were never prescribed, or are in the future", async () => {
    const amma = await as("lakshmi");
    const medId = doseOf(await svc.today(amma), "Metformin", "08:00").id.split("@")[0];
    expect(await code(svc.markTaken(amma, `${medId}@2026-10-10T09:15`))).toBe("not_scheduled");
    expect(await code(svc.markTaken(amma, `${medId}@2026-10-11T08:00`))).toBe("future_dose");
  });

  it("lets you undo within 15 minutes, and gives the stock back", async () => {
    const amma = await as("lakshmi");
    const id = doseOf(await svc.today(amma), "Amlodipine", "08:00").id;
    const before = await stockOf(amma, "Amlodipine");
    await svc.markTaken(amma, id);
    now = new Date(now.getTime() + 10 * 60_000);
    await svc.undo(amma, id);
    expect(await stockOf(amma, "Amlodipine")).toBe(before);
    await svc.markTaken(amma, id);
    now = new Date(now.getTime() + 20 * 60_000);
    expect(await code(svc.undo(amma, id))).toBe("too_late_to_undo");
    expect(await code(svc.undo(await as("priya"), id))).toBe("ok"); // caregivers can correct mistakes
  });
});

describe("permissions", () => {
  const body = { name: "Pantoprazole", strength: "40 mg", schedule: { kind: "daily", times: ["07:30"] }, unitsPerDose: 1, startDate: "2026-10-10", stock: 30, pill: { shape: "oval", colors: ["#F2C94C"] } };
  it("only caregivers can change medicines", async () => {
    expect(await code(svc.addMedicine(await as("arjun"), body))).toBe("forbidden");
    expect(await code(svc.addMedicine(await as("lakshmi"), body))).toBe("forbidden");
    expect((await svc.addMedicine(await as("priya"), body)).name).toBe("Pantoprazole");
  });
  it("Amma can't assign herself a companion; family can volunteer once", async () => {
    const cardio = (await svc.appointments(await as("priya"))).find((a) => a.title.startsWith("Cardiology"))!;
    expect(await code(svc.setCompanion(await as("lakshmi"), cardio.id, true))).toBe("forbidden");
    expect((await svc.setCompanion(await as("arjun"), cardio.id, true)).companion!.name).toBe("Arjun Iyer");
    expect(await code(svc.setCompanion(await as("priya"), cardio.id, true))).toBe("taken");
  });
  it("can't touch another circle's data", async () => {
    await seedCircle(db, now, { demo: { clockShiftMin: 0 } });
    const other = (await db.query("SELECT m.id FROM medicines m JOIN circles c ON c.id = m.circle_id WHERE c.is_demo LIMIT 1")).rows[0].id;
    expect(await code(svc.refill(await as("priya"), other, 5))).toBe("not_found");
  });
});

describe("changing a schedule keeps history honest", () => {
  it("starts a new version today; last week still shows the old schedule", async () => {
    const priya = await as("priya");
    const metformin = (await svc.medicines(priya)).find((m) => m.name === "Metformin")!;
    const updated = await svc.updateMedicine(priya, metformin.id, { ...metformin, schedule: { kind: "daily", times: ["08:00"] }, endDate: null });
    expect(updated.id).not.toBe(metformin.id);
    const today = await svc.today(priya);
    expect(today.doses.filter((d) => d.medicine.name === "Metformin").map((d) => d.time)).toEqual(["08:00"]);
    expect(doseOf(today, "Metformin", "08:00").status).toBe("taken"); // this morning's mark moved across
    const lastWeek = await svc.today(priya, "2026-10-03");
    expect(lastWeek.doses.filter((d) => d.medicine.name === "Metformin")).toHaveLength(2);
    const now_ = (await svc.medicines(priya)).find((m) => m.name === "Metformin")!;
    expect(now_.week.flatMap((w) => w.doses).length).toBeGreaterThan(7); // history includes the old version
  });
});
