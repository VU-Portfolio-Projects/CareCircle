# CareCircle: did Amma take her medicines?

**Role:** product designer and engineer. **Platform:** iOS, Android and web (Expo). **Stack:** React Native, Expo Router, Node, SQLite.

## The problem

Lakshmi is 74 and lives alone in Kochi. She takes six medicines at five different times of day, including a blood thinner she must not miss. Her daughter Priya, in Bengaluru, manages the prescriptions. Her son Arjun is in Dubai. Every day goes the same way: Priya calls at 9 to ask about the morning tablets, Arjun messages at 9:30 to ask Priya, and nobody notices the statin is running low until it has run out.

Two very different people need the same information:

- **The parent** needs to know what to take *now*, with eyes that aren't what they were, and without a dashboard.
- **The family** needs to know *whether it happened* without calling to check, and wants to hear about problems before they become emergencies.

## Decisions

### Two apps in one, decided by role

The person being cared for gets three tabs: Today, Visits and You. Larger text is on by default. Today shows only what matters now: anything missed, then the next time slot in full, with later slots as a short list. The family gets five tabs and a very different Today: a timeline, alerts, every dose with who marked it, and a two-week overview.

![Amma's view, and after marking](images/patient-after.png)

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

Every dose status has a symbol, a word and a colour: ✓ Taken, ! Not taken, – Skipped, ● Due now. In the weekly grid, taken doses are filled circles and missed doses are red squares with a "!", so the grid works in greyscale and for colour-blind readers.

## Visual direction

The typeface does most of the work. **Atkinson Hyperlegible** was designed by the Braille Institute for readers with low vision: characters that are easy to confuse (I, l and 1; O and 0) are drawn deliberately differently. Body text starts at 17 px, and **Larger text** multiplies everything by 1.3, on top of the phone's own setting. Touch targets are at least 44 px, and the main buttons are 64. The palette is a calm aubergine for the brand, with green, red and amber reserved for dose status, so colour always means something.

## Engineering notes

- Every rule (schedules, dose states, refill forecasts, permissions) lives in pure functions on the server and is tested on its own. The app is a view over it.
- Times are in the cared-for person's timezone, so Priya in Bengaluru and Arjun in Dubai both see "8:00 am" as Amma's 8 am.
- Accessibility uses React Native's cross-platform `role` and `aria-*` props, so screen readers get the same labels on the web as on phones. (The first build used the older `accessibility*` props, which React Native Web silently drops. Checking the rendered page caught it.)

## What I'd do next

- Push notifications to the family when a critical dose goes unmarked, rather than waiting for them to open the app.
- Photograph a prescription and pre-fill the medicines, with a caregiver confirming each one.
- Test with three real families, including at least one parent who has never used a smartphone app on their own.
