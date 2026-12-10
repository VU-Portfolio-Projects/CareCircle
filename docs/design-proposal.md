# CareCircle: design proposal and Vercel plan

Written for the owner, December 2026. Everything below is built and tested; the last section lists the deploy steps.

**In one paragraph:** CareCircle was an Expo (React Native) app with a Fastify API on a `node:sqlite` file. As checked in it could not start, and its demo would have been shared by every visitor and gone stale within a day. On your instruction it is now one Next.js 16 app: an installable web app with a large-text view for the parent, on Neon Postgres, deployed as one Vercel project. Every visitor gets a private copy of Lakshmi's circle, written relative to the moment they arrive. The domain rules, the roles and the "tracks, never advises" stance are unchanged, and the tests that guard them were carried over.

---

## 1. Where it stood

### What worked

- **The domain model was the strongest part.** Schedules (daily, some days, every few days, courses with an end date), dose states across midnight, refill forecasts that don't nag about a course that ends before the stock runs out, and schedule changes that start a new version today so last week's history stays true. All of it was in pure functions with 22 passing tests.
- **The product thinking was right.** Doses are grouped by time ("the 8 o'clock tablets"), each pill is drawn as it looks, a missed dose shows the leaflet's words rather than advice, skipping needs a reason, and marking a dose more than three hours early asks for confirmation. Visits have "I'll go".
- **Roles were enforced on the server**, not only hidden in the UI.

### What was weak (with evidence)

| Area | Finding |
|---|---|
| **It didn't run** | `app/package.json` pinned `expo ^44.0.6` next to `expo-router ^58` and `react-native ^0.72`. `npx expo --version` started the legacy `expo-cli` 6.3.12, which prints "does not support Node +17". Nothing could be started or exported as checked in. |
| **Hosting** | The API kept its data in a `node:sqlite` file. Vercel functions have no persistent disk, so it could not be hosted there as it was. |
| **The demo** | Three shared logins on one seeded database. On a public site, one visitor's taps change every other visitor's demo. The seed was written once, relative to the hour it ran, so by the next morning every dose showed as missed. The README worked around this with a `DEMO_NOW` variable that a visitor can't set. |
| **Family "Today" on a phone** | The day was drawn as dots on a 6 am–11 pm line. The 7 am and 8 am slots overlapped at phone width (visible in the old `family-today.png` as "1 3" on top of each other), and the line was hidden from screen readers in favour of one long label. |
| **Parent "Today"** | A slot with a missed dose repeated the red "Not taken yet" box inside every medicine row, put "Took it" and "Skip" on every row as well as the big button, and showed already-taken medicines with the same weight as the one still due. |
| **Wide screens** | A 620 px phone column in the middle of a grey page. Nothing used the space a caregiver at a laptop has. |
| **Forms** | Visit dates were typed as `YYYY-MM-DD` text, extra dose times as 24-hour text. A new medicine's start date came from the device's clock, not the parent's timezone: Arjun in Dubai adding a medicine just after midnight Kochi time would start it a day late. |
| **Accessibility** | Good intentions (status as symbol + word + colour, 44 px targets, `role`/`aria-*` props), but no skip link, no landmarks, the weekly grid was a set of coloured boxes with one summary label, and no dark mode. |
| **Docs** | Accurate about limits (reminders "written and type-checked but not run on a phone"), but they described a stack that couldn't run and a demo that only worked with a pinned clock. |

---

## 2. What changed, and why

### Expo replaced by Next.js (your decision)

All the portfolio apps now share one stack: Next.js on Vercel with Postgres. For CareCircle that means:

- **One codebase, one deploy.** Server Components read the data and Server Actions make every change, so the API, the business rules and the UI ship together. There is no separate API to keep in sync with three app builds.
- **It still works as a phone app.** CareCircle is an installable web app: a web manifest, icons, a standalone display mode, and a service worker so reminders can appear as system notifications. On Android it installs from the browser menu; on an iPhone, from Share, then Add to Home Screen.
- **What was lost, said plainly:** a native app can ring at 8 pm even when it's closed. A web app can't do that without Web Push sent at the exact minute, and a free Vercel schedule runs at most every 15 minutes with up to 15 minutes of jitter. So reminders now ring **while CareCircle is open** (a tab or the installed app): an on-screen banner, plus a system notification if allowed. The app says this where the person turns reminders on, and suggests the phone's own alarm as a backup. Web Push is in "Out of scope".

### Visual direction: a kitchen calendar, not a dashboard

The people using this are a 74-year-old with tired eyes and her worried children, so the visual language aims for calm and legible rather than clinical.

- **Type:** Atkinson Hyperlegible Next, a variable font from the Braille Institute in which easily confused characters (I, l and 1; O and 0) are drawn differently. Body text is 18 px. **Larger text** raises the root size to 22 px, and because every size is in `rem`, spacing and buttons grow with it. It defaults on for the parent, is saved per device in a cookie, and is applied on the server, so the page never flashes small first. Times use tabular figures and never wrap.
- **Colour:** a warm paper background (`#faf7f2`) instead of cold grey, white cards, one brand colour (plum `#5b2a86`) for actions, and four colours that only ever mean dose status: green taken, red not taken, amber late or running low, blue due now. Every status is also a symbol and a word (✓ Taken, ! Not taken, – Skipped, ● Due now), so it reads in greyscale and for colour-blind people.
- **Dark mode** follows the device setting, with its own palette checked for contrast (status colours lighten; the "taken" button gets dark text on light green).
- **Shape:** large radii (24 px cards, 16 px buttons), soft shadows, a 6 px coloured left edge on alerts by severity.
- **Motion:** almost none. Buttons press in slightly, and the "Marked as taken. Undo" message rises in. Both are switched off under `prefers-reduced-motion`.

### Layout

- **Phone (360 px and up):** a bottom tab bar with 64 px targets. The parent gets three tabs (Today, Visits, You); the family gets five (adding Medicines and Updates).
- **Desktop (1024 px and up):** the tab bar becomes a left rail with the wordmark. The family's Today becomes two columns: alerts and doses on the left; the next visit and the two-week chart on the right. The parent's view stays a single centred column, because one thing at a time is the point.
- **Demo bar:** in a demo circle, a thin band at the top says who you are ("You're Priya, caregiver") with one-tap buttons to see the same circle as Lakshmi or Arjun. If the visitor arrives at night in Kochi, it also says the demo's clock starts at lunchtime.

### Key screens

1. **Welcome.** A headline in plain words ("Know Amma took her medicines, without calling three times a day"), three "Try it as" cards (Lakshmi, Priya, Arjun) that each create a private demo circle, and email sign-in folded away for real accounts.
2. **Parent's Today.** A greeting and the date. Then a card for anything missed and a card for the next time slot: time in large figures, each pill drawn at 48 px, one 64 px **I've taken all 3** button. The missed-dose note appears once per slot, not once per medicine. Medicines already taken in that slot show "✓ Taken at 8:28 am (Priya)". Later slots are a short list with the pills drawn small, and finished slots are a short list with a status tag.
3. **Family's Today.** "Lakshmi's day: 3 of 9 taken so far, 1 not taken" in red or green. Below it, **the day as a row of time-slot chips** (7:00 am ✓ Taken · 8:00 am ! Not taken · *Now, 11:00 am* · 2:00 pm ○ Later …). It's a real ordered list, so nothing overlaps and a screen reader reads it in order. Then "Needs a look": missed critical doses (urgent), stock running out (with "Record a refill"), and visits within three days with nobody going (with "I'll go with Lakshmi"). Then every slot as a native `<details>` row that opens into the same slot card the parent uses. The side column has the next visit and the 14-day chart.
4. **Medicines.** Cards in two columns on desktop, each with the pill, the schedule in words, a 7-day grid (a real `<table>` with row and column headers), stock and adherence. A medicine running low gets an amber edge.
5. **Medicine detail.** How to take it, "If a dose is missed" in the caregiver's or leaflet's words, this week's grid, stock with a refill form, and for caregivers "Change dose or schedule" and a two-step "Stop this medicine".
6. **Add or change a medicine.** A live preview of the pill and the schedule in words at the top. Real radio buttons and checkboxes styled as chips, a native time picker for extra times, a native date picker for the course end, and the start date taken from the parent's timezone.
7. **Visits.** Each visit says who is going ("✓ Arjun is going" or "! Nobody is going yet") with "I'll go with Lakshmi". The parent sees "The family is arranging who goes with you" instead of a gap. Caregivers add visits with native date and time pickers.
8. **Updates.** Who did what and when, newest first, each with a symbol and a hidden word for screen readers.
9. **You.** The larger-text switch, reminders (parent only), the circle's members, how to add the app to the home screen, and sign out.

### Accessibility and mobile

- Landmarks (`nav`, `main`, labelled sections), a skip link, one `h1` per page, real lists and tables.
- Visible 3 px focus rings; every control works from the keyboard. Choice chips are real radio buttons and checkboxes.
- Touch targets are at least 44 px (48 px for most buttons, 64 px for the parent's main button and the tab bar).
- `lang="en-IN"`, zoom never disabled, safe-area padding for notched phones, `100dvh` so mobile browser bars don't cut the layout.
- Status never by colour alone (symbol + word + colour); the weekly grid also uses shape (filled circle, red square with "!").
- Results are announced: the undo message is a polite live region, errors are alerts.
- A browser test fails if any page is wider than the screen at 360 px. It exists because the family page once was.

### Unchanged on purpose

Every rule in the domain layer: grouping by time, the 30-minute due window, "missed" after 2 hours, the 3-hour early confirmation, skip reasons, the 15-minute undo (any time for a caregiver), stock never below zero, versioned schedule changes, the role matrix, and **CareCircle tracks, it never advises**.

---

## 3. Hosting on Vercel

| Before | Now | Why |
|---|---|---|
| Expo app + Fastify API | One Next.js 16 app (App Router) | Owner's decision; one deploy; Server Actions instead of a REST layer |
| `node:sqlite` file | Neon Postgres (Singapore) via `pg`, one small pool per instance with `attachDatabasePool` | Functions have no persistent disk |
| `CREATE TABLE IF NOT EXISTS` at start-up | Drizzle schema (`src/db/schema.ts`) and SQL migrations in `drizzle/`, applied with `npm run db:migrate` from the laptop, never from the build | Repeatable, reviewable schema changes |
| One SQLite transaction per write | Postgres transactions; "two people tap Taken" relies on `INSERT … ON CONFLICT DO NOTHING` on the dose id; undo and "I'll go" lock their row | Correct under real concurrency. A test fires nine taps at one dose |
| JWT in AsyncStorage + `Authorization` header | Signed, http-only, `SameSite=Lax` session cookie (HS256, 30 days) | Web-native, not readable by scripts |
| Shared demo logins + `DEMO_NOW` | A private demo circle per visitor (below) | A public demo must be believable for everyone |

Drizzle owns the schema and migrations. The queries themselves are hand-written SQL through the same `pg` pool: the hot paths (`ON CONFLICT`, `unnest` batch inserts, `FOR UPDATE`) read more clearly as SQL, and the service tests run them against a real Postgres.

**Cache Components is off.** Every screen is per-person and changes with the time of day (a dose becomes "due", then "missed"), so there is nothing to prerender beyond the welcome page. Pages render per request.

### How the demo stays fresh

- **"Try it as …" creates a new circle for that visitor:** Lakshmi, Priya and Arjun with a month of history, written relative to the moment they arrive. Every table is written in one statement, so it takes well under a second. The session cookie signs them in as the person they picked, and the demo bar switches between the three.
- **Believable at any hour.** Between 10 pm and 7 am in Kochi, the new circle's clock is moved forward to 1:10 pm, so there's a morning of doses to see. The clock then runs normally, and the demo bar says so. Real circles never have a shifted clock.
- **No sharing:** one visitor's taps never change another's circle (a test checks this).
- **Clean-up without a schedule:** demo circles are deleted 48 hours after creation. The delete runs with `after()` each time a new demo circle is made, so it never delays a response, and it is idempotent. With no visitors nothing grows, so no cron job is needed. If one is ever wanted, the same function can run from a Vercel schedule.
- **Abuse guard:** at most 300 demo circles an hour (`DEMO_HOURLY_LIMIT`); after that, visitors see "A lot of people are trying the demo right now".

### What Vercel Hobby can't do here

- **Ring a reminder when the app is closed.** See above. The honest alternative is in the app: keep it open, or use the phone's alarm as a backup.
- Nothing else in the app needs long-running work.

---

## 4. Out of scope

- **Web Push** (reminders when the app is closed). It needs per-dose scheduling at minute precision (Vercel Queues with delays, or a paid scheduler), VAPID keys and subscription storage.
- **Native apps** in the stores. The PWA covers Android well; iOS supports installed web apps and notifications only once added to the home screen.
- **Sign-up and invitations.** As before, accounts are created by seeding; there is one circle per account. The email sign-in exists for real accounts.
- **Offline mode.** Dose status must be live, so the service worker caches nothing.
- **An in-app dark mode switch.** Dark mode follows the device.
- **Prescription photos and push to the family on a missed critical dose** (both from the old "what I'd do next").

## 5. Decisions for the owner

Each was decided with the stated assumption; all are easy to change.

1. **Reminders only while the app is open.** *Assumption:* an honest limit is better than Web Push that rings 15 minutes late on a blood thinner.
2. **Per-visitor demo circles, kept 48 hours, at most 300 an hour.** *Assumption:* a hiring manager may come back the next day, and Neon's free 0.5 GB comfortably holds a few hundred circles (each is roughly 300 rows).
3. **The shared logins (`priya@carecircle.app` / `carecircle`) are not created in production.** `npm run db:seed` makes them locally. *Assumption:* the "Try it as" buttons replace them; a shared login on a public site would bring back the shared, stale demo.
4. **Night-time visitors land at 1:10 pm Kochi time.** *Assumption:* showing a believable afternoon matters more than matching the visitor's real clock, and the demo bar explains it.
5. **Dark mode follows the device; no switch.** *Assumption:* the parent shouldn't be asked to choose.
6. **Cache Components off** (see Hosting).
7. **Server region `sin1`**, next to the Neon database in Singapore and close to India.

## 6. Deploy steps

Run from the `carecircle` folder. The Neon resource `carecircle-db` is already attached and sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.

1. Local checks: `npm run lint`, `npm run typecheck`, `npm test` (needs the `carecircle-pg` container), `npm run build`, `npm run e2e`.
2. Session secret, once, for production, preview and development (never printed):
   `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | npx vercel env add SESSION_SECRET production` (repeat for `preview` and `development`).
3. `npx vercel env pull .env.local --yes`.
4. Migrate Neon once: `node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate` (it uses `DATABASE_URL_UNPOOLED`).
5. `npx vercel deploy --prod` (once).
6. `npx vercel domains add carecircle-care.vercel.app carecircle`.
7. Check that the project's domains have no `-git-main-` entry (Git must stay disconnected).
8. `E2E_BASE_URL=https://carecircle-care.vercel.app npx playwright test --project=phone --project=desktop`.
