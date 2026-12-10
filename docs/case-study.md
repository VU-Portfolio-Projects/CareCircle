# CareCircle: did Amma take her medicines?

**Role:** product designer and engineer. **Platform:** installable web app for phones and desktops. **Stack:** Next.js 16, Postgres (Neon), Vercel.

## The problem

Lakshmi is 74 and lives alone in Kochi. She takes six medicines at five different times of day, including a blood thinner she must not miss. Her daughter Priya, in Bengaluru, manages the prescriptions. Her son Arjun is in Dubai. Every day goes the same way: Priya calls at 9 to ask about the morning tablets, Arjun messages at 9:30 to ask Priya, and nobody notices the statin is running low until it has run out.

Two very different people need the same information:

- **The parent** needs to know what to take *now*, with eyes that aren't what they were, and without a dashboard.
- **The family** needs to know *whether it happened* without calling to check, and wants to hear about problems before they become emergencies.

## Decisions

### Two apps in one, decided by role

The person being cared for gets three tabs: Today, Visits and You. Larger text is on by default. Today shows only what matters now: anything missed, then the next time slot in full, with later slots as a short list. The family gets five tabs and a very different Today: the day's dose times in order, alerts, every dose with who marked it, and a two-week overview.

![Amma's view on a phone](images/parent-today-phone-light.png)

### Group by time, not by medicine

Medicine apps usually list medicines. Lakshmi doesn't think "Metformin", she thinks "the 8 o'clock tablets". Doses are grouped into time slots with one large **I've taken all 3** button. Each medicine can still be marked or skipped on its own, because real life is "I took the others but not the big one".

### Show the pill

Each medicine is drawn as it looks: round and yellow, a red-and-yellow capsule, a long pink tablet. Older people often recognise their tablets by sight long before they read a strip, and a picture beside the name is a check against taking the wrong one. When a caregiver adds a medicine, they pick its shape and colour.

### Safety without advice

The app never tells anyone whether to take a missed dose. That depends on the drug and is a medical decision. Instead:

- Every medicine has a **"If a dose is missed"** note, which defaults to "Don't double up. Check the leaflet or ask the pharmacist" until a caregiver copies in the leaflet's instructions. For the blood thinner, Priya wrote "Call Priya before taking a late dose."
- **Critical** medicines turn a missed dose into an urgent alert for the whole family.
- Marking a dose **more than three hours early** asks "Are you sure these are the right ones?" That's the classic double-dose mistake.
- **Skipping** requires a reason, so "skipped" never looks like "forgot".
- Two people tapping **Taken** at once can't record it twice or take two tablets off the stock count. The dose itself is the database key.

### History that doesn't lie

When the doctor changes a schedule, CareCircle doesn't rewrite the past. The old version ends yesterday, a new version starts today, and anything already marked today moves across if its time still exists. Last week's grid still shows what was prescribed last week. A test checks this.

### Coordination, not just tracking

The biggest source of family friction wasn't pills, it was "who's taking Amma to the cardiologist on Monday?" Visits show who's going. If nobody is going and the visit is within three days, every family member sees **I'll go with her** on their Today screen, and once someone volunteers, everyone sees it. Lakshmi sees "The family is arranging who goes with you", never a gap.

### Status is never only a colour

Every dose status has a symbol, a word and a colour: ✓ Taken, ! Not taken, – Skipped, ● Due now. In the weekly grid, taken doses are filled circles and missed doses are red squares with a "!", so the grid works in greyscale and for colour-blind readers. The grid is a real table, so a screen reader can read it by day and time.

### The family's day as a list, not a line

The first version drew the day as dots on a 6 am to 11 pm line. On a phone the 7 am and 8 am dots landed on top of each other. Now the day is a row of time slots in order, with "Now" placed between the past and the future. Nothing overlaps, and a screen reader reads it in order.

![The family's view on a desktop](images/family-today-desktop-light.png)

### A demo that is never stale

A demo of a time-of-day app has a special problem: seed it once, and by the next morning every dose shows as missed. Share it, and one visitor's taps change everyone else's. So **Try it as** creates a fresh circle for each visitor, with a month of history written relative to the moment they arrive. If they arrive at night in Kochi, the circle's clock starts at lunchtime and the app says so. Demo circles are deleted after two days.

## Visual direction

The typeface does most of the work. **Atkinson Hyperlegible Next** was designed by the Braille Institute for readers with low vision: characters that are easy to confuse (I, l and 1; O and 0) are drawn deliberately differently. Body text is 18 px, and **Larger text** raises the root size to 22 px. Every size is in rem, so spacing and buttons grow with the text, on top of the phone's own setting. The setting is applied on the server, so the page never flashes small first.

The ground is warm paper rather than clinical grey, with one plum brand colour for actions. Green, red, amber and blue are reserved for dose status, so colour always means something, and dark mode follows the device. Touch targets are at least 44 px; the parent's main button and the tab bar are 64.

## Why it became a web app

The first version was an Expo app for iOS, Android and web. It became one Next.js app so that the rules, the data and the screens ship together in one deploy. It installs to the home screen like an app. The cost is reminders: a native app can ring when it's closed, and a web app can't without Web Push sent at the exact minute. CareCircle now reminds while it's open and says so plainly, rather than promise a notification that might arrive 15 minutes late for a blood thinner.

## Engineering notes

- Every rule (schedules, dose states, refill forecasts, permissions) lives in pure functions and is tested on its own. The screens are Server Components over a small service layer, and every change is a Server Action that checks the person's role again on the server.
- "Two people tap Taken at once" is handled by the database: the dose id is the primary key and the insert is `ON CONFLICT DO NOTHING`, so exactly one tap records the dose and takes stock. A test fires nine taps at once against a real Postgres.
- Times are in the cared-for person's timezone, so Priya in Bengaluru and Arjun in Dubai both see "8:00 am" as Amma's 8 am.
- Browser tests run at 360 px and 1440 px against the production build, including one that fails if any page is wider than the screen and one that fails if the build ships unstyled.

## What I'd do next

- Web Push, so reminders ring with the app closed, and the family hears straight away when a critical dose goes unmarked.
- Photograph a prescription and pre-fill the medicines, with a caregiver confirming each one.
- Test with three real families, including at least one parent who has never used a smartphone app on their own.
