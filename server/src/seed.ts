import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "./auth.js";
import { tx, type Db } from "./db.js";
import { addDays, dosesOn, localNow, type Schedule } from "./domain/schedule.js";
import type { MedicineInput } from "./service.js";

export const DEMO_PASSWORD = "carecircle";
const IST = 330;

export type SeedRole = "patient" | "caregiver" | "family";

export interface SeedOptions {
  /** A visitor's private demo circle: random emails, no password, deleted after two days. */
  demo?: { clockShiftMin: number };
}

/**
 * Lakshmi Iyer, 74, lives alone in Kochi. Her daughter Priya (Bengaluru) manages
 * her medicines; her son Arjun (Dubai) keeps an eye on things. A month of
 * history, mostly on track, with the kind of gaps real life has: a forgotten
 * evening dose, a skipped antibiotic, a statin running low.
 *
 * Everything is written relative to `now` (the circle's own clock), so the
 * circle always looks like an ordinary day in progress. Each table is written
 * with one statement, which keeps a demo circle fast to create on a serverless
 * function.
 */
export async function seedCircle(db: Db, now: Date, opts: SeedOptions = {}) {
  const today = localNow(now, IST);
  const demo = opts.demo;
  const tag = demo ? randomBytes(5).toString("hex") : "";
  const email = (local: string) => (demo ? `${local}.${tag}@demo.carecircle.app` : `${local}@carecircle.app`);
  const pw = hashPassword(demo ? randomBytes(24).toString("base64url") : DEMO_PASSWORD);
  const circle = randomUUID();

  const users = {
    patient: { id: randomUUID(), name: "Lakshmi Iyer", relation: "Amma", email: email("lakshmi") },
    caregiver: { id: randomUUID(), name: "Priya Iyer", relation: "Daughter", email: email("priya") },
    family: { id: randomUUID(), name: "Arjun Iyer", relation: "Son", email: email("arjun") },
  };
  const lakshmi = users.patient.id;
  const priya = users.caregiver.id;
  const arjun = users.family.id;

  const daily = (...times: string[]): Schedule => ({ kind: "daily", times });
  const longAgo = addDays(today.date, -45);
  const meds: Array<MedicineInput & { id: string }> = [
    { name: "Metformin", strength: "500 mg", form: "tablet", purpose: "Blood sugar", instructions: "After breakfast and after dinner", missedDoseNote: "", schedule: daily("08:00", "20:00"), unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 23, critical: false, pill: { shape: "oval", colors: ["#F4F4F0"] } },
    { name: "Amlodipine", strength: "5 mg", form: "tablet", purpose: "Blood pressure", instructions: "In the morning, with water", missedDoseNote: "", schedule: daily("08:00"), unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 41, critical: false, pill: { shape: "round", colors: ["#FFFFFF"] } },
    {
      name: "Apixaban",
      strength: "2.5 mg",
      form: "tablet",
      purpose: "Blood thinner, to prevent clots",
      instructions: "Morning and evening, 12 hours apart",
      missedDoseNote: "Call Priya before taking a late dose. Never take two at once.",
      schedule: daily("08:00", "20:00"),
      unitsPerDose: 1,
      startDate: longAgo,
      endDate: null,
      stock: 52,
      critical: true,
      pill: { shape: "round", colors: ["#F2C94C"] },
    },
    { name: "Atorvastatin", strength: "10 mg", form: "tablet", purpose: "Cholesterol", instructions: "At bedtime", missedDoseNote: "", schedule: daily("21:00"), unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 5, critical: false, pill: { shape: "oblong", colors: ["#F3D3DE"] } },
    { name: "Vitamin D3", strength: "60,000 IU", form: "capsule", purpose: "Bones", instructions: "Every Sunday, after lunch", missedDoseNote: "Take it on Monday instead.", schedule: { kind: "weekdays", days: [0], times: ["13:30"] }, unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 3, critical: false, pill: { shape: "capsule", colors: ["#E8862E", "#E8862E"] } },
    { name: "Amoxicillin", strength: "500 mg", form: "capsule", purpose: "Chest infection (5-day course)", instructions: "Three times a day, finish the whole course", missedDoseNote: "", schedule: daily("07:00", "14:00", "21:00"), unitsPerDose: 1, startDate: addDays(today.date, -3), endDate: addDays(today.date, 1), stock: 7, critical: false, pill: { shape: "capsule", colors: ["#C2332B", "#F2C94C"] } },
  ].map((m) => ({ ...m, id: randomUUID() }) as MedicineInput & { id: string });

  // Who marks what: Amma usually, Priya sometimes on a video call, Arjun once in a while.
  let seedState = 7;
  const rand = () => (seedState = (seedState * 16807) % 2147483647) / 2147483647;
  const instant = (date: string, minute: number) => new Date(Date.parse(`${date}T00:00:00Z`) + (minute - IST) * 60_000);
  const forgetful = new Set([`${meds[0]!.id}@${addDays(today.date, -2)}T20:00`, `${meds[3]!.id}@${addDays(today.date, -4)}T21:00`, `${meds[3]!.id}@${addDays(today.date, -9)}T21:00`]);
  const skipped = new Map([[`${meds[5]!.id}@${addDays(today.date, -1)}T14:00`, "Felt nauseous after lunch"]]);
  const logs: { dose: string[]; med: string[]; status: string[]; date: string[]; minute: number[]; reason: (string | null)[]; by: string[]; at: Date[] } = { dose: [], med: [], status: [], date: [], minute: [], reason: [], by: [], at: [] };
  const push = (dose: string, med: string, status: string, date: string, minute: number, reason: string | null, by: string, at: Date) => {
    logs.dose.push(dose);
    logs.med.push(med);
    logs.status.push(status);
    logs.date.push(date);
    logs.minute.push(minute);
    logs.reason.push(reason);
    logs.by.push(by);
    logs.at.push(at);
  };
  for (let back = 30; back >= 0; back--) {
    const date = addDays(today.date, -back);
    for (const m of meds) {
      for (const d of dosesOn(m, date)) {
        if (back === 0) {
          // Today: everything due more than half an hour ago is marked, except this morning's amlodipine.
          if (d.minute + 30 > today.minute) continue;
          if (m.name === "Amlodipine") continue;
        }
        if (forgetful.has(d.id)) continue;
        if (skipped.has(d.id)) {
          push(d.id, m.id, "skipped", date, d.minute + 20, skipped.get(d.id)!, lakshmi, instant(date, d.minute + 20));
          continue;
        }
        const late = Math.round(rand() * 35) - 5;
        const r = rand();
        const by = r < 0.8 ? lakshmi : r < 0.95 ? priya : arjun;
        push(d.id, m.id, "taken", date, d.minute + late, null, by, instant(date, d.minute + late + 1));
      }
    }
  }

  const appts = [
    ["Cardiology follow-up", "Dr. Thomas Mathew", "Lisie Hospital, Kaloor", 2, 10 * 60 + 30, "Bring the last ECG and the BP diary.", null],
    ["Eye check", "Dr. Anjali Menon", "Little Flower Hospital, Angamaly", 9, 16 * 60, "Dilation drops: she can't drive back.", priya],
    ["Diabetes review", "Dr. S. Raghavan", "Aster Medcity, Cheranalloor", 20, 9 * 60, "Fasting blood test the same morning.", null],
  ] as const;

  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  const activity: Array<[string, string, string, Date]> = [
    [priya, "medicine_added", "Priya added Amoxicillin 500 mg (5-day course)", ago(3 * 1440 + 200)],
    [lakshmi, "dose_skipped", "Lakshmi skipped Amoxicillin 2 pm: Felt nauseous after lunch", ago(1440 + 60)],
    [arjun, "companion", "Arjun asked who's free for the cardiology follow-up", ago(900)],
    [priya, "refill", "Priya added 30 tablets of Metformin", ago(600)],
  ];
  if (today.minute > 8 * 60 + 40) activity.push([lakshmi, "dose_taken", "Lakshmi marked Metformin 8 am as taken", ago(Math.max(5, today.minute - 8 * 60 - 12))]);

  await tx(db, async (c) => {
    await c.query("INSERT INTO circles (id, name, patient_name, timezone, utc_offset_min, is_demo, clock_shift_min) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
      circle,
      "Amma's circle",
      "Lakshmi Iyer",
      "Asia/Kolkata",
      IST,
      !!demo,
      demo?.clockShiftMin ?? 0,
    ]);
    const us = Object.entries(users);
    await c.query(
      `INSERT INTO users (id, circle_id, name, relation, email, role, password_hash)
       SELECT u.id, $1, u.name, u.relation, u.email, u.role, $2 FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[]) AS u(id, name, relation, email, role)`,
      [circle, pw, us.map(([, u]) => u.id), us.map(([, u]) => u.name), us.map(([, u]) => u.relation), us.map(([, u]) => u.email), us.map(([r]) => r)],
    );
    await c.query(
      `INSERT INTO medicines (id, circle_id, name, strength, form, purpose, instructions, missed_dose_note, schedule, units_per_dose, start_date, end_date, stock, critical, pill, created_at)
       SELECT m.id, $1, m.name, m.strength, m.form, m.purpose, m.instructions, m.note, m.schedule, m.units, m.start_date, m.end_date, m.stock, m.critical, m.pill, $2
         FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::jsonb[], $11::float8[], $12::text[], $13::text[], $14::float8[], $15::bool[], $16::jsonb[])
           AS m(id, name, strength, form, purpose, instructions, note, schedule, units, start_date, end_date, stock, critical, pill)`,
      [
        circle,
        now,
        meds.map((m) => m.id),
        meds.map((m) => m.name),
        meds.map((m) => m.strength),
        meds.map((m) => m.form),
        meds.map((m) => m.purpose),
        meds.map((m) => m.instructions),
        meds.map((m) => m.missedDoseNote),
        meds.map((m) => JSON.stringify(m.schedule)),
        meds.map((m) => m.unitsPerDose),
        meds.map((m) => m.startDate),
        meds.map((m) => m.endDate),
        meds.map((m) => m.stock),
        meds.map((m) => m.critical),
        meds.map((m) => JSON.stringify(m.pill)),
      ],
    );
    await c.query(
      `INSERT INTO dose_logs (dose_id, medicine_id, status, at_date, at_minute, reason, by_user, logged_at)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[], $6::text[], $7::text[], $8::timestamptz[])`,
      [logs.dose, logs.med, logs.status, logs.date, logs.minute, logs.reason, logs.by, logs.at],
    );
    await c.query(
      `INSERT INTO appointments (id, circle_id, title, with_whom, place, starts_at_date, starts_at_minute, notes, companion_id, created_by)
       SELECT a.id, $1, a.title, a.with_whom, a.place, a.d, a.m, a.notes, a.companion, $2
         FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::int[], $9::text[], $10::text[]) AS a(id, title, with_whom, place, d, m, notes, companion)`,
      [
        circle,
        priya,
        appts.map(() => randomUUID()),
        appts.map((a) => a[0]),
        appts.map((a) => a[1]),
        appts.map((a) => a[2]),
        appts.map((a) => addDays(today.date, a[3])),
        appts.map((a) => a[4]),
        appts.map((a) => a[5]),
        appts.map((a) => a[6]),
      ],
    );
    await c.query(
      `INSERT INTO activity (circle_id, user_id, kind, text, at)
       SELECT $1, a.u, a.k, a.t, a.at FROM unnest($2::text[], $3::text[], $4::text[], $5::timestamptz[]) AS a(u, k, t, at)`,
      [circle, activity.map((a) => a[0]), activity.map((a) => a[1]), activity.map((a) => a[2]), activity.map((a) => a[3])],
    );
  });
  return { circleId: circle, users };
}

/** Seeds the shared demo circle (fixed logins, password "carecircle") unless one exists. For local development. */
export async function seedShared(db: Db, now = new Date()): Promise<boolean> {
  const { rows } = await db.query("SELECT 1 FROM users WHERE lower(email) = 'priya@carecircle.app'");
  if (rows.length) return false;
  await seedCircle(db, now);
  return true;
}
