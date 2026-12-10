"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { timeLabel } from "@/lib/format";

type Slot = { minute: number; names: string[] };

/** Shows a system notification if the person allowed it; uses the service worker where the browser requires one (Android). */
export async function notify(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg) await reg.showNotification(title, { body, tag: "carecircle-dose", icon: "/icon-192.png", badge: "/icon-192.png" });
  else new Notification(title, { body, tag: "carecircle-dose", icon: "/icon-192.png" });
}

/**
 * In-app reminders for the person being cared for. While CareCircle is open
 * (in a tab or installed to the home screen), it rings at each dose time
 * still to come today: a banner on screen, plus a system notification if
 * allowed. A dose already marked taken never rings, because the list is
 * fetched again every few minutes and whenever the app comes back to view.
 *
 * What the web can't do: ring when the app is fully closed. That needs Web
 * Push sent at the exact minute, which a free Vercel schedule can't do.
 */
export function Reminders() {
  const [due, setDue] = useState<Slot | null>(null);

  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;
    const load = async () => {
      const r = await fetch("/api/reminders", { cache: "no-store" }).catch(() => null);
      if (!r?.ok || cancelled) return;
      const { nowMinute, slots } = (await r.json()) as { nowMinute: number; slots: Slot[] };
      timers.forEach(clearTimeout);
      timers = slots
        .filter((s) => s.minute > nowMinute)
        .map((s) =>
          setTimeout(
            () => {
              setDue(s);
              void notify(`${timeLabel(s.minute)}: time for your medicines`, s.names.join(", "));
            },
            (s.minute - nowMinute) * 60_000,
          ),
        );
    };
    void load();
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
    const every = setInterval(load, 5 * 60_000);
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);

  if (!due) return null;
  return (
    <div role="alert" className="rise-in fixed inset-x-0 top-0 z-50 border-b-4 border-due bg-due-soft px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-3">
        <p className="flex-1 text-[1.1rem] font-bold">
          <span className="tabular">{timeLabel(due.minute)}</span>: time for {due.names.join(", ")}
        </p>
        <Link href="/today" onClick={() => setDue(null)} className="min-h-12 rounded-xl bg-due px-4 py-3 font-bold text-surface">
          Open today
        </Link>
        <button type="button" onClick={() => setDue(null)} className="min-h-12 rounded-xl px-3 font-bold text-due" aria-label="Dismiss reminder">
          Not now
        </button>
      </div>
    </div>
  );
}
