# CareCircle

Medicines and doctor visits for an elderly parent, shared with the family. The parent sees one big button per dose time. The family sees what was taken, what wasn't, what's running out and who's going to the next appointment.

**Live demo:** [carecircle-care.vercel.app](https://carecircle-care.vercel.app) (deploying soon). Pick Lakshmi, Priya or Arjun: each visit gets its own private copy of the family's circle with a month of history.

A Next.js web app that installs to a phone's home screen, on Vercel with a Neon Postgres database.

| Amma's view (phone) | The family's view (desktop) |
|---|---|
| ![Lakshmi's Today on a phone](docs/images/parent-today-phone-light.png) | ![Priya's Today on a desktop](docs/images/family-today-desktop-light.png) |

| Medicines, dark mode | Visits | Updates |
|---|---|---|
| ![Medicines](docs/images/medicines-phone-dark.png) | ![Visits](docs/images/visits-phone-light.png) | ![Updates](docs/images/updates-phone-light.png) |

## What it does

**For the person being cared for** (larger text by default, three tabs instead of five):
- Today's medicines grouped by time, so everything taken at 8 am is one card with one **I've taken all 3** button.
- Each medicine drawn as it looks (shape and colour), because people recognise their tablets by sight.
- A missed dose says what to do in plain words, without giving medical advice: "Don't double up. Check the leaflet or ask the pharmacist." Caregivers can replace this with the leaflet's own instructions.
- **Skip** asks why ("Felt unwell", "Ran out"…), so the family and the doctor know.
- Marking a dose more than three hours early asks "Are you sure these are the right ones?"
- Reminders at each dose time while the app is open: an on-screen banner, and a phone notification if allowed.

**For the family:**
- **Lakshmi's day:** the day's dose times in order with "now" between past and future, plus alerts for a missed dose (urgent if the medicine is marked critical), a medicine about to run out, and a visit in the next three days with nobody going.
- A seven-day grid for each medicine, a two-week overview, and stock with days left.
- **Doctor visits** with **I'll go**, so nobody has to ask in the family group chat.
- **Updates:** who did what and when.

**Roles:** *Cared for* (marks their own doses), *Caregiver* (manages medicines and visits) and *Family* (sees everything, can mark doses and record refills, but can't change prescriptions). The server enforces these roles, not just the screen.

**Design:** Atkinson Hyperlegible Next (made for low vision) at 18 px, or 22 px with **Larger text**; a warm, calm palette where green, red, amber and blue only ever mean dose status, always with a symbol and a word as well; light and dark modes; a bottom tab bar on phones and a left rail on desktops. The [design proposal](docs/design-proposal.md) has the reasoning.

## How it's built

- **Next.js 16** (App Router). Server Components read the data; every change is a Server Action. Pages render per request, because dose status changes with the clock.
- **Postgres** on Neon (Singapore) through `pg`, with the schema and migrations in Drizzle. The function runs in Vercel's `sin1` region next to the database.
- **Domain rules** (schedules, dose states, refill forecasts, roles) are pure functions in `src/lib/domain`, tested on their own. The service layer in `src/lib/server` applies them to the database.
- **Sessions:** a signed, http-only cookie.
- **Installable web app:** web manifest, icons, and a small service worker that shows reminder notifications. It caches nothing, because dose status must be live.
- **Demo circles:** "Try it as" creates a fresh circle for each visitor, written relative to the moment they arrive. At night in Kochi its clock starts at lunchtime, so there's always a day in progress. Demo circles are deleted after two days.

## Run it locally

Needs Node 22+ and Docker.

```bash
docker run -d --name carecircle-pg -e POSTGRES_PASSWORD=local -e POSTGRES_DB=carecircle \
  -p 127.0.0.1:5444:5432 --restart unless-stopped postgres:17-alpine
npm install
cp .env.example .env.development.local     # DATABASE_URL points at the container
npm run db:seed                            # migrates, and adds shared logins for local use
npm run dev                                # http://localhost:3600
```

Use **Try it as** on the welcome page, or sign in as `priya@carecircle.app` (also `lakshmi@`, `arjun@`) with password `carecircle`.

## Tests

```bash
npm run lint && npm run typecheck
npm test          # 33 unit and service tests, against the local Postgres
npm run build
npm run e2e       # 30 browser tests at 360 px and 1440 px, against the production build
```

They cover:
- Schedules (daily, some days, every few days, courses with an end date), dose states across midnight, and refill forecasts that don't nag about a course ending before the stock runs out.
- Two people (or nine) tapping **Taken** at the same moment: recorded once, stock taken once.
- The early-dose confirmation, skip reasons, undo rules, and doses that were never prescribed or are in the future.
- Role permissions, and that one circle can't touch another's data.
- Schedule changes that start a new version today, so last week's history still shows what was prescribed then.
- Demo circles: private per visitor, the night-time clock shift, the hourly limit, and the two-day clean-up.
- In the browser: the parent's and family's main flows, undo, larger text, an on-screen reminder (with a fake clock), keyboard skip link, that no page is wider than a 360 px screen, that the manifest and icons are served, and that the production build is styled.

## Honest limits

- **CareCircle tracks; it doesn't advise.** It never tells anyone whether to take a missed dose.
- **Reminders only ring while CareCircle is open** (in a tab or installed to the home screen). Ringing when it's fully closed needs Web Push sent at the exact minute, which this free hosting can't schedule. The app says so and suggests the phone's alarm as a backup.
- On an iPhone, notifications work only after the app is added to the home screen.
- No sign-up or invitations yet: accounts are seeded, and there is one circle per account.

Read the [case study](docs/case-study.md) for the design decisions.
