import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Pill } from "@/components/Pill";
import { Button, Card, Field, Loading, Notice, Screen, T } from "@/components/ui";
import { Week } from "@/components/Week";
import { ApiError, api, type Medicine } from "@/lib/api";
import { amount, scheduleWords } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { color, space } from "@/lib/theme";

export default function MedicineDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data, reload } = useApi<{ medicines: Medicine[] }>("/medicines");
  const [units, setUnits] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const m = data?.medicines.find((x) => x.id === id);
  if (!data) return <Loading />;
  if (!m) return <Screen><Notice title="This medicine isn't current any more">It may have been stopped or replaced by a new schedule.</Notice></Screen>;

  const refill = async () => {
    const n = Number(units);
    if (!Number.isFinite(n) || n <= 0) return setMsg({ tone: "error", text: "Enter how many you got, like 30." });
    setBusy(true);
    try {
      await api(`/medicines/${m.id}/refill`, { method: "POST", body: { units: n } });
      setMsg({ tone: "ok", text: `Added ${n}. Everyone can see the new count.` });
      setUnits("");
      await reload();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof ApiError ? e.message : "Couldn't save that." });
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    setBusy(true);
    try {
      await api(`/medicines/${m.id}/stop`, { method: "POST" });
      router.back();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof ApiError ? e.message : "Couldn't stop it." });
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
        <Pill look={m.pill} size={72} label={`${m.pill.shape} ${m.form}`} />
        <View style={{ flex: 1 }}>
          <T v="title">{m.name}</T>
          <T muted>
            {m.strength}, {m.purpose}
          </T>
        </View>
      </View>
      {m.critical && <Notice tone="error" title="Critical medicine">Missing a dose of this one matters. The family is told straight away if it isn't marked.</Notice>}
      <Card style={{ gap: space.sm }}>
        <T v="heading">How to take it</T>
        <T>
          {amount(m.unitsPerDose, m.form)}. {scheduleWords(m.schedule)}.
        </T>
        {m.instructions ? <T muted>{m.instructions}</T> : null}
        {m.endDate && <T muted>Course ends {m.endDate}.</T>}
        <T v="label" style={{ marginTop: space.sm }}>
          If a dose is missed
        </T>
        <T muted>{m.missedDoseNote}</T>
      </Card>
      <Card style={{ gap: space.md }}>
        <T v="heading">This week</T>
        <Week week={m.week} />
        <T v="small" muted>
          {m.adherence == null ? "No doses due yet." : `${Math.round(m.adherence * 100)}% of doses taken.`} Filled circles are taken, red squares weren't.
        </T>
      </Card>
      <Card style={{ gap: space.md }}>
        <T v="heading">Stock</T>
        <T style={{ color: m.needsRefill ? color.late : color.ink }}>
          {m.stock} {m.form}s left{m.daysOfStock != null ? `, enough for about ${m.daysOfStock} day${m.daysOfStock === 1 ? "" : "s"}` : ""}.
        </T>
        {user?.role !== "patient" && (
          <>
            <Field label="Got a refill? How many?" value={units} onChangeText={setUnits} keyboardType="number-pad" placeholder="30" />
            <Button label="Add to stock" onPress={() => void refill()} loading={busy && !confirmStop} />
          </>
        )}
        {msg && <Notice tone={msg.tone} title={msg.text} />}
      </Card>
      {user?.role === "caregiver" && (
        <View style={{ gap: space.sm }}>
          <Button kind="secondary" label="Change dose or schedule" onPress={() => router.push(`/medicine/new?edit=${m.id}`)} />
          {confirmStop ? (
            <Card tone="urgent" style={{ gap: space.sm }}>
              <T v="bodyBold">Stop {m.name}?</T>
              <T v="small" muted>
                Only do this if the doctor stopped it. It disappears from today onwards; its history stays.
              </T>
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <View style={{ flex: 1 }}>
                  <Button kind="secondary" label="Keep it" onPress={() => setConfirmStop(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button kind="danger" label="Stop it" loading={busy} onPress={() => void stop()} />
                </View>
              </View>
            </Card>
          ) : (
            <Button kind="danger" label="Stop this medicine" onPress={() => setConfirmStop(true)} />
          )}
        </View>
      )}
    </Screen>
  );
}
