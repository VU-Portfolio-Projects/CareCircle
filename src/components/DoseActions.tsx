"use client";

import { createContext, useActionState, useContext, useEffect, useState, type ReactNode } from "react";
import { markSkipped, markTaken, undoDoses, type DoseState } from "@/app/actions";
import { cx } from "./ui";

interface Ctx {
  take: (f: FormData) => void;
  skip: (f: FormData) => void;
  confirm: Extract<DoseState, { status: "confirm" }> | null;
  dismissConfirm: () => void;
}
const DoseCtx = createContext<Ctx | null>(null);

export function useDoseActions() {
  const c = useContext(DoseCtx);
  if (!c) throw new Error("useDoseActions outside DoseActions");
  return c;
}

/**
 * Owns the dose actions for a page, so the result outlives the card that sent
 * it: after "I've taken all 3" the card moves to "Done earlier", and the
 * "Marked 3 medicines as taken. Undo" message stays on screen.
 */
export function DoseActions({ children }: { children: ReactNode }) {
  const [taken, take] = useActionState<DoseState, FormData>(markTaken, null);
  const [skipped, skip] = useActionState<DoseState, FormData>(markSkipped, null);
  const [undone, undo, undoPending] = useActionState<DoseState, FormData>(undoDoses, null);
  const [dismissedAt, setDismissedAt] = useState(0);

  // The newest result of any of the three actions.
  const latest = [taken, skipped, undone].filter((s): s is Exclude<DoseState, null> => !!s).sort((a, b) => ("at" in b ? b.at : 0) - ("at" in a ? a.at : 0))[0] ?? null;
  const latestAt = latest && "at" in latest ? latest.at : 0;
  const confirm = taken?.status === "confirm" && dismissedAt === 0 ? taken : null;
  const error = [taken, skipped, undone].find((s) => s?.status === "error") as Extract<DoseState, { status: "error" }> | undefined;

  // The message shows for ten seconds after each result, or until dismissed.
  const [hiddenFor, setHiddenFor] = useState(0);
  useEffect(() => {
    if (!latestAt) return;
    const t = setTimeout(() => setHiddenFor(latestAt), 10_000);
    return () => clearTimeout(t);
  }, [latestAt]);

  const show = latest && latestAt !== 0 && latestAt !== hiddenFor && (latest.status === "done" || latest.status === "undone");

  return (
    <DoseCtx value={{ take: (f) => (setDismissedAt(0), take(f)), skip, confirm, dismissConfirm: () => setDismissedAt(Date.now()) }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 lg:bottom-6 lg:pl-60">
        {show && latest && (latest.status === "done" || latest.status === "undone") ? (
          <div className="rise-in pointer-events-auto flex w-full max-w-xl items-center gap-3 rounded-2xl bg-ink p-3 pl-4 text-paper shadow-lg">
            <p className="flex-1 font-bold">
              {latest.status === "undone" ? "Undone." : `Marked ${latest.label || "the dose"} as ${latest.kind}.`}
            </p>
            {latest.status === "done" && (
              <form action={undo}>
                {latest.doseIds.map((id) => (
                  <input key={id} type="hidden" name="dose" value={id} />
                ))}
                <button className="min-h-11 rounded-xl bg-paper px-4 font-bold text-ink" disabled={undoPending}>
                  Undo
                </button>
              </form>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => setHiddenFor(latestAt)} className="min-h-11 min-w-11 rounded-xl text-paper hover:bg-white/10">
              ✕
            </button>
          </div>
        ) : null}
      </div>
      {error && !show ? (
        <div role="alert" className={cx("fixed inset-x-0 bottom-20 z-40 mx-auto w-[calc(100%-2rem)] max-w-xl rounded-2xl border-l-[5px] border-missed bg-missed-soft p-3 font-bold lg:bottom-6")}>
          {error.message}
        </div>
      ) : null}
    </DoseCtx>
  );
}
