import Link from "next/link";
import { Fragment } from "react";
import { dateLabel, dayLetter, firstName, slots, timeLabel } from "@/lib/format";
import { STATUS } from "@/lib/status";
import type { AdherenceDay, Alert, DoseStatus, DoseView, TodayView } from "@/lib/types";
import { CompanionButton } from "./CompanionButton";
import { Card, cx } from "./ui";

/** What a whole time slot amounts to, for the family's overview. */
export function slotStatus(items: DoseView[]): DoseStatus {
  if (items.some((d) => d.status === "missed")) return "missed";
  if (items.some((d) => d.status === "due")) return "due";
  if (items.every((d) => d.log)) return items.every((d) => d.status === "skipped") ? "skipped" : items.some((d) => d.status === "taken_late") ? "taken_late" : "taken";
  return "upcoming";
}

/**
 * The day as a row of time slots, with "now" between the past and the
 * future. A list rather than dots on a line, so slots an hour apart never
 * overlap and a screen reader reads it in order.
 */
export function DayStrip({ t }: { t: TodayView }) {
  const groups = slots(t.doses);
  const nowIndex = t.isToday ? groups.findIndex((g) => g.minute > t.nowMinute) : -1;
  return (
    <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2" aria-label="Today's dose times">
      {groups.map((g, i) => {
        const st = slotStatus(g.items);
        const s = STATUS[st];
        return (
          <Fragment key={g.minute}>
            {i === nowIndex && <NowMark minute={t.nowMinute} />}
            <li className={cx("grid min-w-[5.5rem] shrink-0 gap-0.5 rounded-2xl border-2 px-3 py-2", st === "upcoming" ? "border-dashed border-line-strong bg-surface" : `${s.bg} border-transparent`)}>
              <span className="text-[0.95rem] font-bold tabular">{timeLabel(g.minute)}</span>
              <span className={cx("text-[0.82rem] font-bold", s.fg)}>
                <span aria-hidden>{s.symbol} </span>
                {s.label}
              </span>
              <span className="text-[0.78rem] text-ink-soft">
                {g.items.length} medicine{g.items.length > 1 ? "s" : ""}
              </span>
            </li>
          </Fragment>
        );
      })}
      {t.isToday && nowIndex === -1 && groups.length > 0 && <NowMark minute={t.nowMinute} />}
    </ol>
  );
}

function NowMark({ minute }: { minute: number }) {
  return (
    <li className="flex shrink-0 flex-col items-center justify-center px-1" aria-label={`Now, ${timeLabel(minute)}`}>
      <span className="text-[0.75rem] font-bold text-ink" aria-hidden>
        Now
      </span>
      <span className="my-1 w-[3px] flex-1 rounded-full bg-ink" aria-hidden />
      <span className="text-[0.75rem] tabular text-ink-soft" aria-hidden>
        {timeLabel(minute)}
      </span>
    </li>
  );
}

export function AlertCard({ a, patientFirst }: { a: Alert; patientFirst: string }) {
  return (
    <Card as="li" tone={a.severity} className="grid gap-2 p-4">
      <p className="font-bold">
        <span className="sr-only">{a.severity === "urgent" ? "Urgent: " : a.severity === "warning" ? "Needs attention: " : ""}</span>
        {a.title}
      </p>
      <p className="text-[0.92rem] text-ink-soft">{a.body}</p>
      {a.kind === "companion" && a.appointmentId ? (
        <CompanionButton appointmentId={a.appointmentId} label={`I'll go with ${patientFirst}`} />
      ) : a.kind === "refill" && a.medicineId ? (
        <Link href={`/medicines/${a.medicineId}#stock`} className="font-bold text-brand underline underline-offset-4">
          Record a refill
        </Link>
      ) : null}
    </Card>
  );
}

/** Fourteen days as columns: full when every dose was taken, red when any was missed. */
export function Fortnight({ days }: { days: AdherenceDay[] }) {
  const full = days.filter((d) => d.total > 0 && d.taken === d.total).length;
  return (
    <div className="grid gap-3">
      <figure className="grid gap-2">
        <div className="flex h-24 items-end gap-1" role="img" aria-label={`Every dose taken on ${full} of the last ${days.length} days.`}>
          {days.map((d) => {
            const share = d.total ? d.taken / d.total : 0;
            const tone = d.total === 0 ? "bg-sunken" : d.missed ? "bg-missed" : d.taken === d.total ? "bg-taken" : "bg-late";
            return (
              <div key={d.date} className="flex h-full flex-1 flex-col items-center gap-1" title={`${dateLabel(d.date)}: ${d.taken} of ${d.total} taken`}>
                <div className="flex w-full flex-1 items-end overflow-hidden rounded-md bg-sunken">
                  <div className={cx("w-full rounded-md", tone)} style={{ height: `${Math.max(8, share * 100)}%` }} />
                </div>
                <span className="text-[0.7rem] text-ink-faint" aria-hidden>
                  {dayLetter(d.date)}
                </span>
              </div>
            );
          })}
        </div>
        <figcaption className="text-[0.9rem] text-ink-soft">
          Every dose taken on <strong className="text-ink">{full}</strong> of the last {days.length} days. Red days had a dose that wasn&apos;t taken at all; amber, one that was skipped or late.
        </figcaption>
      </figure>
    </div>
  );
}

export const whoMarked = (items: DoseView[]) =>
  [...new Set(items.filter((d) => d.log).map((d) => `${d.log!.status === "skipped" ? "skipped" : "marked"} by ${firstName(d.log!.by)} at ${timeLabel(d.log!.atMinute)}`))].join("; ");
