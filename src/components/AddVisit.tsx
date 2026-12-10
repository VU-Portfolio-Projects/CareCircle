"use client";

import { useActionState, useRef } from "react";
import { addVisit, type FormState } from "@/app/actions";
import { Field, Notice, btn, cx, inputClass } from "./ui";

export function AddVisit({ today }: { today: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, f) => {
    const r = await addVisit(prev, f);
    if (r?.ok) formRef.current?.reset();
    return r;
  }, null);
  return (
    <details className="group rounded-3xl border border-line bg-surface shadow-card" open={!!state?.error}>
      <summary className={cx(btn("secondary"), "w-full rounded-3xl border-0")}>Add a visit</summary>
      <form ref={formRef} action={action} className="grid gap-4 p-5 pt-2 sm:grid-cols-2">
        <Field label="What for" htmlFor="v-title">
          <input id="v-title" name="title" required placeholder="Cardiology follow-up" className={inputClass} maxLength={60} />
        </Field>
        <Field label="Doctor" htmlFor="v-with">
          <input id="v-with" name="withWhom" placeholder="Dr. Thomas Mathew" className={inputClass} maxLength={60} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Where" htmlFor="v-place">
            <input id="v-place" name="place" placeholder="Lisie Hospital, Kaloor" className={inputClass} maxLength={100} />
          </Field>
        </div>
        <Field label="Date" htmlFor="v-date">
          <input id="v-date" name="date" type="date" required min={today} className={inputClass} />
        </Field>
        <Field label="Time" htmlFor="v-time">
          <input id="v-time" name="time" type="time" required defaultValue="10:00" className={inputClass} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Notes" htmlFor="v-notes" hint="Anything the person going needs to know.">
            <textarea id="v-notes" name="notes" rows={2} placeholder="Bring the BP diary" className={cx(inputClass, "py-3")} maxLength={300} />
          </Field>
        </div>
        <div className="grid gap-3 sm:col-span-2">
          {state?.error && <Notice tone="error" title={state.error} live />}
          {state?.ok && <Notice tone="ok" title={state.ok} live />}
          <button className={btn("primary")} disabled={pending}>
            {pending ? "Adding…" : "Add visit"}
          </button>
        </div>
      </form>
    </details>
  );
}
