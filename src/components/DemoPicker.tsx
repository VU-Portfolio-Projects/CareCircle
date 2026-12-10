"use client";

import { useActionState } from "react";
import { signIn, startDemo, type FormState } from "@/app/actions";
import { Field, Notice, btn, cx, inputClass } from "./ui";

const PEOPLE = [
  { role: "patient", who: "Lakshmi", relation: "Amma, 74, in Kochi", what: "Big type and one button per dose time. What the person being cared for sees." },
  { role: "caregiver", who: "Priya", relation: "Her daughter, in Bengaluru", what: "Manages the medicines and visits. Sees every dose, alert and refill." },
  { role: "family", who: "Arjun", relation: "Her son, in Dubai", what: "Keeps an eye on things, marks doses, offers to go to visits." },
] as const;

export function DemoPicker() {
  const [state, action, pending] = useActionState<FormState, FormData>(startDemo, null);
  return (
    <form action={action} className="grid gap-3" aria-describedby="demo-note">
      <h2 className="text-[1.1rem] font-extrabold">Try it as</h2>
      {PEOPLE.map((p) => (
        <button
          key={p.role}
          name="role"
          value={p.role}
          disabled={pending}
          className="group grid gap-0.5 rounded-2xl border-2 border-line bg-surface p-4 text-left shadow-card transition-colors hover:border-brand hover:bg-brand-soft disabled:opacity-60"
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[1.15rem] font-extrabold">{p.who}</span>
            <span className="text-[0.85rem] text-ink-soft">{p.relation}</span>
          </span>
          <span className="text-[0.92rem] text-ink-soft">{p.what}</span>
          <span className="mt-1 font-bold text-brand group-hover:underline" aria-hidden>
            {pending ? "Setting up…" : `See ${p.who}'s view →`}
          </span>
        </button>
      ))}
      {state?.error && <Notice tone="error" title={state.error} live />}
      <p id="demo-note" className="text-[0.88rem] text-ink-soft">
        Each visit gets its own private copy of Lakshmi&apos;s circle with a month of history, so try anything. It&apos;s deleted after two days.
      </p>
    </form>
  );
}

export function EmailSignIn() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, null);
  return (
    <details className="group rounded-2xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-bold text-brand">
        <span className="group-open:hidden">Have an account? Sign in with email</span>
        <span className="hidden group-open:inline">Sign in with email</span>
      </summary>
      <form action={action} className="mt-4 grid gap-4">
        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
        </Field>
        <Field label="Password" htmlFor="password">
          <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </Field>
        {state?.error && <Notice tone="error" title={state.error} live />}
        <button className={cx(btn("primary"))} disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </details>
  );
}
