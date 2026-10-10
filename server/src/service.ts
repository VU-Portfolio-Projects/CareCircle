import { randomUUID } from "node:crypto";
import { z } from "zod";
import { tx, type Db } from "./db.js";
import { can, type Action, type Role } from "./domain/roles.js";
import {
  EARLY_CONFIRM_MIN,
  addDays,
  daysOfStock,
  dosesOn,
  isTime,
  localNow,
  needsRefill,
  parseDoseId,
  statusOf,
  toMinute,
  unitsPerDay,
  type Dose,
  type DoseLog,
  type DoseStatus,
  type MedicineLike,
  type Schedule,
} from "./domain/schedule.js";

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly detail?: unknown,
  ) {
    super(message);
  }
}

type Row = Record<string, unknown>;

export interface Me {
  id: string;
  circleId: string;
  name: string;
  relation: string;
  email: string;
  role: Role;
}

export const PILL_SHAPES = ["round", "oval", "capsule", "oblong", "liquid", "injection", "inhaler", "drops"] as const;
export const Pill = z.object({ shape: z.enum(PILL_SHAPES), colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(2) });

const ScheduleInput: z.ZodType<Schedule> = z.union([
  z.object({ kind: z.literal("daily"), times: z.array(z.string().refine(isTime, "Use times like 08:00.")).min(1).max(8) }),
  z.object({
    kind: z.literal("weekdays"),
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
    times: z.array(z.string().refine(isTime, "Use times like 08:00.")).min(1).max(8),
  }),
  z.object({ kind: z.literal("every"), everyDays: z.number().int().min(2).max(31), times: z.array(z.string().refine(isTime)).min(1).max(8) }),
]);

export const MedicineInput = z.object({
  name: z.string().trim().min(1, "Enter the medicine's name.").max(60),
  strength: z.string().trim().max(30).default(""),
  form: z.string().trim().max(30).default("tablet"),
  purpose: z.string().trim().max(80).default(""),
  instructions: z.string().trim().max(140).default(""),
  missedDoseNote: z.string().trim().max(200).default(""),
  schedule: ScheduleInput,
  unitsPerDose: z.number().positive().max(20),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  stock: z.number().min(0).max(10_000),
  critical: z.boolean().default(false),
  pill: Pill,
});
export type MedicineInput = z.infer<typeof MedicineInput>;

export interface Medicine extends MedicineLike {
  name: string;
  strength: string;
  form: string;
  purpose: string;
  instructions: string;
  missedDoseNote: string;
  stock: number;
  critical: boolean;
  pill: z.infer<typeof Pill>;
  stoppedAt: string | null;
}

export const DEFAULT_MISSED_NOTE = "Don't double up. Check the leaflet or ask the pharmacist what to do about a missed dose.";

const fmtTime = (minute: number) => {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

export class CareService {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // ---- people ---------------------------------------------------------------

  me(userId: string): Me {
    const u = this.db.prepare("SELECT id, circle_id, name, relation, email, role FROM users WHERE id = ?").get(userId) as Row | undefined;
    if (!u) throw new HttpError(401, "unauthenticated", "Sign in again.");
    return { id: String(u.id), circleId: String(u.circle_id), name: String(u.name), relation: String(u.relation), email: String(u.email), role: u.role as Role };
  }

  require(me: Me, action: Action) {
    if (!can(me.role, action)) {
      const why: Partial<Record<Action, string>> = {
        edit_medicines: "Only caregivers can change medicines.",
        edit_appointments: "Only caregivers can change appointments.",
        mark_dose: "You can't mark doses in this circle.",
        refill: "You can't record refills.",
        invite: "Only caregivers can invite people.",
      };
      throw new HttpError(403, "forbidden", why[action] ?? "You can't do that.");
    }
  }

  circle(me: Me) {
    const c = this.db.prepare("SELECT * FROM circles WHERE id = ?").get(me.circleId) as Row;
    const members = (this.db.prepare("SELECT id, name, relation, role FROM users WHERE circle_id = ? ORDER BY CASE role WHEN 'patient' THEN 0 WHEN 'caregiver' THEN 1 ELSE 2 END, name").all(me.circleId) as Row[]).map(
      (u) => ({ id: String(u.id), name: String(u.name), relation: String(u.relation), role: u.role as Role }),
    );
    return { id: String(c.id), name: String(c.name), patientName: String(c.patient_name), timezone: String(c.timezone), members, me };
  }

  private offset(circleId: string): number {
    return Number((this.db.prepare("SELECT utc_offset_min FROM circles WHERE id = ?").get(circleId) as Row).utc_offset_min);
  }

  localNow(circleId: string) {
    return localNow(this.now(), this.offset(circleId));
  }

  private log(circleId: string, userId: string, kind: string, text: string) {
    this.db.prepare("INSERT INTO activity (circle_id, user_id, kind, text, at) VALUES (?,?,?,?,?)").run(circleId, userId, kind, text, this.now().toISOString());
  }

  private nameOf(userId: string) {
    return String((this.db.prepare("SELECT name FROM users WHERE id = ?").get(userId) as Row | undefined)?.name ?? "Someone");
  }

  // ---- medicines ----------------------------------------------------------------

  private toMedicine(r: Row): Medicine {
    return {
      id: String(r.id),
      name: String(r.name),
      strength: String(r.strength),
      form: String(r.form),
      purpose: String(r.purpose),
      instructions: String(r.instructions),
      missedDoseNote: String(r.missed_dose_note) || DEFAULT_MISSED_NOTE,
      schedule: JSON.parse(String(r.schedule)) as Schedule,
      unitsPerDose: Number(r.units_per_dose),
      startDate: String(r.start_date),
      endDate: (r.end_date as string) ?? null,
      stock: Number(r.stock),
      critical: Boolean(r.critical),
      pill: JSON.parse(String(r.pill)),
      stoppedAt: (r.stopped_at as string) ?? null,
    };
  }

  medicine(me: Me, id: string): Medicine {
    const r = this.db.prepare("SELECT * FROM medicines WHERE id = ? AND circle_id = ?").get(id, me.circleId) as Row | undefined;
    if (!r) throw new HttpError(404, "not_found", "That medicine isn't in this circle.");
    return this.toMedicine(r);
  }

  /** Every medicine record in the circle, including stopped ones and earlier versions (needed for history). */
  private allMedicines(circleId: string): Medicine[] {
    return (this.db.prepare("SELECT * FROM medicines WHERE circle_id = ? ORDER BY name").all(circleId) as Row[]).map((r) => this.toMedicine(r));
  }

  private logsFor(doseIds: string[]): Map<string, DoseLog & { by: string; reason: string | null; loggedAt: string }> {
    const out = new Map<string, DoseLog & { by: string; reason: string | null; loggedAt: string }>();
    if (!doseIds.length) return out;
    const rows = this.db
      .prepare(`SELECT l.*, u.name AS by_name FROM dose_logs l JOIN users u ON u.id = l.by_user WHERE dose_id IN (${doseIds.map(() => "?").join(",")})`)
      .all(...doseIds) as Row[];
    for (const r of rows)
      out.set(String(r.dose_id), { status: r.status as "taken" | "skipped", atDate: String(r.at_date), atMinute: Number(r.at_minute), by: String(r.by_name), reason: (r.reason as string) ?? null, loggedAt: String(r.logged_at) });
    return out;
  }

  /** Each scheduled dose for a date with its status. */
  dosesForDate(me: Me, date: string) {
    const now = this.localNow(me.circleId);
    const meds = this.allMedicines(me.circleId);
    const doses: Array<Dose & { medicine: Medicine }> = [];
    for (const m of meds) for (const d of dosesOn(m, date)) doses.push({ ...d, medicine: m });
    const logs = this.logsFor(doses.map((d) => d.id));
    return doses
      .map((d) => {
        const log = logs.get(d.id);
        return {
          id: d.id,
          time: d.time,
          minute: d.minute,
          date: d.date,
          status: statusOf(d, log, now) as DoseStatus,
          log: log ? { status: log.status, by: log.by, atMinute: log.atMinute, atDate: log.atDate, reason: log.reason, loggedAt: log.loggedAt } : null,
          medicine: { id: d.medicine.id, name: d.medicine.name, strength: d.medicine.strength, form: d.medicine.form, instructions: d.medicine.instructions, purpose: d.medicine.purpose, unitsPerDose: d.medicine.unitsPerDose, critical: d.medicine.critical, pill: d.medicine.pill, missedDoseNote: d.medicine.missedDoseNote },
        };
      })
      .sort((a, b) => a.minute - b.minute || a.medicine.name.localeCompare(b.medicine.name));
  }

  today(me: Me, date?: string) {
    const now = this.localNow(me.circleId);
    const day = date ?? now.date;
    const doses = this.dosesForDate(me, day);
    const c = this.circle(me);
    const count = (s: DoseStatus[]) => doses.filter((d) => s.includes(d.status)).length;
    // "Next" is the earliest dose still to be taken today: due ones first, then upcoming.
    const next = day === now.date ? (doses.find((d) => d.status === "due") ?? doses.find((d) => d.status === "upcoming") ?? null) : null;

    const alerts: Array<{ kind: string; severity: "urgent" | "warning" | "info"; title: string; body: string; medicineId?: string; appointmentId?: string }> = [];
    if (day === now.date) {
      for (const d of doses.filter((x) => x.status === "missed")) {
        alerts.push({
          kind: "missed",
          severity: d.medicine.critical ? "urgent" : "warning",
          title: `${d.medicine.name} at ${fmtTime(d.minute)} hasn't been marked`,
          body: d.medicine.critical ? `This one matters. Call ${c.patientName.split(" ")[0]} to check. ${d.medicine.missedDoseNote}` : d.medicine.missedDoseNote,
          medicineId: d.medicine.id,
        });
      }
      for (const m of this.allMedicines(me.circleId).filter((x) => this.isCurrent(x, now.date))) {
        if (needsRefill(m, m.stock, now.date)) {
          const left = daysOfStock(m, m.stock, now.date) ?? 0;
          alerts.push({ kind: "refill", severity: left <= 2 ? "urgent" : "warning", title: `${m.name} runs out ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}`, body: `${m.stock} ${m.form}${m.stock === 1 ? "" : "s"} left. Order a refill.`, medicineId: m.id });
        }
      }
      for (const a of this.appointments(me).filter((x) => !x.companion && x.daysAway >= 0 && x.daysAway <= 3)) {
        alerts.push({ kind: "companion", severity: "info", title: `Nobody is going with ${c.patientName.split(" ")[0]} to ${a.title}`, body: `${a.whenLabel}. Tap to say you'll go.`, appointmentId: a.id });
      }
    }
    return {
      date: day,
      isToday: day === now.date,
      nowMinute: now.minute,
      patientName: c.patientName,
      doses,
      next,
      summary: { total: doses.length, taken: count(["taken", "taken_late"]), skipped: count(["skipped"]), missed: count(["missed"]), due: count(["due"]), upcoming: count(["upcoming"]) },
      alerts,
    };
  }

  private isCurrent(m: Medicine, date: string) {
    return !m.stoppedAt && m.startDate <= date && (!m.endDate || m.endDate >= date);
  }

  /** Current medicines with stock, adherence and a 7-day picture. */
  medicines(me: Me) {
    const now = this.localNow(me.circleId);
    const days = Array.from({ length: 7 }, (_, i) => addDays(now.date, i - 6));
    const all = this.allMedicines(me.circleId);
    const byDay = new Map(days.map((d) => [d, this.dosesForDate(me, d)]));
    const replacedBy = new Map((this.db.prepare("SELECT id, replaces FROM medicines WHERE circle_id = ? AND replaces IS NOT NULL").all(me.circleId) as Row[]).map((r) => [String(r.replaces), String(r.id)]));
    // A medicine's history includes its earlier versions.
    const lineage = (id: string) => {
      const ids = [id];
      let cur = id;
      for (;;) {
        const prev = [...replacedBy.entries()].find(([, v]) => v === cur)?.[0];
        if (!prev) break;
        ids.push(prev);
        cur = prev;
      }
      return new Set(ids);
    };
    return all
      .filter((m) => this.isCurrent(m, now.date) || (!m.stoppedAt && m.startDate > now.date))
      .map((m) => {
        const ids = lineage(m.id);
        const week = days.map((d) => ({ date: d, doses: byDay.get(d)!.filter((x) => ids.has(x.medicine.id)).map((x) => ({ time: x.time, status: x.status })) }));
        const past = week.flatMap((w) => w.doses).filter((x) => x.status !== "upcoming" && x.status !== "due");
        const taken = past.filter((x) => x.status === "taken" || x.status === "taken_late").length;
        return {
          ...m,
          unitsPerDay: unitsPerDay(m),
          daysOfStock: daysOfStock(m, m.stock, now.date),
          needsRefill: needsRefill(m, m.stock, now.date),
          adherence: past.length ? taken / past.length : null,
          week,
        };
      });
  }

  addMedicine(me: Me, input: unknown) {
    this.require(me, "edit_medicines");
    const m = this.parseMedicine(input);
    const id = randomUUID();
    this.insertMedicine(me.circleId, id, m, null);
    this.log(me.circleId, me.id, "medicine_added", `${me.name} added ${m.name} ${m.strength}`.trim());
    return this.medicine(me, id);
  }

  private parseMedicine(input: unknown): MedicineInput {
    const r = MedicineInput.safeParse(input);
    if (!r.success) {
      const i = r.error.issues[0];
      throw new HttpError(400, "invalid_medicine", i?.message ?? "Check the medicine details.", { field: i?.path.join(".") });
    }
    if (r.data.endDate && r.data.endDate < r.data.startDate) throw new HttpError(400, "invalid_medicine", "The course can't end before it starts.", { field: "endDate" });
    return r.data;
  }

  private insertMedicine(circleId: string, id: string, m: MedicineInput, replaces: string | null) {
    this.db
      .prepare(
        `INSERT INTO medicines (id, circle_id, name, strength, form, purpose, instructions, missed_dose_note, schedule, units_per_dose, start_date, end_date, stock, critical, pill, replaces, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(id, circleId, m.name, m.strength, m.form, m.purpose, m.instructions, m.missedDoseNote, JSON.stringify(m.schedule), m.unitsPerDose, m.startDate, m.endDate, m.stock, m.critical ? 1 : 0, JSON.stringify(m.pill), replaces, this.now().toISOString());
  }

  /**
   * Changing a medicine's schedule or dose doesn't rewrite history. The old
   * version ends yesterday and a new version starts today, so last week still
   * shows what was actually prescribed last week. Doses already marked today
   * move to the new version if their time still exists.
   */
  updateMedicine(me: Me, id: string, input: unknown) {
    this.require(me, "edit_medicines");
    const old = this.medicine(me, id);
    const next = this.parseMedicine(input);
    const today = this.localNow(me.circleId).date;
    const doseChanged = JSON.stringify(old.schedule) !== JSON.stringify(next.schedule) || old.unitsPerDose !== next.unitsPerDose;
    if (!doseChanged || old.startDate >= today) {
      this.db
        .prepare(
          `UPDATE medicines SET name=?, strength=?, form=?, purpose=?, instructions=?, missed_dose_note=?, schedule=?, units_per_dose=?, start_date=?, end_date=?, stock=?, critical=?, pill=? WHERE id = ?`,
        )
        .run(next.name, next.strength, next.form, next.purpose, next.instructions, next.missedDoseNote, JSON.stringify(next.schedule), next.unitsPerDose, next.startDate, next.endDate, next.stock, next.critical ? 1 : 0, JSON.stringify(next.pill), id);
      this.log(me.circleId, me.id, "medicine_edited", `${me.name} updated ${next.name}`);
      return this.medicine(me, id);
    }
    const newId = randomUUID();
    tx(this.db, () => {
      this.db.prepare("UPDATE medicines SET end_date = ? WHERE id = ?").run(addDays(today, -1), id);
      this.insertMedicine(me.circleId, newId, { ...next, startDate: today }, id);
      const times = new Set(next.schedule.times);
      for (const r of this.db.prepare("SELECT dose_id FROM dose_logs WHERE medicine_id = ? AND dose_id LIKE ?").all(id, `%@${today}T%`) as Row[]) {
        const p = parseDoseId(String(r.dose_id))!;
        if (times.has(p.time)) this.db.prepare("UPDATE dose_logs SET dose_id = ?, medicine_id = ? WHERE dose_id = ?").run(`${newId}@${p.date}T${p.time}`, newId, String(r.dose_id));
      }
    });
    this.log(me.circleId, me.id, "medicine_edited", `${me.name} changed the schedule for ${next.name}, starting today`);
    return this.medicine(me, newId);
  }

  stopMedicine(me: Me, id: string) {
    this.require(me, "edit_medicines");
    const m = this.medicine(me, id);
    const today = this.localNow(me.circleId).date;
    // Ends yesterday, so today's remaining doses disappear. (If it only started today, it simply never had any.)
    this.db.prepare("UPDATE medicines SET stopped_at = ?, end_date = ? WHERE id = ?").run(this.now().toISOString(), addDays(today, -1), id);
    this.log(me.circleId, me.id, "medicine_stopped", `${me.name} stopped ${m.name}`);
  }

  refill(me: Me, id: string, units: number) {
    this.require(me, "refill");
    if (!(units > 0 && units <= 1000)) throw new HttpError(400, "invalid_refill", "Enter how many you got, between 1 and 1,000.");
    const m = this.medicine(me, id);
    this.db.prepare("UPDATE medicines SET stock = stock + ? WHERE id = ?").run(units, id);
    this.log(me.circleId, me.id, "refill", `${me.name} added ${units} ${m.form}s of ${m.name}`);
    return this.medicine(me, id);
  }

  // ---- marking doses ----------------------------------------------------------------

  /** Validates a dose id against the schedule: you can't mark a dose that was never prescribed. */
  private resolveDose(me: Me, doseId: string) {
    const p = parseDoseId(doseId);
    if (!p) throw new HttpError(400, "invalid_dose", "That isn't a dose.");
    const m = this.medicine(me, p.medicineId);
    const dose = dosesOn(m, p.date).find((d) => d.time === p.time);
    if (!dose) throw new HttpError(404, "not_scheduled", "That dose isn't on the schedule.");
    const now = this.localNow(me.circleId);
    if (p.date > now.date) throw new HttpError(422, "future_dose", "You can't mark a dose for a future day.");
    return { m, dose, now };
  }

  markTaken(me: Me, doseId: string, opts: { confirmEarly?: boolean } = {}) {
    this.require(me, "mark_dose");
    const { m, dose, now } = this.resolveDose(me, doseId);
    const early = dose.date === now.date ? dose.minute - now.minute : -1;
    if (early > EARLY_CONFIRM_MIN && !opts.confirmEarly) {
      throw new HttpError(409, "too_early", `This dose isn't due until ${fmtTime(dose.minute)}. Is this the right one?`);
    }
    return tx(this.db, () => {
      const existing = this.db.prepare("SELECT l.status, u.name FROM dose_logs l JOIN users u ON u.id = l.by_user WHERE dose_id = ?").get(doseId) as Row | undefined;
      if (existing) {
        if (existing.status === "taken") return { replayed: true, status: "taken" as const, by: String(existing.name) };
        throw new HttpError(409, "already_marked", `${existing.name} already marked this dose as skipped. Undo that first.`);
      }
      this.db
        .prepare("INSERT INTO dose_logs (dose_id, medicine_id, status, at_date, at_minute, by_user, logged_at) VALUES (?,?, 'taken', ?,?,?,?)")
        .run(doseId, m.id, now.date, now.minute, me.id, this.now().toISOString());
      // Stock never goes negative: if it was already zero, the count was wrong, not the dose.
      this.db.prepare("UPDATE medicines SET stock = max(0, stock - ?) WHERE id = ?").run(m.unitsPerDose, m.id);
      const who = me.role === "patient" ? me.name.split(" ")[0] : `${me.name} (for ${this.patientFirst(me)})`;
      this.log(me.circleId, me.id, "dose_taken", `${who} marked ${m.name} ${fmtTime(dose.minute)} as taken`);
      return { replayed: false, status: "taken" as const, by: me.name };
    });
  }

  markSkipped(me: Me, doseId: string, reason: string) {
    this.require(me, "mark_dose");
    const { m, dose, now } = this.resolveDose(me, doseId);
    const r = reason.trim().slice(0, 120);
    if (!r) throw new HttpError(400, "reason_required", "Say why it was skipped, so the family and the doctor know.");
    return tx(this.db, () => {
      const existing = this.db.prepare("SELECT status FROM dose_logs WHERE dose_id = ?").get(doseId) as Row | undefined;
      if (existing) throw new HttpError(409, "already_marked", "This dose is already marked. Undo it first.");
      this.db
        .prepare("INSERT INTO dose_logs (dose_id, medicine_id, status, at_date, at_minute, reason, by_user, logged_at) VALUES (?,?, 'skipped', ?,?,?,?,?)")
        .run(doseId, m.id, now.date, now.minute, r, me.id, this.now().toISOString());
      this.log(me.circleId, me.id, "dose_skipped", `${me.name.split(" ")[0]} skipped ${m.name} ${fmtTime(dose.minute)}: ${r}`);
      return { status: "skipped" as const };
    });
  }

  /** Undo a mark within 15 minutes (or any time, for a caregiver). Gives the stock back. */
  undo(me: Me, doseId: string) {
    this.require(me, "mark_dose");
    const { m } = this.resolveDose(me, doseId);
    return tx(this.db, () => {
      const l = this.db.prepare("SELECT * FROM dose_logs WHERE dose_id = ?").get(doseId) as Row | undefined;
      if (!l) throw new HttpError(404, "not_marked", "That dose isn't marked.");
      const ageMin = (this.now().getTime() - Date.parse(String(l.logged_at))) / 60_000;
      if (me.role !== "caregiver" && (String(l.by_user) !== me.id || ageMin > 15)) {
        throw new HttpError(403, "too_late_to_undo", "Only the person who marked it can undo, within 15 minutes. Ask a caregiver to correct it.");
      }
      this.db.prepare("DELETE FROM dose_logs WHERE dose_id = ?").run(doseId);
      if (l.status === "taken") this.db.prepare("UPDATE medicines SET stock = stock + ? WHERE id = ?").run(m.unitsPerDose, m.id);
      this.log(me.circleId, me.id, "dose_undone", `${me.name.split(" ")[0]} undid ${m.name} ${l.status === "taken" ? "taken" : "skipped"}`);
    });
  }

  private patientFirst(me: Me) {
    return String((this.db.prepare("SELECT patient_name FROM circles WHERE id = ?").get(me.circleId) as Row).patient_name).split(" ")[0];
  }

  // ---- appointments ------------------------------------------------------------------

  appointments(me: Me) {
    const now = this.localNow(me.circleId);
    const rows = this.db
      .prepare(
        `SELECT a.*, u.name AS companion_name FROM appointments a LEFT JOIN users u ON u.id = a.companion_id
          WHERE a.circle_id = ? AND a.starts_at_date >= ? ORDER BY a.starts_at_date, a.starts_at_minute`,
      )
      .all(me.circleId, addDays(now.date, -1)) as Row[];
    const dateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    return rows.map((r) => {
      const date = String(r.starts_at_date);
      const daysAway = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86_400_000);
      const minute = Number(r.starts_at_minute);
      const rel = daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : dateFmt.format(new Date(`${date}T00:00:00Z`));
      return {
        id: String(r.id),
        title: String(r.title),
        withWhom: String(r.with_whom),
        place: String(r.place),
        date,
        minute,
        daysAway,
        whenLabel: `${rel} at ${fmtTime(minute)}`,
        notes: String(r.notes),
        companion: r.companion_id ? { id: String(r.companion_id), name: String(r.companion_name) } : null,
      };
    });
  }

  addAppointment(me: Me, input: unknown) {
    this.require(me, "edit_appointments");
    const r = z
      .object({
        title: z.string().trim().min(1, "What is the appointment for?").max(60),
        withWhom: z.string().trim().max(60).default(""),
        place: z.string().trim().max(100).default(""),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
        time: z.string().refine(isTime, "Pick a time."),
        notes: z.string().trim().max(300).default(""),
      })
      .safeParse(input);
    if (!r.success) throw new HttpError(400, "invalid_appointment", r.error.issues[0]?.message ?? "Check the details.");
    if (r.data.date < this.localNow(me.circleId).date) throw new HttpError(400, "invalid_appointment", "That date has passed.");
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO appointments (id, circle_id, title, with_whom, place, starts_at_date, starts_at_minute, notes, created_by) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, me.circleId, r.data.title, r.data.withWhom, r.data.place, r.data.date, toMinute(r.data.time), r.data.notes, me.id);
    this.log(me.circleId, me.id, "appointment_added", `${me.name} added ${r.data.title}`);
    return this.appointments(me).find((a) => a.id === id)!;
  }

  /** "I'll take her." Anyone except the patient can volunteer; only the companion or a caregiver can step back. */
  setCompanion(me: Me, appointmentId: string, going: boolean) {
    this.require(me, "take_appointment");
    if (me.role === "patient") throw new HttpError(403, "forbidden", "The family decides who goes with you.");
    const a = this.appointments(me).find((x) => x.id === appointmentId);
    if (!a) throw new HttpError(404, "not_found", "That appointment isn't in this circle.");
    if (going) {
      if (a.companion && a.companion.id !== me.id) throw new HttpError(409, "taken", `${a.companion.name} is already going.`);
      this.db.prepare("UPDATE appointments SET companion_id = ? WHERE id = ?").run(me.id, appointmentId);
      this.log(me.circleId, me.id, "companion", `${me.name} will go with ${this.patientFirst(me)} to ${a.title}`);
    } else {
      if (a.companion?.id !== me.id && me.role !== "caregiver") throw new HttpError(403, "forbidden", "Only the person going can step back.");
      this.db.prepare("UPDATE appointments SET companion_id = NULL WHERE id = ?").run(appointmentId);
      this.log(me.circleId, me.id, "companion", `${me.name} can no longer go to ${a.title}`);
    }
    return this.appointments(me).find((x) => x.id === appointmentId)!;
  }

  activity(me: Me, limit = 40) {
    return (this.db.prepare("SELECT a.id, a.kind, a.text, a.at, u.name, u.role FROM activity a JOIN users u ON u.id = a.user_id WHERE a.circle_id = ? ORDER BY a.id DESC LIMIT ?").all(me.circleId, limit) as Row[]).map((r) => ({
      id: Number(r.id),
      kind: String(r.kind),
      text: String(r.text),
      at: String(r.at),
      by: String(r.name),
      byRole: r.role as Role,
    }));
  }

  /** Per-day adherence for the last `days` days, for the family overview. */
  adherence(me: Me, days = 14) {
    const now = this.localNow(me.circleId);
    return Array.from({ length: days }, (_, i) => addDays(now.date, i - days + 1)).map((d) => {
      const doses = this.dosesForDate(me, d).filter((x) => x.status !== "upcoming" && x.status !== "due");
      const taken = doses.filter((x) => x.status === "taken" || x.status === "taken_late").length;
      return { date: d, total: doses.length, taken, missed: doses.filter((x) => x.status === "missed").length, skipped: doses.filter((x) => x.status === "skipped").length };
    });
  }
}
