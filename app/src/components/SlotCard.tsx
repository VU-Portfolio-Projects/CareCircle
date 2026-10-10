import { useState } from "react";
import { Pressable, View } from "react-native";
import { ApiError, api, doseUrl, type DoseView } from "@/lib/api";
import { amount, firstName, timeLabel } from "@/lib/format";
import { color, radius, space } from "@/lib/theme";
import { Pill } from "./Pill";
import { Button, Chip, Field, Notice, StatusTag, T } from "./ui";

const REASONS = ["Felt unwell", "Ran out", "Doctor said to stop", "Something else"];

export type DoseAction = { kind: "taken" | "skipped" | "undone"; doses: DoseView[] };

/**
 * One time slot: everything due at 8 am together, because that's how pills
 * are actually taken. One big button marks the whole slot; each medicine can
 * also be marked on its own, or skipped with a reason.
 */
export function SlotCard({ minute, doses, nowMinute, isToday, big, onChanged }: { minute: number; doses: DoseView[]; nowMinute: number; isToday: boolean; big?: boolean; onChanged: (a: DoseAction) => void }) {
  const open = doses.filter((d) => d.status === "due" || d.status === "upcoming" || d.status === "missed");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmEarly, setConfirmEarly] = useState<DoseView[] | null>(null);
  const [skipping, setSkipping] = useState<DoseView | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [error, setError] = useState<string | null>(null);

  const take = async (list: DoseView[], confirm = false) => {
    setBusy(list.length > 1 ? "all" : list[0]!.id);
    setError(null);
    try {
      const done: DoseView[] = [];
      try {
        for (const d of list) {
          await api(`${doseUrl(d.id)}/taken`, { method: "POST", body: { confirmEarly: confirm } });
          done.push(d);
        }
      } finally {
        if (done.length) onChanged({ kind: "taken", doses: done });
      }
      setConfirmEarly(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === "too_early") setConfirmEarly(list);
      else setError(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const skip = async () => {
    if (!skipping || !reason) return;
    const text = reason === "Something else" ? other.trim() : reason;
    if (!text) return setError("Say why, so the family and the doctor know.");
    setBusy(skipping.id);
    try {
      await api(`${doseUrl(skipping.id)}/skipped`, { method: "POST", body: { reason: text } });
      onChanged({ kind: "skipped", doses: [skipping] });
      setSkipping(null);
      setReason(null);
      setOther("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(null);
    }
  };

  const allDone = open.length === 0;
  const anyMissed = doses.some((d) => d.status === "missed");
  const isNow = isToday && doses.some((d) => d.status === "due");
  const pillSize = big ? 56 : 40;

  return (
    <View
      style={{
        backgroundColor: color.card,
        borderRadius: radius.lg,
        borderWidth: isNow ? 3 : 1,
        borderColor: isNow ? color.due : anyMissed ? color.missed : color.line,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: space.lg, paddingBottom: space.sm, backgroundColor: isNow ? color.dueSoft : allDone ? color.takenSoft : color.card }}>
        <T v={big ? "title" : "heading"}>{timeLabel(minute)}</T>
        {allDone ? (
          <StatusTag status={doses.every((d) => d.status === "skipped") ? "skipped" : "taken"} detail={doses.length > 1 ? `(${doses.length})` : undefined} />
        ) : isNow ? (
          <StatusTag status="due" />
        ) : anyMissed ? (
          <StatusTag status="missed" />
        ) : (
          <T v="small" muted>
            in {Math.max(1, Math.round((minute - nowMinute) / 60))} hour{Math.round((minute - nowMinute) / 60) > 1 ? "s" : ""}
          </T>
        )}
      </View>

      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.md }}>
        {doses.map((d) => (
          <View key={d.id} style={{ gap: 6, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: color.line }}>
            <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
              <Pill look={d.medicine.pill} size={pillSize} label={`${d.medicine.pill.shape} ${d.medicine.form}`} />
              <View style={{ flex: 1 }}>
                <T v={big ? "heading" : "bodyBold"}>
                  {d.medicine.name} <T v={big ? "body" : "small"} muted>{d.medicine.strength}</T>
                </T>
                <T v="small" muted>
                  {amount(d.medicine.unitsPerDose, d.medicine.form)}
                  {d.medicine.instructions ? `. ${d.medicine.instructions}` : ""}
                </T>
                {d.medicine.critical && (
                  <T v="label" style={{ color: color.missed }}>
                    Important: don't miss this one
                  </T>
                )}
              </View>
            </View>
            {d.log ? (
              <T v="small" style={{ color: d.status === "skipped" ? color.inkSoft : d.status === "taken_late" ? color.late : color.taken }}>
                {d.status === "skipped" ? `– Skipped: ${d.log.reason}` : `✓ ${d.status === "taken_late" ? "Taken late" : "Taken"} at ${timeLabel(d.log.atMinute)}`}
                {` (${firstName(d.log.by)})`}
              </T>
            ) : (
              <>
                {d.status === "missed" && <Notice tone="error" title="Not taken yet">{d.medicine.missedDoseNote}</Notice>}
                <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
                  {doses.length > 1 && (
                    <View style={{ flex: 1, minWidth: 120 }}>
                      <Button kind="secondary" label="Took it" loading={busy === d.id} onPress={() => void take([d])} />
                    </View>
                  )}
                  <View style={{ flex: doses.length > 1 ? 1 : undefined, minWidth: 120 }}>
                    <Button kind="ghost" label="Skip" hint="Asks why, then records it as skipped" onPress={() => (setSkipping(d), setReason(null), setError(null))} />
                  </View>
                </View>
              </>
            )}
            {skipping?.id === d.id && (
              <View style={{ gap: space.sm, backgroundColor: color.bg, padding: space.md, borderRadius: radius.md }}>
                <T v="bodyBold">Why not?</T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                  {REASONS.map((r) => (
                    <Chip key={r} role="radio" label={r} on={reason === r} onPress={() => setReason(r)} />
                  ))}
                </View>
                {reason === "Something else" && <Field label="Reason" value={other} onChangeText={setOther} maxLength={120} />}
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button kind="secondary" label="Cancel" onPress={() => setSkipping(null)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button label="Save" disabled={!reason} loading={busy === d.id} onPress={() => void skip()} />
                  </View>
                </View>
              </View>
            )}
          </View>
        ))}

        {error && <Notice tone="error" title={error} />}
        {confirmEarly && (
          <Notice title={`These aren't due until ${timeLabel(minute)}`}>Are you sure these are the right ones? Taking a dose too early can mean a double dose later.</Notice>
        )}
        {confirmEarly ? (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button kind="secondary" label="No, wait" onPress={() => setConfirmEarly(null)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button kind="taken" label="Yes, I took them" loading={busy != null} onPress={() => void take(confirmEarly, true)} />
            </View>
          </View>
        ) : (
          open.length > 0 &&
          isToday && (
            <Button
              kind="taken"
              big={big}
              loading={busy === "all" || (open.length === 1 && busy === open[0]!.id)}
              label={open.length === 1 ? (open[0]!.status === "missed" ? "I took it late" : "I've taken it") : `I've taken all ${open.length}`}
              hint="Records the dose so the family can see"
              onPress={() => void take(open)}
            />
          )
        )}
      </View>
    </View>
  );
}

/** Small "Marked taken. Undo" bar shown after an action. */
export function UndoBar({ action, onUndo, onClose }: { action: DoseAction; onUndo: () => void; onClose: () => void }) {
  return (
    <View role="alert" style={{ flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: color.ink, borderRadius: radius.md, padding: space.md }}>
      <T style={{ color: color.white, flex: 1 }}>
        {action.kind === "undone"
          ? "Undone."
          : `Marked ${action.doses.length === 1 ? action.doses[0]!.medicine.name : `${action.doses.length} medicines`} as ${action.kind}.`}
      </T>
      {action.kind !== "undone" && (
        <Pressable role="button" onPress={onUndo} style={{ paddingHorizontal: space.md, paddingVertical: 8, backgroundColor: color.white, borderRadius: radius.sm }}>
          <T v="bodyBold">Undo</T>
        </Pressable>
      )}
      <Pressable role="button" aria-label="Dismiss" onPress={onClose} style={{ padding: 6 }}>
        <T style={{ color: color.white }}>✕</T>
      </Pressable>
    </View>
  );
}
