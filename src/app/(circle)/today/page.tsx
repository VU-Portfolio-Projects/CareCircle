import type { Metadata } from "next";
import Link from "next/link";
import { DoseActions } from "@/components/DoseActions";
import { AlertCard, DayStrip, Fortnight, slotStatus, whoMarked } from "@/components/FamilyBits";
import { Pill } from "@/components/Pill";
import { SlotCard } from "@/components/SlotCard";
import { Card, Notice, PageHeader, StatusTag, cx } from "@/components/ui";
import { dateLabel, firstName, slots, timeLabel } from "@/lib/format";
import { requireCtx, service } from "@/lib/server/session";
import type { Ctx, TodayView } from "@/lib/server/service";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  const me = await requireCtx();
  const t = await service().today(me);
  return <DoseActions>{me.role === "patient" ? <PatientToday t={t} me={me} /> : <FamilyToday t={t} />}</DoseActions>;
}

const greeting = (minute: number) => (minute < 12 * 60 ? "Good morning" : minute < 17 * 60 ? "Good afternoon" : "Good evening");

// ---- The person being cared for ---------------------------------------------------

function PatientToday({ t, me }: { t: TodayView; me: Ctx }) {
  const groups = slots(t.doses);
  // Full cards for anything missed and the next thing to take; everything later is a short list.
  const firstOpen = groups.find((g) => g.items.some((d) => d.status === "due" || d.status === "upcoming"));
  const focus = groups.filter((g) => g === firstOpen || g.items.some((d) => d.status === "missed" || d.status === "due"));
  const later = groups.filter((g) => !focus.includes(g) && g.minute > (firstOpen?.minute ?? -1));
  const done = groups.filter((g) => !focus.includes(g) && !later.includes(g));
  const allDone = t.summary.total > 0 && t.summary.taken + t.summary.skipped === t.summary.total;
  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <PageHeader eyebrow={dateLabel(t.date)} title={`${greeting(t.nowMinute)}, ${firstName(me.name)}`} />
      {allDone && (
        <Notice tone="ok" title="All done for today">
          Every medicine is marked. Well done.
        </Notice>
      )}
      {focus.map((g) => (
        <SlotCard key={g.minute} minute={g.minute} doses={g.items} nowMinute={t.nowMinute} isToday={t.isToday} big />
      ))}
      {later.length > 0 && (
        <Card className="grid gap-3">
          <h2 className="text-[1.2rem] font-extrabold">Later today</h2>
          <ul className="grid gap-3">
            {later.map((g) => (
              <li key={g.minute} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="w-24 font-bold tabular">{timeLabel(g.minute)}</span>
                <span className="flex gap-0.5">
                  {g.items.map((d) => (
                    <Pill key={d.id} look={d.medicine.pill} size={34} />
                  ))}
                </span>
                <span className="text-ink-soft">{g.items.map((d) => d.medicine.name).join(", ")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {done.length > 0 && (
        <Card className="grid gap-3">
          <h2 className="text-[1.2rem] font-extrabold">Done earlier</h2>
          <ul className="grid gap-3">
            {done.map((g) => (
              <li key={g.minute} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="w-24 font-bold tabular">{timeLabel(g.minute)}</span>
                <span className="flex-1 text-ink-soft">{g.items.map((d) => d.medicine.name).join(", ")}</span>
                <StatusTag status={slotStatus(g.items)} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-[0.9rem] text-ink-soft">
        While CareCircle is open on this phone, it reminds you at each medicine time. Turn on notifications in <a href="/you" className="font-bold text-brand underline underline-offset-4">You</a>.
      </p>
    </div>
  );
}

// ---- Family and caregivers --------------------------------------------------------

async function FamilyToday({ t }: { t: TodayView }) {
  const me = await requireCtx();
  const [history, visits] = await Promise.all([service().adherence(me), service().appointments(me)]);
  const nextVisit = visits.find((a) => a.daysAway >= 0);
  const who = firstName(t.patientName);
  const groups = slots(t.doses);
  const needs = t.alerts.filter((a) => a.severity !== "info").length;
  return (
    <div className="grid min-w-0 gap-6 [&>*]:min-w-0">
      <PageHeader eyebrow={dateLabel(t.date)} title={`${who}'s day`}>
        <p className={cx("font-bold", t.summary.missed ? "text-missed" : "text-taken")}>
          {t.summary.taken} of {t.summary.total} taken so far
          {t.summary.missed ? `, ${t.summary.missed} not taken` : ""}
          {needs === 0 && !t.summary.missed ? ". On track." : ""}
        </p>
      </PageHeader>

      <Card className="min-w-0 p-4">
        <DayStrip t={t} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid min-w-0 gap-6">
          {t.alerts.length > 0 && (
            <section aria-labelledby="alerts-h" className="grid gap-3">
              <h2 id="alerts-h" className="text-[1.2rem] font-extrabold">
                Needs a look
              </h2>
              <ul className="grid gap-3">
                {t.alerts.map((a) => (
                  <AlertCard key={a.title} a={a} patientFirst={who} />
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="doses-h" className="grid gap-3">
            <h2 id="doses-h" className="text-[1.2rem] font-extrabold">
              Today&apos;s doses
            </h2>
            <p className="-mt-2 text-[0.9rem] text-ink-soft">Open a time to see the medicines and mark them.</p>
            <ul className="grid gap-2">
              {groups.map((g) => {
                const st = slotStatus(g.items);
                const marks = whoMarked(g.items);
                return (
                  <li key={g.minute}>
                    <details className="group rounded-2xl border border-line bg-surface shadow-card open:border-brand">
                      <summary className="flex min-h-16 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-4 py-3 hover:bg-sunken">
                        <span className="w-20 shrink-0 font-bold tabular">{timeLabel(g.minute)}</span>
                        <span className="order-last min-w-0 basis-full sm:order-none sm:basis-0 sm:flex-1">
                          <span className="block">{g.items.map((d) => d.medicine.name).join(", ")}</span>
                          {marks && <span className="block text-[0.85rem] text-ink-soft">{marks}</span>}
                        </span>
                        <StatusTag status={st} />
                        <span aria-hidden className="ml-auto text-ink-faint transition-transform group-open:rotate-180 sm:ml-0">
                          ▾
                        </span>
                      </summary>
                      <div className="p-2 pt-0">
                        <SlotCard minute={g.minute} doses={g.items} nowMinute={t.nowMinute} isToday={t.isToday} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="grid gap-6">
          {nextVisit && (
            <Card className="grid gap-1.5">
              <h2 className="text-[1.2rem] font-extrabold">Next visit</h2>
              <p className="text-[0.9rem] font-bold text-brand">{nextVisit.whenLabel}</p>
              <p className="font-bold">{nextVisit.title}</p>
              <p className="text-[0.9rem] text-ink-soft">{nextVisit.withWhom}</p>
              <p className={cx("font-bold", nextVisit.companion ? "text-taken" : "text-late")}>
                <span aria-hidden>{nextVisit.companion ? "✓ " : "! "}</span>
                {nextVisit.companion ? `${firstName(nextVisit.companion.name)} is going` : "Nobody is going yet"}
              </p>
              <Link href="/visits" className="font-bold text-brand underline underline-offset-4">
                All visits
              </Link>
            </Card>
          )}
          <Card className="grid gap-3">
            <h2 className="text-[1.2rem] font-extrabold">Last two weeks</h2>
            <Fortnight days={history} />
          </Card>
        </aside>
      </div>
    </div>
  );
}
