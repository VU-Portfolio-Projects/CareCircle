import { sql } from "drizzle-orm";
import { bigserial, boolean, check, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, type AnyPgColumn } from "drizzle-orm/pg-core";

/*
 * CareCircle schema. Times of day are stored as the cared-for person's local
 * date + minute, because "8 am" means Amma's 8 am wherever the family is.
 * Instants (when something was logged) are timestamptz.
 */

export const circles = pgTable(
  "circles",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    patientName: text("patient_name").notNull(),
    timezone: text().notNull(),
    utcOffsetMin: integer("utc_offset_min").notNull(),
    /** A demo circle belongs to one visitor and is deleted after two days. */
    isDemo: boolean("is_demo").notNull().default(false),
    /** Minutes added to the real clock for this circle, so a visitor at 2 am still sees an afternoon. 0 for real circles. */
    clockShiftMin: integer("clock_shift_min").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("circles_demo_created").on(t.createdAt).where(sql`${t.isDemo}`)],
);

export const users = pgTable(
  "users",
  {
    id: text().primaryKey(),
    circleId: text("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    name: text().notNull(),
    relation: text().notNull(),
    email: text().notNull(),
    role: text().notNull(),
    passwordHash: text("password_hash").notNull(),
  },
  (t) => [uniqueIndex("users_email").on(sql`lower(${t.email})`), index("users_circle").on(t.circleId), check("users_role", sql`${t.role} IN ('patient', 'caregiver', 'family')`)],
);

export const medicines = pgTable(
  "medicines",
  {
    id: text().primaryKey(),
    circleId: text("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    name: text().notNull(),
    strength: text().notNull(),
    form: text().notNull(),
    purpose: text().notNull().default(""),
    instructions: text().notNull().default(""),
    missedDoseNote: text("missed_dose_note").notNull().default(""),
    schedule: jsonb().notNull(),
    unitsPerDose: doublePrecision("units_per_dose").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    stock: doublePrecision().notNull().default(0),
    critical: boolean().notNull().default(false),
    pill: jsonb().notNull(),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    /** Set when a schedule change started a new version of this medicine. */
    replaces: text().references((): AnyPgColumn => medicines.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("medicines_circle").on(t.circleId), check("medicines_units", sql`${t.unitsPerDose} > 0`), check("medicines_stock", sql`${t.stock} >= 0`)],
);

/** One row per dose someone marked. The primary key is the dose itself, so two people tapping "Taken" at once can't record it twice. */
export const doseLogs = pgTable(
  "dose_logs",
  {
    doseId: text("dose_id").primaryKey(),
    medicineId: text("medicine_id").notNull().references(() => medicines.id, { onDelete: "cascade" }),
    status: text().notNull(),
    atDate: text("at_date").notNull(),
    atMinute: integer("at_minute").notNull(),
    reason: text(),
    byUser: text("by_user").notNull().references(() => users.id, { onDelete: "cascade" }),
    loggedAt: timestamp("logged_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("dose_logs_med").on(t.medicineId), check("dose_logs_status", sql`${t.status} IN ('taken', 'skipped')`)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: text().primaryKey(),
    circleId: text("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    title: text().notNull(),
    withWhom: text("with_whom").notNull(),
    place: text().notNull(),
    startsAtDate: text("starts_at_date").notNull(),
    startsAtMinute: integer("starts_at_minute").notNull(),
    notes: text().notNull().default(""),
    companionId: text("companion_id").references(() => users.id, { onDelete: "set null" }),
    createdBy: text("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [index("appointments_circle").on(t.circleId, t.startsAtDate)],
);

export const activity = pgTable(
  "activity",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    circleId: text("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    text: text().notNull(),
    at: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index("activity_circle").on(t.circleId, t.at)],
);
