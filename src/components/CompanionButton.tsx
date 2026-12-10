"use client";

import { useActionState } from "react";
import { setCompanion, type FormState } from "@/app/actions";
import { btn, cx } from "./ui";

/** "I'll go with her" (or "I can't go any more"). */
export function CompanionButton({ appointmentId, label, going = true, kind = "secondary" }: { appointmentId: string; label: string; going?: boolean; kind?: Parameters<typeof btn>[0] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setCompanion, null);
  if (state?.ok) return <p role="status" className="font-bold text-taken">{state.ok}</p>;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="appointment" value={appointmentId} />
      <input type="hidden" name="going" value={going ? "1" : "0"} />
      <button className={cx(btn(kind), "w-full sm:w-auto")} disabled={pending}>
        {pending ? "Saving…" : label}
      </button>
      {state?.error && <p role="alert" className="font-bold text-missed">{state.error}</p>}
    </form>
  );
}
