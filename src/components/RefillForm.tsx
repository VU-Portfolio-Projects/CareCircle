"use client";

import { useActionState } from "react";
import { recordRefill, stopMedicine, type FormState } from "@/app/actions";
import { Field, Notice, btn, cx, inputClass } from "./ui";

export function RefillForm({ medicineId }: { medicineId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(recordRefill, null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="medicine" value={medicineId} />
      <Field label="Got a refill? How many?" htmlFor="units">
        <div className="flex gap-2">
          <input id="units" name="units" inputMode="numeric" pattern="[0-9]*" placeholder="30" required className={cx(inputClass, "max-w-40")} />
          <button className={btn("primary")} disabled={pending}>
            {pending ? "Saving…" : "Add to stock"}
          </button>
        </div>
      </Field>
      {state?.error && <Notice tone="error" title={state.error} live />}
      {state?.ok && <Notice tone="ok" title={state.ok} live />}
    </form>
  );
}

export function StopMedicine({ medicineId, name }: { medicineId: string; name: string }) {
  return (
    <details className="group rounded-2xl border-2 border-missed/40 bg-surface">
      <summary className={cx(btn("danger"), "w-full rounded-2xl border-0")}>Stop this medicine…</summary>
      <form action={stopMedicine} className="grid gap-3 p-4 pt-1">
        <input type="hidden" name="medicine" value={medicineId} />
        <p className="font-bold">Stop {name}?</p>
        <p className="text-[0.92rem] text-ink-soft">Only do this if the doctor stopped it. It disappears from today onwards; its history stays.</p>
        <button className={btn("danger")}>Yes, stop {name}</button>
      </form>
    </details>
  );
}
