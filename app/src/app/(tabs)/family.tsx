import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { View } from "react-native";
import { Loading, Notice, Screen, T } from "@/components/ui";
import type { Role } from "@/lib/api";
import { ago } from "@/lib/format";
import { useApi } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";

interface Item {
  id: number;
  kind: string;
  text: string;
  at: string;
  by: string;
  byRole: Role;
}

const MARK: Record<string, { c: string; s: string }> = {
  dose_taken: { c: color.taken, s: "✓" },
  dose_skipped: { c: color.inkSoft, s: "–" },
  dose_undone: { c: color.inkSoft, s: "↺" },
  refill: { c: color.brand, s: "+" },
  companion: { c: color.brand, s: "→" },
};

export default function Updates() {
  const { data, error, reload } = useApi<{ items: Item[]; serverNow: string }>("/activity");
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  if (error && !data) return <Screen><Notice tone="error" title="Couldn't load updates">{error}</Notice></Screen>;
  if (!data) return <Loading />;
  return (
    <Screen>
      <View style={{ paddingTop: space.md }}>
        <T v="title" role="header">
          Updates
        </T>
        <T muted>Everything anyone in the circle has done, newest first.</T>
      </View>
      <View style={{ backgroundColor: color.card, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line }}>
        {data.items.map((i, n) => {
          const m = MARK[i.kind] ?? { c: color.brand, s: "•" };
          return (
            <View key={i.id} style={{ flexDirection: "row", gap: space.md, padding: space.md, borderTopWidth: n ? 1 : 0, borderTopColor: color.line }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: m.c, alignItems: "center", justifyContent: "center" }}>
                <T v="bodyBold" style={{ color: color.white }}>
                  {m.s}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T>{i.text}</T>
                <T v="small" muted>
                  {ago(i.at, new Date(data.serverNow))}
                </T>
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
