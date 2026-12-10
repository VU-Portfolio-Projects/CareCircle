import { randomUUID } from "node:crypto";
import { z } from "zod";
import { all, one, tx, type Db, type Q, type Row } from "./db";
import { can, type Action, type Role } from "@/lib/domain/roles";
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
} from "@/lib/domain/schedule";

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

/** The signed-in person, as the app sees them. */
export interface Me {
  id: string;
  circleId: string;
  name: string;
  relation: string;
  email: string;
  role: Role;
  /** True in a visitor's private demo circle (which can switch between its three people). */
  isDemo: boolean;
}

/** The signed-in person plus what the server needs about their circle. Never sent to the app as is. */
export interface Ctx extends Me {
  patientName: string;
  utcOffsetMin: number;
  clockShiftMin: number;
}

export const publicMe = (c: Ctx): Me => ({ id: c.id, circleId: c.circleId, name: c.name, relation: c.relation, email: c.email, role: c.role, isDemo: c.isDemo });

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

export const fmtTime = (minute: number) => {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

export class CareService {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The circle's clock: the server clock plus the circle's demo shift (0 for real circles). */
  clock(c: Pick<Ctx, "clockShiftMin">): Date {
    return new Date(this.now().getTime() + c.clockShiftMin * 60_000);
  }

  localNow(c: Pick<Ctx, "clockShiftMin" | "utcOffsetMin">) {
    return localNow(this.clock(c), c.utcOffsetMin);
  }

  // ---- people ---------------------------------------------------------------

  async me(userId: string): Promise<Ctx> {
    const u = await one(
      this.db,
      `SELECT u.id, u.circle_id, u.name, u.relation, u.email, u.role, c.is_demo, c.patient_name, c.utc_offset_min, c.clock_shift_min
         FROM users u JOIN circles c ON c.id = u.circle_id WHERE u.id = $1`,
      [userId],
    );
    if (!u) throw new HttpError(401, "unauthenticated", "Sign in again.");
    return {
      id: String(u.id),
      circleId: String(u.circle_id),
      name: String(u.name),
      relation: String(u.relation),
      email: String(u.email),
      role: u.role as Role,
      isDemo: Boolean(u.is_demo),
      patientName: String(u.patient_name),
      utcOffsetMin: Number(u.utc_offset_min),
      clockShiftMin: Number(u.clock_shift_min),
    };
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

  async circle(me: Ctx) {
    const c = (await one(this.db, "SELECT * FROM circles WHERE id = $1", [me.circleId]))!;
    const members = (
      await all(
        this.db,
        "SELECT id, name, relation, role FROM users WHERE circle_id = $1 ORDER BY CASE role WHEN 'patient' THEN 0 WHEN 'caregiver' THEN 1 ELSE 2 END, name",
        [me.circleId],
      )
    ).map((u) => ({ id: String(u.id), name: String(u.name), relation: String(u.relation), role: u.role as Role }));
    return {
      id: String(c.id),
      name: String(c.name),
      patientName: String(c.patient_name),
      timezone: String(c.timezone),
      isDemo: Boolean(c.is_demo),
      clockShifted: Number(c.clock_shift_min) !== 0,
      members,
      me: publicMe(me),
    };
  }

  private async log(q: Q, me: Ctx, kind: string, text: string) {
    await q.query("INSERT INTO activity (circle_id, user_id, kind, text, at) VALUES ($1,$2,$3,$4,$5)", [me.circleId, me.id, kind, text, this.clock(me)]);
  }

  // ---- medicines ------------------------------------------------------------

  private toMedicine(r: Row): Medicine {
    return {
      id: String(r.id),
      name: String(r.name),
      strength: String(r.strength),
      form: String(r.form),
      purpose: String(r.purpose),
      instructions: String(r.instructions),
      missedDoseNote: String(r.missed_dose_note) || DEFAULT_MISSED_NOTE,
      schedule: r.schedule as Schedule,
      unitsPerDose: Number(r.units_per_dose),
      startDate: String(r.start_date),
      endDate: (r.end_date as string | null) ?? null,
      stock: Number(r.stock),
      critical: Boolean(r.critical),
      pill: r.pill as z.infer<typeof Pill>,
      stoppedAt: iso(r.stopped_at),
    };
  }

  async medicine(me: Me, id: string, q: Q = this.db): Promise<Medicine> {
    const r = await one(q, "SELECT * FROM medicines WHERE id = $1 AND circle_id = $2", [id, me.circleId]);
    if (!r) throw new HttpError(404, "not_found", "That medicine isn't in this circle.");
    return this.toMedicine(r);
  }

  /** Every medicine record in the circle, including stopped ones and earlier versions (needed for history). */
  private async allMedicines(circleId: string): Promise<Medicine[]> {
    return (await all(this.db, "SELECT * FROM medicines WHERE circle_id = $1 ORDER BY name, created_at", [circleId])).map((r) => this.toMedicine(r));
  }

  private async logsFor(doseIds: string[]) {
    const out = new Map<string, DoseLog & { by: string; reason: string | null; loggedAt: string }>();
    if (!doseIds.length) return out;
    const rows = await all(this.db, "SELECT l.*, u.name AS by_name FROM dose_logs l JOIN users u ON u.id = l.by_user WHERE l.dose_id = ANY($1::text[])", [doseIds]);
    for (const r of rows)
      out.set(String(r.dose_id), {
        status: r.status as "taken" | "skipped",
        atDate: String(r.at_date),
        atMinute: Number(r.at_minute),
        by: String(r.by_name),
        reason: (r.reason as string | null) ?? null,
        loggedAt: iso(r.logged_at)!,
      });
    return out;
  }

  /** Each scheduled dose on the given dates, with its status. One query for the medicines, one for the logs. */
  private async dosesForDates(me: Ctx, dates: string[], meds?: Medicine[]) {
    const now = this.localNow(me);
    const list = meds ?? (await this.allMedicines(me.circleId));
    const doses: Array<Dose & { medicine: Medicine }> = [];
    for (const date of dates) for (const m of list) for (const d of dosesOn(m, date)) doses.push({ ...d, medicine: m });
    const logs = await this.logsFor(doses.map((d) => d.id));
    const byDate = new Map(dates.map((d) => [d, [] as ReturnType<typeof view>[]]));
    const view = (d: Dose & { medicine: Medicine }) => {
      const log = logs.get(d.id);
      const m = d.medicine;
      return {
        id: d.id,
        time: d.time,
        minute: d.minute,
        date: d.date,
        status: statusOf(d, log, now) as DoseStatus,
        log: log ? { status: log.status, by: log.by, atMinute: log.atMinute, atDate: log.atDate, reason: log.reason, loggedAt: log.loggedAt } : null,
        medicine: { id: m.id, name: m.name, strength: m.strength, form: m.form, instructions: m.instructions, purpose: m.purpose, unitsPerDose: m.unitsPerDose, critical: m.critical, pill: m.pill, missedDoseNote: m.missedDoseNote },
      };
    };
    for (const d of doses) byDate.get(d.date)!.push(view(d));
    for (const v of byDate.values()) v.sort((a, b) => a.minute - b.minute || a.medicine.name.localeCompare(b.medicine.name));
    return byDate;
  }

  async today(me: Ctx, date?: string) {
    const now = this.localNow(me);
    const day = date ?? now.date;
    const meds = await this.allMedicines(me.circleId);
    const doses = (await this.dosesForDates(me, [day], meds)).get(day)!;
    const first = me.patientName.split(" ")[0];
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
          body: d.medicine.critical ? `This one matters. Call ${first} to check. ${d.medicine.missedDoseNote}` : d.medicine.missedDoseNote,
          medicineId: d.medicine.id,
        });
      }
      for (const m of meds.filter((x) => this.isCurrent(x, now.date))) {
        if (needsRefill(m, m.stock, now.date)) {
          const left = daysOfStock(m, m.stock, now.date) ?? 0;
          alerts.push({
            kind: "refill",
            severity: left <= 2 ? "urgent" : "warning",
            title: `${m.name} runs out ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}`,
            body: `${m.stock} ${m.form}${m.stock === 1 ? "" : "s"} left. Order a refill.`,
            medicineId: m.id,
          });
        }
      }
      for (const a of (await this.appointments(me)).filter((x) => !x.companion && x.daysAway >= 0 && x.daysAway <= 3)) {
        alerts.push({ kind: "companion", severity: "info", title: `Nobody is going with ${first} to ${a.title}`, body: `${a.whenLabel}. Say you'll go, so nobody has to ask.`, appointmentId: a.id });
      }
    }
    return {
      date: day,
      isToday: day === now.date,
      nowMinute: now.minute,
      patientName: me.patientName,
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
  async medicines(me: Ctx) {
    const now = this.localNow(me);
    const days = Array.from({ length: 7 }, (_, i) => addDays(now.date, i - 6));
    const all_ = await this.allMedicines(me.circleId);
    const byDay = await this.dosesForDates(me, days, all_);
    const prevOf = new Map<string, string>();
    for (const r of await all(this.db, "SELECT id, replaces FROM medicines WHERE circle_id = $1 AND replaces IS NOT NULL", [me.circleId])) prevOf.set(String(r.id), String(r.replaces));
    // A medicine's history includes its earlier versions.
    const lineage = (id: string) => {
      const ids = new Set([id]);
      for (let cur = prevOf.get(id); cur && !ids.has(cur); cur = prevOf.get(cur)) ids.add(cur);
      return ids;
    };
    return all_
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

  async addMedicine(me: Ctx, input: unknown) {
    this.require(me, "edit_medicines");
    const m = this.parseMedicine(input);
    const id = randomUUID();
    await tx(this.db, async (c) => {
      await this.insertMedicine(c, me, id, m, null);
      await this.log(c, me, "medicine_added", `${me.name} added ${m.name} ${m.strength}`.trim());
    });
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

  private async insertMedicine(q: Q, me: Ctx, id: string, m: MedicineInput, replaces: string | null) {
    await q.query(
      `INSERT INTO medicines (id, circle_id, name, strength, form, purpose, instructions, missed_dose_note, schedule, units_per_dose, start_date, end_date, stock, critical, pill, replaces, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [id, me.circleId, m.name, m.strength, m.form, m.purpose, m.instructions, m.missedDoseNote, JSON.stringify(m.schedule), m.unitsPerDose, m.startDate, m.endDate, m.stock, m.critical, JSON.stringify(m.pill), replaces, this.clock(me)],
    );
  }

  /**
   * Changing a medicine's schedule or dose doesn't rewrite history. The old
   * version ends yesterday and a new version starts today, so last week still
   * shows what was actually prescribed last week. Doses already marked today
   * move to the new version if their time still exists.
   */
  async updateMedicine(me: Ctx, id: string, input: unknown) {
    this.require(me, "edit_medicines");
    const old = await this.medicine(me, id);
    const next = this.parseMedicine(input);
    const today = this.localNow(me).date;
    const doseChanged = JSON.stringify(old.schedule) !== JSON.stringify(next.schedule) || old.unitsPerDose !== next.unitsPerDose;
    if (!doseChanged || old.startDate >= today) {
      await tx(this.db, async (c) => {
        await c.query(
          `UPDATE medicines SET name=$1, strength=$2, form=$3, purpose=$4, instructions=$5, missed_dose_note=$6, schedule=$7, units_per_dose=$8, start_date=$9, end_date=$10, stock=$11, critical=$12, pill=$13 WHERE id = $14`,
          [next.name, next.strength, next.form, next.purpose, next.instructions, next.missedDoseNote, JSON.stringify(next.schedule), next.unitsPerDose, next.startDate, next.endDate, next.stock, next.critical, JSON.stringify(next.pill), id],
        );
        await this.log(c, me, "medicine_edited", `${me.name} updated ${next.name}`);
      });
      return this.medicine(me, id);
    }
    const newId = randomUUID();
    await tx(this.db, async (c) => {
      await c.query("UPDATE medicines SET end_date = $1 WHERE id = $2", [addDays(today, -1), id]);
      await this.insertMedicine(c, me, newId, { ...next, startDate: today }, id);
      const times = new Set(next.schedule.times);
      for (const r of await all(c, "SELECT dose_id FROM dose_logs WHERE medicine_id = $1 AND dose_id LIKE $2", [id, `%@${today}T%`])) {
        const p = parseDoseId(String(r.dose_id))!;
        if (times.has(p.time)) await c.query("UPDATE dose_logs SET dose_id = $1, medicine_id = $2 WHERE dose_id = $3", [`${newId}@${p.date}T${p.time}`, newId, String(r.dose_id)]);
      }
      await this.log(c, me, "medicine_edited", `${me.name} changed the schedule for ${next.name}, starting today`);
    });
    return this.medicine(me, newId);
  }

  async stopMedicine(me: Ctx, id: string) {
    this.require(me, "edit_medicines");
    const m = await this.medicine(me, id);
    const today = this.localNow(me).date;
    // Ends yesterday, so today's remaining doses disappear. (If it only started today, it simply never had any.)
    await tx(this.db, async (c) => {
      await c.query("UPDATE medicines SET stopped_at = $1, end_date = $2 WHERE id = $3", [this.clock(me), addDays(today, -1), id]);
      await this.log(c, me, "medicine_stopped", `${me.name} stopped ${m.name}`);
    });
  }

  async refill(me: Ctx, id: string, units: number) {
    this.require(me, "refill");
    if (!(units > 0 && units <= 1000)) throw new HttpError(400, "invalid_refill", "Enter how many you got, between 1 and 1,000.");
    const m = await this.medicine(me, id);
    await tx(this.db, async (c) => {
      await c.query("UPDATE medicines SET stock = stock + $1 WHERE id = $2", [units, id]);
      await this.log(c, me, "refill", `${me.name} added ${units} ${m.form}s of ${m.name}`);
    });
    return this.medicine(me, id);
  }

  // ---- marking doses --------------------------------------------------------

  /** Validates a dose id against the schedule: you can't mark a dose that was never prescribed. */
  private async resolveDose(me: Ctx, doseId: string) {
    const p = parseDoseId(doseId);
    if (!p) throw new HttpError(400, "invalid_dose", "That isn't a dose.");
    const m = await this.medicine(me, p.medicineId);
    const dose = dosesOn(m, p.date).find((d) => d.time === p.time);
    if (!dose) throw new HttpError(404, "not_scheduled", "That dose isn't on the schedule.");
    const now = this.localNow(me);
    if (p.date > now.date) throw new HttpError(422, "future_dose", "You can't mark a dose for a future day.");
    return { m, dose, now };
  }

  async markTaken(me: Ctx, doseId: string, opts: { confirmEarly?: boolean } = {}) {
    this.require(me, "mark_dose");
    const { m, dose, now } = await this.resolveDose(me, doseId);
    const early = dose.date === now.date ? dose.minute - now.minute : -1;
    if (early > EARLY_CONFIRM_MIN && !opts.confirmEarly) {
      throw new HttpError(409, "too_early", `This dose isn't due until ${fmtTime(dose.minute)}. Is this the right one?`);
    }
    return tx(this.db, async (c) => {
      // The dose id is the primary key: if two people tap at once, exactly one insert wins.
      const inserted = await one(
        c,
        "INSERT INTO dose_logs (dose_id, medicine_id, status, at_date, at_minute, by_user, logged_at) VALUES ($1,$2,'taken',$3,$4,$5,$6) ON CONFLICT (dose_id) DO NOTHING RETURNING dose_id",
        [doseId, m.id, now.date, now.minute, me.id, this.clock(me)],
      );
      if (!inserted) {
        const existing = (await one(c, "SELECT l.status, u.name FROM dose_logs l JOIN users u ON u.id = l.by_user WHERE dose_id = $1", [doseId]))!;
        if (existing.status === "taken") return { replayed: true, status: "taken" as const, by: String(existing.name) };
        throw new HttpError(409, "already_marked", `${existing.name} already marked this dose as skipped. Undo that first.`);
      }
      // Stock never goes negative: if it was already zero, the count was wrong, not the dose.
      await c.query("UPDATE medicines SET stock = GREATEST(0, stock - $1) WHERE id = $2", [m.unitsPerDose, m.id]);
      const who = me.role === "patient" ? me.name.split(" ")[0] : `${me.name} (for ${me.patientName.split(" ")[0]})`;
      await this.log(c, me, "dose_taken", `${who} marked ${m.name} ${fmtTime(dose.minute)} as taken`);
      return { replayed: false, status: "taken" as const, by: me.name };
    });
  }

  async markSkipped(me: Ctx, doseId: string, reason: string) {
    this.require(me, "mark_dose");
    const { m, dose, now } = await this.resolveDose(me, doseId);
    const r = reason.trim().slice(0, 120);
    if (!r) throw new HttpError(400, "reason_required", "Say why it was skipped, so the family and the doctor know.");
    return tx(this.db, async (c) => {
      const inserted = await one(
        c,
        "INSERT INTO dose_logs (dose_id, medicine_id, status, at_date, at_minute, reason, by_user, logged_at) VALUES ($1,$2,'skipped',$3,$4,$5,$6,$7) ON CONFLICT (dose_id) DO NOTHING RETURNING dose_id",
        [doseId, m.id, now.date, now.minute, r, me.id, this.clock(me)],
      );
      if (!inserted) throw new HttpError(409, "already_marked", "This dose is already marked. Undo it first.");
      await this.log(c, me, "dose_skipped", `${me.name.split(" ")[0]} skipped ${m.name} ${fmtTime(dose.minute)}: ${r}`);
      return { status: "skipped" as const };
    });
  }

  /** Undo a mark within 15 minutes (or any time, for a caregiver). Gives the stock back. */
  async undo(me: Ctx, doseId: string) {
    this.require(me, "mark_dose");
    const { m } = await this.resolveDose(me, doseId);
    await tx(this.db, async (c) => {
      const l = await one(c, "SELECT * FROM dose_logs WHERE dose_id = $1 FOR UPDATE", [doseId]);
      if (!l) throw new HttpError(404, "not_marked", "That dose isn't marked.");
      const ageMin = (this.clock(me).getTime() - new Date(l.logged_at as Date).getTime()) / 60_000;
      if (me.role !== "caregiver" && (String(l.by_user) !== me.id || ageMin > 15)) {
        throw new HttpError(403, "too_late_to_undo", "Only the person who marked it can undo, within 15 minutes. Ask a caregiver to correct it.");
      }
      await c.query("DELETE FROM dose_logs WHERE dose_id = $1", [doseId]);
      if (l.status === "taken") await c.query("UPDATE medicines SET stock = stock + $1 WHERE id = $2", [m.unitsPerDose, m.id]);
      await this.log(c, me, "dose_undone", `${me.name.split(" ")[0]} undid ${m.name} ${l.status === "taken" ? "taken" : "skipped"}`);
    });
  }

  // ---- appointments ---------------------------------------------------------

  async appointments(me: Ctx, q: Q = this.db) {
    const now = this.localNow(me);
    const rows = await all(
      q,
      `SELECT a.*, u.name AS companion_name FROM appointments a LEFT JOIN users u ON u.id = a.companion_id
        WHERE a.circle_id = $1 AND a.starts_at_date >= $2 ORDER BY a.starts_at_date, a.starts_at_minute`,
      [me.circleId, addDays(now.date, -1)],
    );
    const dateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    return rows.map((r) => {
      const date = String(r.starts_at_date);
      const daysAway = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86_400_000);
      const minute = Number(r.starts_at_minute);
      const rel = daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : daysAway === -1 ? "Yesterday" : dateFmt.format(new Date(`${date}T00:00:00Z`));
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

  async addAppointment(me: Ctx, input: unknown) {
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
    if (r.data.date < this.localNow(me).date) throw new HttpError(400, "invalid_appointment", "That date has passed.");
    const id = randomUUID();
    await tx(this.db, async (c) => {
      await c.query(
        "INSERT INTO appointments (id, circle_id, title, with_whom, place, starts_at_date, starts_at_minute, notes, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [id, me.circleId, r.data.title, r.data.withWhom, r.data.place, r.data.date, toMinute(r.data.time), r.data.notes, me.id],
      );
      await this.log(c, me, "appointment_added", `${me.name} added ${r.data.title}`);
    });
    return (await this.appointments(me)).find((a) => a.id === id)!;
  }

  /** "I'll take her." Anyone except the patient can volunteer; only the companion or a caregiver can step back. */
  async setCompanion(me: Ctx, appointmentId: string, going: boolean) {
    this.require(me, "take_appointment");
    if (me.role === "patient") throw new HttpError(403, "forbidden", "The family decides who goes with you.");
    const first = me.patientName.split(" ")[0];
    await tx(this.db, async (c) => {
      const a = await one(c, "SELECT a.id, a.title, a.companion_id, u.name AS companion_name FROM appointments a LEFT JOIN users u ON u.id = a.companion_id WHERE a.id = $1 AND a.circle_id = $2 FOR UPDATE OF a", [appointmentId, me.circleId]);
      if (!a) throw new HttpError(404, "not_found", "That appointment isn't in this circle.");
      if (going) {
        if (a.companion_id && a.companion_id !== me.id) throw new HttpError(409, "taken", `${a.companion_name} is already going.`);
        await c.query("UPDATE appointments SET companion_id = $1 WHERE id = $2", [me.id, appointmentId]);
        await this.log(c, me, "companion", `${me.name} will go with ${first} to ${a.title}`);
      } else {
        if (a.companion_id !== me.id && me.role !== "caregiver") throw new HttpError(403, "forbidden", "Only the person going can step back.");
        await c.query("UPDATE appointments SET companion_id = NULL WHERE id = $1", [appointmentId]);
        await this.log(c, me, "companion", `${me.name} can no longer go to ${a.title}`);
      }
    });
    return (await this.appointments(me)).find((x) => x.id === appointmentId)!;
  }

  async activity(me: Ctx, limit = 40) {
    return (
      await all(
        this.db,
        "SELECT a.id, a.kind, a.text, a.at, u.name, u.role FROM activity a JOIN users u ON u.id = a.user_id WHERE a.circle_id = $1 ORDER BY a.at DESC, a.id DESC LIMIT $2",
        [me.circleId, limit],
      )
    ).map((r) => ({ id: Number(r.id), kind: String(r.kind), text: String(r.text), at: iso(r.at)!, by: String(r.name), byRole: r.role as Role }));
  }

  /** Per-day adherence for the last `days` days, for the family overview. */
  async adherence(me: Ctx, days = 14) {
    const now = this.localNow(me);
    const dates = Array.from({ length: days }, (_, i) => addDays(now.date, i - days + 1));
    const byDay = await this.dosesForDates(me, dates);
    return dates.map((d) => {
      const doses = byDay.get(d)!.filter((x) => x.status !== "upcoming" && x.status !== "due");
      const taken = doses.filter((x) => x.status === "taken" || x.status === "taken_late").length;
      return { date: d, total: doses.length, taken, missed: doses.filter((x) => x.status === "missed").length, skipped: doses.filter((x) => x.status === "skipped").length };
    });
  }
}

export type TodayView = Awaited<ReturnType<CareService["today"]>>;
export type DoseView = TodayView["doses"][number];
export type Alert = TodayView["alerts"][number];
export type MedicineView = Awaited<ReturnType<CareService["medicines"]>>[number];
export type AppointmentView = Awaited<ReturnType<CareService["appointments"]>>[number];
export type CircleView = Awaited<ReturnType<CareService["circle"]>>;
export type ActivityItem = Awaited<ReturnType<CareService["activity"]>>[number];
export type AdherenceDay = Awaited<ReturnType<CareService["adherence"]>>[number];
