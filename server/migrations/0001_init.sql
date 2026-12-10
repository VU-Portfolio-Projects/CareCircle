-- CareCircle schema (Postgres). Times of day are stored as the cared-for
-- person's local date + minute, because "8 am" means Amma's 8 am wherever the
-- family is. Instants (when something was logged) are timestamptz.

CREATE TABLE circles (
  id text PRIMARY KEY,
  name text NOT NULL,
  patient_name text NOT NULL,
  timezone text NOT NULL,
  utc_offset_min integer NOT NULL,
  -- A demo circle belongs to one visitor and is deleted after two days.
  is_demo boolean NOT NULL DEFAULT false,
  -- Minutes added to the real clock for this circle, so a visitor at 2 am
  -- still sees a believable afternoon. Always 0 for real circles.
  clock_shift_min integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX circles_demo_created ON circles (created_at) WHERE is_demo;

CREATE TABLE users (
  id text PRIMARY KEY,
  circle_id text NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  name text NOT NULL,
  relation text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('patient', 'caregiver', 'family')),
  password_hash text NOT NULL
);
CREATE UNIQUE INDEX users_email ON users (lower(email));
CREATE INDEX users_circle ON users (circle_id);

CREATE TABLE medicines (
  id text PRIMARY KEY,
  circle_id text NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  name text NOT NULL,
  strength text NOT NULL,
  form text NOT NULL,
  purpose text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  missed_dose_note text NOT NULL DEFAULT '',
  schedule jsonb NOT NULL,
  units_per_dose double precision NOT NULL CHECK (units_per_dose > 0),
  start_date text NOT NULL,
  end_date text,
  stock double precision NOT NULL DEFAULT 0 CHECK (stock >= 0),
  critical boolean NOT NULL DEFAULT false,
  pill jsonb NOT NULL,
  stopped_at timestamptz,
  -- Set when a schedule change started a new version of this medicine.
  replaces text REFERENCES medicines(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX medicines_circle ON medicines (circle_id);

-- One row per dose someone marked. The primary key is the dose itself, so two
-- people tapping "Taken" at once can't record it twice or take stock twice.
CREATE TABLE dose_logs (
  dose_id text PRIMARY KEY,
  medicine_id text NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('taken', 'skipped')),
  at_date text NOT NULL,
  at_minute integer NOT NULL,
  reason text,
  by_user text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  logged_at timestamptz NOT NULL
);
CREATE INDEX dose_logs_med ON dose_logs (medicine_id);

CREATE TABLE appointments (
  id text PRIMARY KEY,
  circle_id text NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  title text NOT NULL,
  with_whom text NOT NULL,
  place text NOT NULL,
  starts_at_date text NOT NULL,
  starts_at_minute integer NOT NULL,
  notes text NOT NULL DEFAULT '',
  companion_id text REFERENCES users(id) ON DELETE SET NULL,
  created_by text NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX appointments_circle ON appointments (circle_id, starts_at_date);

CREATE TABLE activity (
  id bigserial PRIMARY KEY,
  circle_id text NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  text text NOT NULL,
  at timestamptz NOT NULL
);
CREATE INDEX activity_circle ON activity (circle_id, id DESC);
