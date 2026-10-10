import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View, Platform } from "react-native";
import { Pill } from "@/components/Pill";
import { SlotCard, UndoBar, type DoseAction } from "@/components/SlotCard";
import { Button, Card, Loading, Notice, Screen, StatusTag, T } from "@/components/ui";
import { api, doseUrl, type Alert, type DoseView, type Today } from "@/lib/api";
import { dateLabel, dayLetter, firstName, slots, timeLabel } from "@/lib/format";
import { remindersSupported, syncReminders } from "@/lib/reminders";
import { useApi, useSession } from "@/lib/session";
import { STATUS, color, radius, space, useTextScale } from "@/lib/theme";

export default function TodayScreen() {
  const { user } = useSession();
  const { data, error, reload } = useApi<Today>("/today");
  const [action, setAction] = useState<DoseAction | null>(null);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useEffect(() => {
    if (!action) return;
    const t = setTimeout(() => setAction(null), 10_000);
    return () => clearTimeout(t);
  }, [action]);
  // Reminders live on the cared-for person's own phone.
  useEffect(() => {
    if (data && user?.role === "patient" && data.isToday) void syncReminders(data.doses, data.date);
  }, [data, user?.role]);

  const changed = (a: DoseAction) => {
    setAction(a);
    void reload();
  };
  const undo = async () => {
    if (!action) return;
    for (const d of action.doses) await api(`${doseUrl(d.id)}/undo`, { method: "POST" }).catch(() => {});
    setAction({ kind: "undone", doses: action.doses });
    void reload();
  };

  if (error && !data)
    return (
      <Screen>
        <Notice tone="error" title="Couldn't load today">
          {error}
        </Notice>
        <Button kind="secondary" label="Try again" onPress={() => void reload()} />
      </Screen>
    );
  if (!data || !user) return <Loading />;

  return (
    <Screen>
      {user.role === "patient" ? <PatientToday t={data} onChanged={changed} name={user.name} /> : <FamilyToday t={data} onChanged={changed} />}
      {action && <UndoBar action={action} onUndo={() => void undo()} onClose={() => setAction(null)} />}
    </Screen>
  );
}

function greeting(minute: number) {
  return minute < 12 * 60 ? "Good morning" : minute < 17 * 60 ? "Good afternoon" : "Good evening";
}

// ---- The person being cared for ------------------------------------------------

function PatientToday({ t, onChanged, name }: { t: Today; onChanged: (a: DoseAction) => void; name: string }) {
  const { scale } = useTextScale();
  const groups = slots(t.doses);
  // Full cards for anything missed and the next thing to take; everything later is a short list.
  const firstOpen = groups.find((g) => g.items.some((d) => d.status === "due" || d.status === "upcoming"));
  const focus = groups.filter((g) => g === firstOpen || g.items.some((d) => d.status === "missed" || d.status === "due"));
  const later = groups.filter((g) => !focus.includes(g) && g.minute > (firstOpen?.minute ?? -1));
  const done = groups.filter((g) => !focus.includes(g) && !later.includes(g));
  return (
    <>
      <View style={{ paddingTop: space.md }}>
        <T v="title" role="header">
          {greeting(t.nowMinute)}, {firstName(name)}
        </T>
        <T muted>{dateLabel(t.date)}</T>
      </View>
      {t.summary.total > 0 && t.summary.taken + t.summary.skipped === t.summary.total && (
        <Notice tone="ok" title="All done for today">Every medicine is taken. Well done.</Notice>
      )}
      {focus.map((g) => (
        <SlotCard key={g.minute} minute={g.minute} doses={g.items} nowMinute={t.nowMinute} isToday={t.isToday} big onChanged={onChanged} />
      ))}
      {later.length > 0 && (
        <Card style={{ gap: space.md }}>
          <T v="heading">Later today</T>
          {later.map((g) => (
            <View key={g.minute} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
              <T v="bodyBold" style={{ width: 100 * scale }}>
                {timeLabel(g.minute)}
              </T>
              <View style={{ flexDirection: "row", gap: 2 }}>
                {g.items.map((d) => (
                  <Pill key={d.id} look={d.medicine.pill} size={34} />
                ))}
              </View>
              <T muted style={{ flex: 1 }}>
                {g.items.map((d) => d.medicine.name).join(", ")}
              </T>
            </View>
          ))}
        </Card>
      )}
      {done.length > 0 && (
        <Card style={{ gap: space.sm }}>
          <T v="heading">Done earlier</T>
          {done.map((g) => (
            <View key={g.minute} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
              <T v="bodyBold" style={{ width: 100 * scale }}>
                {timeLabel(g.minute)}
              </T>
              <T muted style={{ flex: 1 }}>
                {g.items.map((d) => d.medicine.name).join(", ")}
              </T>
              <StatusTag status={g.items.every((d) => d.status === "skipped") ? "skipped" : "taken"} />
            </View>
          ))}
        </Card>
      )}
      {!remindersSupported && (
        <T v="small" muted>
          Reminders ring on the phone app. In a web browser, keep this page open or check back at each time.
        </T>
      )}
    </>
  );
}

// ---- Family and caregivers ----------------------------------------------------------

function FamilyToday({ t, onChanged }: { t: Today; onChanged: (a: DoseAction) => void }) {
  const who = firstName(t.patientName);
  const groups = slots(t.doses);
  const { data: history } = useApi<{ days: Array<{ date: string; total: number; taken: number; missed: number; skipped: number }> }>("/adherence");
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <View style={{ paddingTop: space.md }}>
        <T v="label" muted>
          {dateLabel(t.date)}
        </T>
        <T v="title" role="header">
          {who}'s day
        </T>
      </View>

      <Card style={{ gap: space.md }}>
        <T v="heading">
          {t.summary.taken} of {t.summary.total} taken so far
          {t.summary.missed ? `, ${t.summary.missed} not taken` : ""}
        </T>
        <DayLine t={t} />
      </Card>

      {t.alerts.length > 0 && (
        <View style={{ gap: space.md }}>
          {t.alerts.map((a) => (
            <AlertCard key={a.title} a={a} />
          ))}
        </View>
      )}

      <View style={{ gap: space.sm }}>
        <T v="heading">Today's doses</T>
        {groups.map((g) => {
          const expanded = open === g.minute;
          const worst = g.items.find((d) => d.status === "missed") ?? g.items.find((d) => d.status === "due") ?? g.items[0]!;
          return expanded ? (
            <View key={g.minute} style={{ gap: space.sm }}>
              <SlotCard minute={g.minute} doses={g.items} nowMinute={t.nowMinute} isToday={t.isToday} onChanged={onChanged} />
              <Button kind="ghost" label="Close" onPress={() => setOpen(null)} />
            </View>
          ) : (
            <Pressable
              key={g.minute}
              role="button"
              accessibilityHint="Shows the medicines and lets you mark them"
              onPress={() => setOpen(g.minute)}
              style={{ backgroundColor: color.card, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, padding: space.md, gap: 6 }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <T v="bodyBold" style={{ width: 84 }}>
                  {timeLabel(g.minute)}
                </T>
                <View style={{ flex: 1 }}>
                  <T numberOfLines={2}>{g.items.map((d) => d.medicine.name).join(", ")}</T>
                </View>
                <SlotStatus doses={g.items} worst={worst} />
              </View>
              {g.items.some((d) => d.log) && (
                <T v="small" muted style={{ marginLeft: 84 + space.md }}>
                  {[...new Set(g.items.filter((d) => d.log).map((d) => `${d.log!.status === "skipped" ? "skipped" : "marked"} by ${firstName(d.log!.by)} at ${timeLabel(d.log!.atMinute)}`))].join("; ")}
                </T>
              )}
            </Pressable>
          );
        })}
      </View>

      {history && (
        <Card style={{ gap: space.md }}>
          <T v="heading">Last two weeks</T>
          <Fortnight days={history.days} />
        </Card>
      )}
    </>
  );
}

function SlotStatus({ doses, worst }: { doses: DoseView[]; worst: DoseView }) {
  const settled = doses.every((d) => d.log);
  if (settled) return <StatusTag status={doses.some((d) => d.status === "taken_late") ? "taken_late" : doses.every((d) => d.status === "skipped") ? "skipped" : "taken"} />;
  return <StatusTag status={worst.status} />;
}

/** The day as a line of dots: each dot a dose at its time, filled when taken. A marker shows now. */
function DayLine({ t }: { t: Today }) {
  const start = 6 * 60;
  const end = 23 * 60;
  const pos = (m: number) => `${Math.max(0, Math.min(100, ((m - start) / (end - start)) * 100))}%` as const;
  const groups = slots(t.doses);
  return (
    <View accessible={Platform.OS !== "web"} aria-label={groups.map((g) => `${timeLabel(g.minute)}: ${g.items.map((d) => `${d.medicine.name} ${STATUS[d.status].label}`).join(", ")}`).join(". ")}>
      <View style={{ height: 44, justifyContent: "center" }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: color.sunken }} />
        <View style={{ position: "absolute", left: 0, width: pos(t.nowMinute), height: 4, borderRadius: 2, backgroundColor: color.inkFaint, top: 20 }} />
        {groups.map((g) => {
          const st = g.items.some((d) => d.status === "missed") ? "missed" : g.items.every((d) => d.log) ? "taken" : g.items.some((d) => d.status === "due") ? "due" : "upcoming";
          const s = STATUS[st];
          return (
            <View
              key={g.minute}
              style={{
                position: "absolute",
                left: pos(g.minute),
                marginLeft: -11,
                top: 11,
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: st === "upcoming" ? color.card : s.fg,
                borderWidth: 3,
                borderColor: st === "upcoming" ? color.inkFaint : s.fg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T v="label" style={{ color: st === "upcoming" ? color.inkFaint : color.white, fontSize: 12, lineHeight: 14 }}>
                {g.items.length}
              </T>
            </View>
          );
        })}
        {t.isToday && <View style={{ position: "absolute", left: pos(t.nowMinute), top: 0, bottom: 0, width: 2, backgroundColor: color.ink }} />}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T v="small" muted>
          6 am
        </T>
        <T v="small" muted>
          Now, {timeLabel(t.nowMinute)}
        </T>
        <T v="small" muted>
          11 pm
        </T>
      </View>
    </View>
  );
}

function AlertCard({ a }: { a: Alert }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const go = async () => {
    if (!a.appointmentId) return;
    setBusy(true);
    try {
      await api(`/appointments/${a.appointmentId}/companion`, { method: "POST", body: { going: true } });
      setDone("Thanks. Everyone can see you're going.");
    } catch (e) {
      setDone(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card tone={a.severity} style={{ gap: space.sm }}>
      <T v="bodyBold">{a.title}</T>
      <T v="small" muted>
        {a.body}
      </T>
      {done ? (
        <T v="small" style={{ color: color.taken }}>
          {done}
        </T>
      ) : a.kind === "companion" ? (
        <Button kind="secondary" label="I'll go with her" loading={busy} onPress={() => void go()} />
      ) : a.kind === "refill" && a.medicineId ? (
        <Button kind="secondary" label="Record a refill" onPress={() => router.push(`/medicine/${a.medicineId}`)} />
      ) : null}
    </Card>
  );
}

/** Fourteen days as columns: green when every dose was taken, red when any was missed. */
function Fortnight({ days }: { days: Array<{ date: string; total: number; taken: number; missed: number; skipped: number }> }) {
  const full = days.filter((d) => d.total > 0 && d.taken === d.total).length;
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", gap: 4, alignItems: "flex-end" }} accessible={Platform.OS !== "web"} aria-label={`${full} of ${days.length} days with every dose taken.`}>
        {days.map((d) => {
          const share = d.total ? d.taken / d.total : 0;
          const tone = d.total === 0 ? color.sunken : d.missed ? color.missed : d.taken === d.total ? color.taken : color.late;
          return (
            <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <View style={{ width: "100%", height: 56, borderRadius: 4, backgroundColor: color.sunken, justifyContent: "flex-end", overflow: "hidden" }}>
                <View style={{ height: `${Math.max(8, share * 100)}%`, backgroundColor: tone }} />
              </View>
              <T v="small" muted style={{ fontSize: 12, lineHeight: 14 }}>
                {dayLetter(d.date)}
              </T>
            </View>
          );
        })}
      </View>
      <T v="small" muted>
        Every dose taken on {full} of the last {days.length} days. Red days had a dose that wasn't taken at all.
      </T>
    </View>
  );
}
