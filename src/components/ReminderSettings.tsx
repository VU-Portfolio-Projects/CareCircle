"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { notify } from "./Reminders";
import { btn } from "./ui";

type State = "unsupported" | "default" | "granted" | "denied";

/** Turns on system notifications for the in-app reminders on this device. */
export function ReminderSettings() {
  // The browser's permission, read after hydration (the server can't know it).
  const browser = useSyncExternalStore(
    () => () => {},
    () => (typeof Notification === "undefined" ? "unsupported" : (Notification.permission as State)),
    () => "default" as State,
  );
  const [asked, setState] = useState<State | null>(null);
  const state = asked ?? browser;
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const ask = async () => {
    const p = await Notification.requestPermission();
    setState(p as State);
    if (p === "granted") await notify("Reminders are on", "CareCircle will remind you at each medicine time while it's open.");
  };
  return (
    <div className="grid gap-3">
      <p className="text-ink-soft">
        While CareCircle is open on this phone (in the browser or added to the home screen), it shows a reminder at each medicine time. A dose you&apos;ve already marked doesn&apos;t ring.
      </p>
      {state === "granted" && <p className="font-bold text-taken">✓ Notifications are on for this device.</p>}
      {state === "default" && (
        <button type="button" onClick={() => void ask()} className={btn("primary")}>
          Also show them as phone notifications
        </button>
      )}
      {state === "denied" && <p className="font-bold text-late">Notifications are blocked for this site. You can allow them in the browser&apos;s site settings. The on-screen reminder still works.</p>}
      {state === "unsupported" && <p className="font-bold text-late">This browser can&apos;t show notifications. On an iPhone, add CareCircle to the home screen first. The on-screen reminder still works.</p>}
      <p className="text-[0.88rem] text-ink-faint">
        The web can&apos;t ring when the app is completely closed. For that, keep CareCircle open, or use the phone&apos;s own alarm as a backup.
      </p>
    </div>
  );
}
