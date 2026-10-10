import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Button, Card, Field, Loading, Notice, Screen, T } from "@/components/ui";
import { ApiError, api, type Appointment } from "@/lib/api";
import { firstName } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { color, space } from "@/lib/theme";

export default function Visits() {
  const { user } = useSession();
  const { data, error, reload } = useApi<{ appointments: Appointment[] }>("/appointments");
  const [adding, setAdding] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  if (error && !data) return <Screen><Notice tone="error" title="Couldn't load visits">{error}</Notice></Screen>;
  if (!data || !user) return <Loading />;
  const patient = user.role === "patient";
  return (
    <Screen>
      <View style={{ paddingTop: space.md }}>
        <T v="title" role="header">
          {patient ? "Your doctor visits" : "Doctor visits"}
        </T>
        <T muted>{patient ? "Who's taking you, and what to bring." : "Say who's going, so nobody has to ask."}</T>
      </View>
      {data.appointments.length === 0 && <Card><T muted>No visits coming up.</T></Card>}
      {data.appointments.map((a) => (
        <Visit key={a.id} a={a} meId={user.id} patient={patient} canStepBack={user.role === "caregiver"} onChanged={() => void reload()} />
      ))}
      {user.role === "caregiver" && (adding ? <AddVisit onDone={() => (setAdding(false), void reload())} /> : <Button kind="secondary" label="Add a visit" onPress={() => setAdding(true)} />)}
    </Screen>
  );
}

function Visit({ a, meId, patient, canStepBack, onChanged }: { a: Appointment; meId: string; patient: boolean; canStepBack: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const mine = a.companion?.id === meId;
  const set = async (going: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/appointments/${a.id}/companion`, { method: "POST", body: { going } });
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  };
  const soon = a.daysAway <= 3;
  return (
    <Card tone={!a.companion && soon && !patient ? "info" : undefined} style={{ gap: space.sm }}>
      <T v="label" style={{ color: soon ? color.brand : color.inkSoft }}>
        {a.whenLabel}
      </T>
      <T v="heading">{a.title}</T>
      <T muted>
        {a.withWhom}
        {a.place ? `, ${a.place}` : ""}
      </T>
      {a.notes ? <T v="small">{a.notes}</T> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.xs }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: a.companion ? color.taken : color.late }} />
        <T v="bodyBold" style={{ color: a.companion ? color.taken : color.late }}>
          {a.companion ? (mine ? "You're going" : `${firstName(a.companion.name)} is going`) : patient ? "The family is arranging who goes with you" : "Nobody is going yet"}
        </T>
      </View>
      {!patient &&
        (a.companion ? (
          (mine || canStepBack) && <Button kind="ghost" label={mine ? "I can't go any more" : `Take ${firstName(a.companion.name)} off this`} loading={busy} onPress={() => void set(false)} />
        ) : (
          <Button kind="secondary" label="I'll go" loading={busy} onPress={() => void set(true)} />
        ))}
      {err && <Notice tone="error" title={err} />}
    </Card>
  );
}

function AddVisit({ onDone }: { onDone: () => void }) {
  const [v, setV] = useState({ title: "", withWhom: "", place: "", date: "", time: "10:00", notes: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api("/appointments", { method: "POST", body: v });
      onDone();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  const f = (k: keyof typeof v, label: string, placeholder: string, hint?: string) => <Field label={label} value={v[k]} onChangeText={(x) => setV({ ...v, [k]: x })} placeholder={placeholder} hint={hint} />;
  return (
    <Card style={{ gap: space.md }}>
      <T v="heading">New visit</T>
      {f("title", "What for", "Cardiology follow-up")}
      {f("withWhom", "Doctor", "Dr. Thomas Mathew")}
      {f("place", "Where", "Lisie Hospital, Kaloor")}
      {f("date", "Date", "YYYY-MM-DD")}
      {f("time", "Time (24-hour)", "10:30")}
      {f("notes", "Notes", "Bring the BP diary", "Anything the person going needs to know.")}
      {err && <Notice tone="error" title={err} />}
      <Button label="Add visit" loading={busy} onPress={() => void save()} />
    </Card>
  );
}
