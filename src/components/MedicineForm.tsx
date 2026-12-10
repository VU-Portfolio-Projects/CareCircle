"use client";

import { useActionState, useState, type ReactNode } from "react";
import { saveMedicine, type FormState } from "@/app/actions";
import { scheduleWords, timeFromHHMM } from "@/lib/format";
import type { MedicineView, PillShape, Schedule } from "@/lib/types";
import { Pill } from "./Pill";
import { Field, Notice, btn, cx, inputClass } from "./ui";

const FORMS = ["tablet", "capsule", "sachet", "ml", "puff", "drop", "injection"];
const SHAPES: Array<[PillShape, string]> = [
  ["round", "Round"],
  ["oval", "Oval"],
  ["oblong", "Long"],
  ["capsule", "Capsule"],
  ["liquid", "Liquid"],
];
const COLORS: Array<[string, string]> = [
  ["#FFFFFF", "White"],
  ["#F2C94C", "Yellow"],
  ["#E8862E", "Orange"],
  ["#F3D3DE", "Pink"],
  ["#C2332B", "Red"],
  ["#7FB2E5", "Blue"],
  ["#7BC59A", "Green"],
  ["#B9A5D8", "Lilac"],
  ["#8A6A4F", "Brown"],
];
const QUICK_TIMES = ["07:00", "08:00", "13:00", "14:00", "20:00", "21:00"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULT_NOTE_START = "Don't double up.";

function Group({ legend, children, hint }: { legend: string; children: ReactNode; hint?: string }) {
  return (
    <fieldset className="grid gap-2.5">
      <legend className="mb-1 font-bold">{legend}</legend>
      {hint ? <p className="-mt-1 text-[0.9rem] text-ink-soft">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

/** A pill-shaped choice that is a real radio or checkbox underneath. */
function Choice({ type = "radio", name, checked, onChange, children }: { type?: "radio" | "checkbox"; name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className={cx("inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-4 font-bold has-focus-visible:outline-3 has-focus-visible:outline-focus", checked ? "border-brand bg-brand-soft text-brand-deep" : "border-line bg-surface")}>
      <input type={type} name={name} checked={checked} onChange={onChange} className="sr-only" />
      {checked && type === "checkbox" ? <span aria-hidden>✓</span> : null}
      {children}
    </label>
  );
}

export function MedicineForm({ original, today }: { original?: MedicineView; today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveMedicine, null);
  const [name, setName] = useState(original?.name ?? "");
  const [strength, setStrength] = useState(original?.strength ?? "");
  const [form, setForm] = useState(original?.form ?? "tablet");
  const [purpose, setPurpose] = useState(original?.purpose ?? "");
  const [instructions, setInstructions] = useState(original?.instructions ?? "");
  const [missedNote, setMissedNote] = useState(original && !original.missedDoseNote.startsWith(DEFAULT_NOTE_START) ? original.missedDoseNote : "");
  const [kind, setKind] = useState<Schedule["kind"]>(original?.schedule.kind ?? "daily");
  const [times, setTimes] = useState<string[]>(original?.schedule.times ?? ["08:00"]);
  const [days, setDays] = useState<number[]>(original?.schedule.kind === "weekdays" ? original.schedule.days : [1, 3, 5]);
  const [everyDays, setEveryDays] = useState(original?.schedule.kind === "every" ? original.schedule.everyDays : 2);
  const [units, setUnits] = useState(original?.unitsPerDose ?? 1);
  const [stock, setStock] = useState(original ? String(original.stock) : "");
  const [endDate, setEndDate] = useState(original?.endDate ?? "");
  const [critical, setCritical] = useState(original?.critical ?? false);
  const [shape, setShape] = useState<PillShape>((original?.pill.shape as PillShape) ?? "round");
  const [colors, setColors] = useState<string[]>(original?.pill.colors ?? ["#FFFFFF"]);
  const [customTime, setCustomTime] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const schedule: Schedule = kind === "daily" ? { kind, times } : kind === "weekdays" ? { kind, days, times } : { kind, everyDays, times };
  const toggleTime = (t: string) => setTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].sort()));
  const changingSchedule = original && (JSON.stringify(original.schedule) !== JSON.stringify(schedule) || original.unitsPerDose !== units);
  const error = localError ?? state?.error ?? null;

  const payload = JSON.stringify({
    name,
    strength,
    form,
    purpose,
    instructions,
    // Empty means "use the safe default"; the default is never saved as if someone wrote it.
    missedDoseNote: missedNote,
    schedule,
    unitsPerDose: units,
    startDate: original?.startDate ?? today,
    endDate: endDate || null,
    stock: stock === "" ? -1 : Number(stock),
    critical,
    pill: { shape, colors },
  });

  const check = (e: React.FormEvent) => {
    const msg = !name.trim()
      ? "Enter the medicine's name, as it's written on the strip."
      : times.length === 0
        ? "Choose at least one time."
        : stock === "" || !(Number(stock) >= 0)
          ? "Enter how many are in the house now. Use 0 if none."
          : null;
    setLocalError(msg);
    if (msg) e.preventDefault();
  };

  return (
    <form action={action} onSubmit={check} className="grid gap-7" noValidate>
      <input type="hidden" name="medicine" value={payload} />
      {original && <input type="hidden" name="edit" value={original.id} />}

      <div className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-4 shadow-card" aria-live="polite">
        <Pill look={{ shape, colors }} size={64} />
        <div>
          <p className="text-[1.2rem] font-extrabold">{name || "New medicine"}</p>
          <p className="text-[0.92rem] text-ink-soft">{times.length ? scheduleWords(schedule) : "No times chosen yet"}</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name, as written on the strip" htmlFor="name">
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Metformin" className={inputClass} maxLength={60} />
        </Field>
        <Field label="Strength" htmlFor="strength">
          <input id="strength" value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="500 mg" className={inputClass} maxLength={30} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="What it's for" htmlFor="purpose" hint="In plain words, so everyone knows why it matters.">
            <input id="purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Blood sugar" className={inputClass} maxLength={80} />
          </Field>
        </div>
      </div>

      <Group legend="What it looks like" hint="People recognise their tablets by sight. Pick the closest shape and colour.">
        <div className="flex flex-wrap gap-2">
          {SHAPES.map(([k, l]) => (
            <Choice key={k} name="shape" checked={shape === k} onChange={() => setShape(k)}>
              {l}
            </Choice>
          ))}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {COLORS.map(([c, label]) => {
            const on = colors[0] === c;
            return (
              <label key={c} className={cx("grid size-12 cursor-pointer place-items-center rounded-full border-[3px] has-focus-visible:outline-3 has-focus-visible:outline-focus", on ? "border-brand" : "border-line")} style={{ background: c }}>
                <input type="radio" name="colour" className="sr-only" checked={on} onChange={() => setColors(shape === "capsule" ? [c, colors[1] ?? c] : [c])} aria-label={label} />
                {on ? <span className="rounded-full bg-surface px-1.5 text-[0.75rem] font-bold text-ink" aria-hidden>✓</span> : null}
              </label>
            );
          })}
        </div>
      </Group>

      <Group legend="How much each time">
        <div className="flex items-center gap-3">
          <button type="button" className={btn("secondary")} aria-label="Less" onClick={() => setUnits((u) => Math.max(0.5, u - 0.5))}>
            −
          </button>
          <output className="min-w-36 text-center text-[1.2rem] font-extrabold" aria-live="polite">
            {units === 0.5 ? "½" : units} {form}
            {units > 1 ? "s" : ""}
          </output>
          <button type="button" className={btn("secondary")} aria-label="More" onClick={() => setUnits((u) => Math.min(10, u + 0.5))}>
            +
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {FORMS.map((f) => (
            <Choice key={f} name="form" checked={form === f} onChange={() => setForm(f)}>
              {f}
            </Choice>
          ))}
        </div>
      </Group>

      <Group legend="When">
        <div className="flex flex-wrap gap-2">
          <Choice name="kind" checked={kind === "daily"} onChange={() => setKind("daily")}>
            Every day
          </Choice>
          <Choice name="kind" checked={kind === "weekdays"} onChange={() => setKind("weekdays")}>
            Some days
          </Choice>
          <Choice name="kind" checked={kind === "every"} onChange={() => setKind("every")}>
            Every few days
          </Choice>
        </div>
        {kind === "weekdays" && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Days">
            {DAYS.map((d, i) => (
              <Choice key={d} type="checkbox" name="days" checked={days.includes(i)} onChange={() => setDays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort()))}>
                {d}
              </Choice>
            ))}
          </div>
        )}
        {kind === "every" && (
          <div className="flex items-center gap-3">
            <button type="button" className={btn("secondary")} aria-label="Fewer days" onClick={() => setEveryDays((n) => Math.max(2, n - 1))}>
              −
            </button>
            <output className="min-w-36 text-center font-bold">Every {everyDays} days</output>
            <button type="button" className={btn("secondary")} aria-label="More days" onClick={() => setEveryDays((n) => Math.min(31, n + 1))}>
              +
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Times">
          {[...new Set([...QUICK_TIMES, ...times])].sort().map((t) => (
            <Choice key={t} type="checkbox" name="times" checked={times.includes(t)} onChange={() => toggleTime(t)}>
              <span className="tabular">{timeFromHHMM(t)}</span>
            </Choice>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field label="Another time" htmlFor="custom-time">
              <input id="custom-time" type="time" value={customTime} onChange={(e) => setCustomTime(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <button
            type="button"
            className={btn("secondary")}
            onClick={() => {
              if (/^([01]\d|2[0-3]):[0-5]\d$/.test(customTime)) {
                if (!times.includes(customTime)) setTimes([...times, customTime].sort());
                setCustomTime("");
                setLocalError(null);
              } else setLocalError("Pick a time first, then press Add.");
            }}
          >
            Add time
          </button>
        </div>
      </Group>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Instructions" htmlFor="instructions">
            <input id="instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="After breakfast, with water" className={inputClass} maxLength={140} />
          </Field>
        </div>
        <Field label="Last day of the course" htmlFor="end-date" hint="Leave empty for medicines taken long term.">
          <input id="end-date" type="date" value={endDate} min={today} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="How many are in the house now" htmlFor="stock">
          <input id="stock" inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="30" className={inputClass} />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="If a dose is missed"
            htmlFor="missed-note"
            hint="CareCircle doesn't give medical advice. Copy what the leaflet or the doctor says. If you leave this empty, it says not to double up and to check with the pharmacist."
          >
            <textarea id="missed-note" value={missedNote} onChange={(e) => setMissedNote(e.target.value)} rows={3} maxLength={200} placeholder="Copy what the leaflet or doctor says" className={cx(inputClass, "py-3")} />
          </Field>
        </div>
      </div>

      <label className={cx("flex cursor-pointer items-start gap-4 rounded-2xl border-2 p-4 has-focus-visible:outline-3 has-focus-visible:outline-focus", critical ? "border-missed bg-missed-soft" : "border-line bg-surface")}>
        <input type="checkbox" checked={critical} onChange={() => setCritical(!critical)} className="mt-1 size-6 accent-[var(--missed)]" />
        <span>
          <span className="block font-bold">Critical medicine</span>
          <span className="block text-[0.92rem] text-ink-soft">Missed doses are flagged as urgent to the whole family.</span>
        </span>
      </label>

      {changingSchedule && (
        <Notice title="The new schedule starts today">Earlier days keep the old schedule, so the history stays accurate.</Notice>
      )}
      {error && <Notice tone="error" title={error} live />}
      <button className={btn("primary", "big")} disabled={pending}>
        {pending ? "Saving…" : original ? "Save changes" : "Add medicine"}
      </button>
    </form>
  );
}
