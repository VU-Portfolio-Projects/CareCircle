# CareCircle

Medicines and doctor visits for an elderly parent, shared with the family. The parent sees one big button per dose time. The family sees what was taken, what wasn't, what's running out and who's going to the next appointment.

A React Native (Expo) app with a small Node API. It runs on iOS, Android and the web.

| Amma's view | The family's view | Medicines |
|---|---|---|
| ![Patient](docs/images/patient-today.png) | ![Family](docs/images/family-today.png) | ![Medicines](docs/images/medicines.png) |

## What it does

**For the person being cared for** (larger text by default, three tabs instead of five):
- Today's medicines grouped by time, so everything taken at 8 am is one card with one **I've taken all 3** button.
- Each medicine is drawn as it looks (shape and colour), because people recognise their tablets by sight.
- Missed doses say what to do in plain words, without giving medical advice: "Don't double up. Check the leaflet or ask the pharmacist." Caregivers can replace this with the leaflet's own instructions.
- **Skip** asks why ("Felt unwell", "Ran out"…), so the family and the doctor know.
- Marking a dose more than three hours early asks "Are you sure these are the right ones?"
- Local reminders on the phone at each dose time, rebuilt whenever the day changes, so a dose already marked taken never rings.

**For the family:**
- **Lakshmi's day**: doses so far on a timeline, plus alerts for a missed dose (urgent if the medicine is marked critical), a medicine about to run out, and a visit in the next three days with nobody going.
- A seven-day grid for each medicine, a two-week overview, and stock with days left.
- **Doctor visits** with **I'll go**, so nobody has to ask in the family group chat.
- **Updates**: who did what and when.

**Roles:** *Cared for* (marks their own doses), *Caregiver* (manages medicines and visits) and *Family* (sees everything, can mark doses and record refills, but can't change prescriptions). The server enforces these roles, not just the app.

## Run it

Needs Node 22.13 or later (for the built-in `node:sqlite`).

```bash
# API (port 4600), seeds a month of demo history on first start
cd server && npm install && npm run dev

# App
cd app && npm install
cp .env.example .env          # EXPO_PUBLIC_API_URL=http://localhost:4600
npx expo start                # press w for web, or scan the QR code with Expo Go
```

Demo logins (password `carecircle`): `lakshmi@` (the parent), `priya@` (caregiver), `arjun@` (family), all `@carecircle.app`.

The demo is built around the time of day. To see it at lunchtime whatever the hour, start the API with a pinned clock: `DEMO_NOW=2026-10-10T07:40:00Z npm run dev` (1:10 pm in India; the clock runs forward from there).

## Tests

```bash
cd server && npm test     # 22 tests
cd app && npm test        # formatting
```

The tests cover:
- Schedules (daily, some days, every few days, courses with an end date).
- Dose states, including across midnight.
- Refill forecasts that don't nag about a course ending before the stock runs out.
- Two people tapping **Taken** at the same moment (recorded once, stock taken once).
- The early-dose confirmation, skip reasons, and undo rules.
- Doses that were never prescribed, or are in the future.
- Role permissions.
- Schedule changes that start a new version today, so last week's history still shows what was prescribed then.

## Honest limits

- CareCircle tracks; it doesn't advise. It never tells anyone whether to take a missed dose.
- Reminders use Expo's local notifications. They're written and type-checked but haven't been run on a physical phone in this build. A browser can't ring, and the app says so.
- One circle per account in this version.

Read the [case study](docs/case-study.md) for the design decisions.
