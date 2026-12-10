// CareCircle service worker. It exists so reminders can show as system
// notifications (Android requires a service worker for that) and so a tap on
// one opens the app. It does not cache pages: dose status must always be live.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) return open.navigate("/today").then((c) => (c ?? open).focus());
      return self.clients.openWindow("/today");
    }),
  );
});
