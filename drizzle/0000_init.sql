CREATE TABLE "activity" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"circle_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" text PRIMARY KEY NOT NULL,
	"circle_id" text NOT NULL,
	"title" text NOT NULL,
	"with_whom" text NOT NULL,
	"place" text NOT NULL,
	"starts_at_date" text NOT NULL,
	"starts_at_minute" integer NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"companion_id" text,
	"created_by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "circles" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"patient_name" text NOT NULL,
	"timezone" text NOT NULL,
	"utc_offset_min" integer NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"clock_shift_min" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dose_logs" (
	"dose_id" text PRIMARY KEY NOT NULL,
	"medicine_id" text NOT NULL,
	"status" text NOT NULL,
	"at_date" text NOT NULL,
	"at_minute" integer NOT NULL,
	"reason" text,
	"by_user" text NOT NULL,
	"logged_at" timestamp with time zone NOT NULL,
	CONSTRAINT "dose_logs_status" CHECK ("dose_logs"."status" IN ('taken', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "medicines" (
	"id" text PRIMARY KEY NOT NULL,
	"circle_id" text NOT NULL,
	"name" text NOT NULL,
	"strength" text NOT NULL,
	"form" text NOT NULL,
	"purpose" text DEFAULT '' NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"missed_dose_note" text DEFAULT '' NOT NULL,
	"schedule" jsonb NOT NULL,
	"units_per_dose" double precision NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text,
	"stock" double precision DEFAULT 0 NOT NULL,
	"critical" boolean DEFAULT false NOT NULL,
	"pill" jsonb NOT NULL,
	"stopped_at" timestamp with time zone,
	"replaces" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medicines_units" CHECK ("medicines"."units_per_dose" > 0),
	CONSTRAINT "medicines_stock" CHECK ("medicines"."stock" >= 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"circle_id" text NOT NULL,
	"name" text NOT NULL,
	"relation" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"password_hash" text NOT NULL,
	CONSTRAINT "users_role" CHECK ("users"."role" IN ('patient', 'caregiver', 'family'))
);
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_circle_id_circles_id_fk" FOREIGN KEY ("circle_id") REFERENCES "public"."circles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_circle_id_circles_id_fk" FOREIGN KEY ("circle_id") REFERENCES "public"."circles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_companion_id_users_id_fk" FOREIGN KEY ("companion_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_logs" ADD CONSTRAINT "dose_logs_medicine_id_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."medicines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_logs" ADD CONSTRAINT "dose_logs_by_user_users_id_fk" FOREIGN KEY ("by_user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicines" ADD CONSTRAINT "medicines_circle_id_circles_id_fk" FOREIGN KEY ("circle_id") REFERENCES "public"."circles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicines" ADD CONSTRAINT "medicines_replaces_medicines_id_fk" FOREIGN KEY ("replaces") REFERENCES "public"."medicines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_circle_id_circles_id_fk" FOREIGN KEY ("circle_id") REFERENCES "public"."circles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_circle" ON "activity" USING btree ("circle_id","at");--> statement-breakpoint
CREATE INDEX "appointments_circle" ON "appointments" USING btree ("circle_id","starts_at_date");--> statement-breakpoint
CREATE INDEX "circles_demo_created" ON "circles" USING btree ("created_at") WHERE "circles"."is_demo";--> statement-breakpoint
CREATE INDEX "dose_logs_med" ON "dose_logs" USING btree ("medicine_id");--> statement-breakpoint
CREATE INDEX "medicines_circle" ON "medicines" USING btree ("circle_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "users_circle" ON "users" USING btree ("circle_id");