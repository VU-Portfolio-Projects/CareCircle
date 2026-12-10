"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { amount, firstName, timeLabel } from "@/lib/format";
import type { DoseView } from "@/lib/types";
import { useDoseActions } from "./DoseActions";
import { Pill } from "./Pill";
import { Notice, StatusTag, btn, cx } from "./ui";

const REASONS = ["Felt unwell", "Ran out", "Doctor said to stop"];

function Submit({ children, kind = "taken", size = "md", className }: { children: string; kind?: Parameters<typeof btn>[0]; size?: Parameters<typeof btn>[1]; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={cx(btn(kind, size), className)} disabled={pending} aria-busy={pending}>
      {pending ? "Saving…" : children}
    </button>
  );
}

const names = (list: DoseView[]) => (list.length === 1 ? list[0]!.medicine.name : `${list.length} medicines`);

/**
 * One time slot: everything due at 8 am together, because that's how pills
 * are actually taken. One big button marks the whole slot; each medicine can
 * also be marked on its own, or skipped with a reason.
 */
export function SlotCard({ minute, doses, nowMinute, isToday, big }: { minute: number; doses: DoseView[]; nowMinute: number; isToday: boolean; big?: boolean }) {
  const { take, skip, confirm, dismissConfirm } = useDoseActions();
  const [skipping, setSkipping] = useState<string | null>(null);
  const open = doses.filter((d) => d.status === "due" || d.status === "upcoming" || d.status === "missed");
  const marked = doses.filter((d) => d.log);
  const allDone = open.length === 0;
  const anyMissed = doses.some((d) => d.status === "missed");
  const isNow = isToday && doses.some((d) => d.status === "due");
  const confirming = confirm && confirm.doseIds.some((id) => doses.some((d) => d.id === id)) ? confirm : null;
  const hoursAway = Math.max(1, Math.round((minute - nowMinute) / 60));
  const headingId = `slot-${minute}`;
  // The missed-dose note is shown once per medicine that is actually missed, not repeated for the others.
  const missedNotes = [...new Set(open.filter((d) => d.status === "missed").map((d) => d.medicine.missedDoseNote))];

  return (
    <section
      aria-labelledby={headingId}
      className={cx(
        "overflow-hidden rounded-3xl border bg-surface shadow-card",
        isNow ? "border-[3px] border-due" : anyMissed ? "border-2 border-missed" : "border-line",
      )}
    >
      <header className={cx("flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 pt-4 pb-3", isNow ? "bg-due-soft" : allDone ? "bg-taken-soft" : anyMissed ? "bg-missed-soft" : "")}>
        <h2 id={headingId} className={cx("font-bold tabular", big ? "text-[1.9rem] leading-none font-extrabold" : "text-[1.35rem]")}>
          {timeLabel(minute)}
        </h2>
        {allDone ? (
          <StatusTag status={doses.every((d) => d.status === "skipped") ? "skipped" : doses.some((d) => d.status === "taken_late") ? "taken_late" : "taken"} />
        ) : isNow ? (
          <StatusTag status="due" />
        ) : anyMissed ? (
          <StatusTag status="missed" />
        ) : (
          <span className="text-[0.9rem] text-ink-soft">
            in {hoursAway} hour{hoursAway > 1 ? "s" : ""}
          </span>
        )}
      </header>

      <ul className="divide-y divide-line px-5">
        {doses.map((d) => (
          <li key={d.id} className="grid gap-2 py-3.5">
            <div className="flex items-center gap-4">
              <Pill look={d.medicine.pill} size={big ? 48 : 42} label={`${d.medicine.pill.shape} ${d.medicine.form}`} />
              <div className="min-w-0 flex-1">
                <p className={cx("font-bold", big ? "text-[1.2rem]" : "text-[1.05rem]")}>
                  {d.medicine.name} <span className={cx("font-normal text-ink-soft", big && "block text-base")}>{d.medicine.strength}</span>
                </p>
                <p className="text-[0.92rem] text-ink-soft">
                  {amount(d.medicine.unitsPerDose, d.medicine.form)}
                  {d.medicine.instructions ? `. ${d.medicine.instructions}` : ""}
                </p>
                {d.medicine.critical && <p className="text-[0.88rem] font-bold text-missed">Important: don&apos;t miss this one</p>}
              </div>
            </div>
            {d.log ? (
              <p className={cx("text-[0.92rem] font-bold", d.status === "skipped" ? "text-ink-soft" : d.status === "taken_late" ? "text-late" : "text-taken")}>
                <span aria-hidden>{d.status === "skipped" ? "– " : "✓ "}</span>
                {d.status === "skipped" ? `Skipped: ${d.log.reason}` : `${d.status === "taken_late" ? "Taken late" : "Taken"} at ${timeLabel(d.log.atMinute)}`}
                <span className="font-normal text-ink-soft"> ({firstName(d.log.by)})</span>
              </p>
            ) : isToday ? (
              <div className="flex flex-wrap gap-2">
                {open.length > 1 && (
                  <form action={take} className="min-w-32 flex-1">
                    <input type="hidden" name="dose" value={d.id} />
                    <input type="hidden" name="label" value={d.medicine.name} />
                    <Submit kind="secondary" className="w-full">
                      Took this one
                    </Submit>
                  </form>
                )}
                <button
                  type="button"
                  aria-expanded={skipping === d.id}
                  aria-controls={`skip-${d.id}`}
                  onClick={() => setSkipping(skipping === d.id ? null : d.id)}
                  className={cx(btn("quiet"), "min-w-28", open.length > 1 ? "flex-1" : "")}
                >
                  Skip…
                </button>
              </div>
            ) : null}
            {skipping === d.id && !d.log && (
              <form
                id={`skip-${d.id}`}
                action={(f) => {
                  skip(f);
                  setSkipping(null);
                }}
                className="grid gap-3 rounded-2xl bg-sunken p-4"
              >
                <input type="hidden" name="dose" value={d.id} />
                <input type="hidden" name="label" value={d.medicine.name} />
                <fieldset className="grid gap-2">
                  <legend className="mb-1 font-bold">Why not? The family and the doctor will see this.</legend>
                  {[...REASONS, "other"].map((r) => (
                    <label key={r} className="flex min-h-11 items-center gap-3 rounded-xl border-2 border-line bg-surface px-3 has-checked:border-brand has-checked:bg-brand-soft">
                      <input type="radio" name="reason" value={r} required className="size-5 accent-[var(--brand)]" />
                      {r === "other" ? "Something else" : r}
                    </label>
                  ))}
                  <input name="other" aria-label="Something else: say why" placeholder="Something else: say why" maxLength={120} className="min-h-11 rounded-xl border-2 border-line-strong bg-surface px-3" />
                </fieldset>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setSkipping(null)} className={cx(btn("secondary"), "flex-1")}>
                    Cancel
                  </button>
                  <Submit kind="primary" className="flex-1">
                    Save as skipped
                  </Submit>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>

      {(open.length > 0 && isToday) || missedNotes.length ? (
        <div className="grid gap-3 px-5 pt-1 pb-5">
          {missedNotes.map((n) => (
            <Notice key={n} tone="error" title="Not taken yet">
              {n}
            </Notice>
          ))}
          {confirming ? (
            <>
              <Notice tone="warning" title={`These aren't due until ${timeLabel(minute)}`} live>
                Are you sure these are the right ones? Taking a dose too early can mean a double dose later.
              </Notice>
              <div className="flex gap-2">
                <button type="button" onClick={dismissConfirm} className={cx(btn("secondary"), "flex-1")}>
                  No, wait
                </button>
                <form action={take} className="flex-1">
                  {confirming.doseIds.map((id) => (
                    <input key={id} type="hidden" name="dose" value={id} />
                  ))}
                  <input type="hidden" name="confirmEarly" value="1" />
                  <input type="hidden" name="label" value={names(open)} />
                  <Submit className="w-full">Yes, I took them</Submit>
                </form>
              </div>
            </>
          ) : open.length > 0 && isToday ? (
            <form action={take}>
              {open.map((d) => (
                <input key={d.id} type="hidden" name="dose" value={d.id} />
              ))}
              <input type="hidden" name="label" value={names(open)} />
              <Submit size={big ? "big" : "md"} className="w-full">
                {open.length === 1 ? (open[0]!.status === "missed" ? "I took it late" : "I've taken it") : `I've taken all ${open.length}`}
              </Submit>
            </form>
          ) : null}
          {marked.length > 0 && open.length > 0 && <span className="sr-only">{marked.length} already marked.</span>}
        </div>
      ) : null}
    </section>
  );
}
