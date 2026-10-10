import { Platform } from "react-native";
import type { DoseView } from "./api";
import { slots, timeLabel } from "./format";

/**
 * Local reminders on the cared-for person's own phone: one notification per
 * time slot ("8:00 am: Metformin, Amlodipine, Apixaban") for the doses still
 * to come today. They're rebuilt every time the Today screen loads, so a
 * dose marked taken never rings.
 *
 * Assumes the phone is in the same timezone as the circle, which is true for
 * the person being cared for. Web has no reminders; the app says so.
 */
export const remindersSupported = Platform.OS !== "web";

export async function syncReminders(doses: DoseView[], date: string): Promise<"scheduled" | "denied" | "unsupported"> {
  if (!remindersSupported) return "unsupported";
  const N = await import("expo-notifications");
  const perm = await N.getPermissionsAsync();
  const granted = perm.granted || (perm.canAskAgain && (await N.requestPermissionsAsync()).granted);
  if (!granted) return "denied";
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
  await N.cancelAllScheduledNotificationsAsync();
  const pending = doses.filter((d) => d.status === "upcoming" || d.status === "due");
  const now = Date.now();
  for (const slot of slots(pending)) {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    const when = new Date(y, m - 1, d, Math.floor(slot.minute / 60), slot.minute % 60);
    if (when.getTime() <= now) continue;
    await N.scheduleNotificationAsync({
      content: {
        title: `${timeLabel(slot.minute)}: time for your medicines`,
        body: slot.items.map((x) => x.medicine.name).join(", "),
        data: { date, minute: slot.minute },
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when },
    });
  }
  return "scheduled";
}
