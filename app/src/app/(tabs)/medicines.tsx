import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Pressable, View } from "react-native";
import { Pill } from "@/components/Pill";
import { Button, Loading, Notice, Screen, T } from "@/components/ui";
import type { Medicine } from "@/lib/api";
import { Week } from "@/components/Week";
import { scheduleWords } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";

export default function Medicines() {
  const { user } = useSession();
  const { data, error, reload } = useApi<{ medicines: Medicine[] }>("/medicines");
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  if (error && !data) return <Screen><Notice tone="error" title="Couldn't load medicines">{error}</Notice></Screen>;
  if (!data) return <Loading />;
  return (
    <Screen>
      <View style={{ paddingTop: space.md }}>
        <T v="title" role="header">
          Medicines
        </T>
        <T muted>{data.medicines.length} current. Tap one for details and refills.</T>
      </View>
      {data.medicines.map((m) => (
        <Pressable
          key={m.id}
          role="button"
          onPress={() => router.push(`/medicine/${m.id}`)}
          style={({ pressed }) => ({ backgroundColor: color.card, borderRadius: radius.lg, borderWidth: 1, borderColor: m.needsRefill ? color.late : color.line, padding: space.lg, gap: space.md, opacity: pressed ? 0.9 : 1 })}
        >
          <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
            <Pill look={m.pill} size={48} />
            <View style={{ flex: 1 }}>
              <T v="heading">
                {m.name} <T v="small" muted>{m.strength}</T>
              </T>
              <T v="small" muted>
                {m.purpose}
              </T>
            </View>
            {m.critical && (
              <View style={{ backgroundColor: color.missedSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill }}>
                <T v="label" style={{ color: color.missed }}>
                  Critical
                </T>
              </View>
            )}
          </View>
          <T v="small">{scheduleWords(m.schedule)}</T>
          <Week week={m.week} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: space.sm }}>
            <T v="small" style={{ color: m.needsRefill ? color.late : color.inkSoft, fontFamily: m.needsRefill ? "AtkinsonHyperlegible_700Bold" : undefined }}>
              {m.daysOfStock == null ? "" : m.needsRefill ? `Runs out in ${m.daysOfStock} day${m.daysOfStock === 1 ? "" : "s"}: ${m.stock} left` : `${m.stock} left, about ${m.daysOfStock} days`}
              {m.endDate ? ". Course ends soon" : ""}
            </T>
            <T v="small" muted>
              {m.adherence == null ? "" : `${Math.round(m.adherence * 100)}% taken this week`}
            </T>
          </View>
        </Pressable>
      ))}
      {user?.role === "caregiver" ? (
        <Button kind="secondary" label="Add a medicine" onPress={() => router.push("/medicine/new")} />
      ) : (
        <T v="small" muted>
          Only caregivers can add or change medicines.
        </T>
      )}
    </Screen>
  );
}

