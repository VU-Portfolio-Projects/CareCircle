import { randomUUID } from "node:crypto";
import { hashPassword } from "./app.js";
import type { Db } from "./db.js";
import { addDays, dosesOn, localNow, type Schedule } from "./domain/schedule.js";
import type { MedicineInput } from "./service.js";

export const DEMO_PASSWORD = "carecircle";
const IST = 330;

/**
 * Lakshmi Iyer, 74, lives alone in Kochi. Her daughter Priya (Bengaluru) manages
 * her medicines; her son Arjun (Dubai) keeps an eye on things. A month of
 * history, mostly on track, with the kind of gaps real life has: a forgotten
 * evening dose, a skipped antibiotic, a statin running low.
 */
export function seed(db: Db, now = new Date()): boolean {
  if (db.prepare("SELECT 1 FROM circles LIMIT 1").get()) return false;
  const today = localNow(now, IST);
  const pw = hashPassword(DEMO_PASSWORD);
  const circle = randomUUID();
  db.prepare("INSERT INTO circles (id, name, patient_name, timezone, utc_offset_min) VALUES (?,?,?,?,?)").run(circle, "Amma's circle", "Lakshmi Iyer", "Asia/Kolkata", IST);
  const user = (name: string, relation: string, email: string, role: string) => {
    const id = randomUUID();
    db.prepare("INSERT INTO users (id, circle_id, name, relation, email, role, password_hash) VALUES (?,?,?,?,?,?,?)").run(id, circle, name, relation, email, role, pw);
    return id;
  };
  const lakshmi = user("Lakshmi Iyer", "Amma", "lakshmi@carecircle.app", "patient");
  const priya = user("Priya Iyer", "Daughter", "priya@carecircle.app", "caregiver");
  const arjun = user("Arjun Iyer", "Son", "arjun@carecircle.app", "family");

  const med = (m: MedicineInput & { id?: string }) => {
    const id = m.id ?? randomUUID();
    db.prepare(
      `INSERT INTO medicines (id, circle_id, name, strength, form, purpose, instructions, missed_dose_note, schedule, units_per_dose, start_date, end_date, stock, critical, pill, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, circle, m.name, m.strength, m.form, m.purpose, m.instructions, m.missedDoseNote, JSON.stringify(m.schedule), m.unitsPerDose, m.startDate, m.endDate, m.stock, m.critical ? 1 : 0, JSON.stringify(m.pill), now.toISOString());
    return { id, ...m };
  };
  const daily = (...times: string[]): Schedule => ({ kind: "daily", times });
  const longAgo = addDays(today.date, -45);

  const meds = [
    med({ name: "Metformin", strength: "500 mg", form: "tablet", purpose: "Blood sugar", instructions: "After breakfast and after dinner", missedDoseNote: "", schedule: daily("08:00", "20:00"), unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 23, critical: false, pill: { shape: "oval", colors: ["#F4F4F0"] } }),
    med({ name: "Amlodipine", strength: "5 mg", form: "tablet", purpose: "Blood pressure", instructions: "In the morning, with water", missedDoseNote: "", schedule: daily("08:00"), unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 41, critical: false, pill: { shape: "round", colors: ["#FFFFFF"] } }),
    med({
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
    }),
    med({ name: "Atorvastatin", strength: "10 mg", form: "tablet", purpose: "Cholesterol", instructions: "At bedtime", missedDoseNote: "", schedule: daily("21:00"), unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 5, critical: false, pill: { shape: "oblong", colors: ["#F3D3DE"] } }),
    med({ name: "Vitamin D3", strength: "60,000 IU", form: "capsule", purpose: "Bones", instructions: "Every Sunday, after lunch", missedDoseNote: "Take it on Monday instead.", schedule: { kind: "weekdays", days: [0], times: ["13:30"] }, unitsPerDose: 1, startDate: longAgo, endDate: null, stock: 3, critical: false, pill: { shape: "capsule", colors: ["#E8862E", "#E8862E"] } }),
    med({ name: "Amoxicillin", strength: "500 mg", form: "capsule", purpose: "Chest infection (5-day course)", instructions: "Three times a day, finish the whole course", missedDoseNote: "", schedule: daily("07:00", "14:00", "21:00"), unitsPerDose: 1, startDate: addDays(today.date, -3), endDate: addDays(today.date, 1), stock: 7, critical: false, pill: { shape: "capsule", colors: ["#C2332B", "#F2C94C"] } }),
  ];

  // Who marks what: Amma usually, Priya sometimes on a video call, Arjun once in a while.
  let seedState = 7;
  const rand = () => ((seedState = (seedState * 16807) % 2147483647) / 2147483647);
  const insLog = db.prepare("INSERT INTO dose_logs (dose_id, medicine_id, status, at_date, at_minute, reason, by_user, logged_at) VALUES (?,?,?,?,?,?,?,?)");
  const loggedAt = (date: string, minute: number) => new Date(Date.parse(`${date}T00:00:00Z`) + (minute - IST) * 60_000).toISOString();
  const forgetful = new Set([`${meds[0]!.id}@${addDays(today.date, -2)}T20:00`, `${meds[3]!.id}@${addDays(today.date, -4)}T21:00`, `${meds[3]!.id}@${addDays(today.date, -9)}T21:00`]);
  const skipped = new Map([[`${meds[5]!.id}@${addDays(today.date, -1)}T14:00`, "Felt nauseous after lunch"]]);

  for (let back = 30; back >= 0; back--) {
    const date = addDays(today.date, -back);
    for (const m of meds) {
      for (const d of dosesOn({ id: m.id, schedule: m.schedule, startDate: m.startDate, endDate: m.endDate, unitsPerDose: m.unitsPerDose }, date)) {
        if (back === 0) {
          // Today: everything due more than half an hour ago is marked, except this morning's amlodipine.
          if (d.minute + 30 > today.minute) continue;
          if (m.name === "Amlodipine") continue;
        }
        if (forgetful.has(d.id)) continue;
        if (skipped.has(d.id)) {
          insLog.run(d.id, m.id, "skipped", date, d.minute + 20, skipped.get(d.id)!, lakshmi, loggedAt(date, d.minute + 20));
          continue;
        }
        const late = Math.round(rand() * 35) - 5;
        const r = rand();
        const by = r < 0.8 ? lakshmi : r < 0.95 ? priya : arjun;
        insLog.run(d.id, m.id, "taken", date, d.minute + late, null, by, loggedAt(date, d.minute + late + 1));
      }
    }
  }

  const appt = (title: string, withWhom: string, place: string, inDays: number, time: string, notes: string, companion: string | null) =>
    db
      .prepare("INSERT INTO appointments (id, circle_id, title, with_whom, place, starts_at_date, starts_at_minute, notes, companion_id, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)")
      .run(randomUUID(), circle, title, withWhom, place, addDays(today.date, inDays), Number(time.slice(0, 2)) * 60 + Number(time.slice(3)), notes, companion, priya);
  appt("Cardiology follow-up", "Dr. Thomas Mathew", "Lisie Hospital, Kaloor", 2, "10:30", "Bring the last ECG and the BP diary.", null);
  appt("Eye check", "Dr. Anjali Menon", "Little Flower Hospital, Angamaly", 9, "16:00", "Dilation drops: she can't drive back.", priya);
  appt("Diabetes review", "Dr. S. Raghavan", "Aster Medcity, Cheranalloor", 20, "09:00", "Fasting blood test the same morning.", null);

  const act = db.prepare("INSERT INTO activity (circle_id, user_id, kind, text, at) VALUES (?,?,?,?,?)");
  const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  act.run(circle, priya, "medicine_added", "Priya added Amoxicillin 500 mg (5-day course)", ago(3 * 1440 + 200));
  act.run(circle, lakshmi, "dose_skipped", "Lakshmi skipped Amoxicillin 2 pm: Felt nauseous after lunch", ago(1440 + 60));
  act.run(circle, arjun, "companion", "Arjun asked who's free for the cardiology follow-up", ago(900));
  act.run(circle, priya, "refill", "Priya added 30 tablets of Metformin", ago(600));
  if (today.minute > 8 * 60 + 40) act.run(circle, lakshmi, "dose_taken", "Lakshmi marked Metformin 8 am as taken", ago(Math.max(5, today.minute - 8 * 60 - 12)));
  return true;
}
