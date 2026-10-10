import { View, Platform } from "react-native";
import type { Medicine } from "@/lib/api";
import { dayLetter } from "@/lib/format";
import { STATUS, color } from "@/lib/theme";
import { T } from "./ui";

/** Seven days by dose time: a grid of marks, one per dose. Shape and colour both carry the status. */
export function Week({ week }: { week: Medicine["week"] }) {
  const times = [...new Set(week.flatMap((d) => d.doses.map((x) => x.time)))].sort();
  return (
    <View
      accessible={Platform.OS !== "web"}
      aria-label={`Last 7 days: ${week
        .flatMap((d) => d.doses)
        .filter((x) => x.status !== "upcoming")
        .reduce((a, x) => a + (x.status === "taken" || x.status === "taken_late" ? 1 : 0), 0)} taken, ${week.flatMap((d) => d.doses).filter((x) => x.status === "missed").length} not taken.`}
      style={{ gap: 4 }}
    >
      <View style={{ flexDirection: "row", gap: 4 }}>
        {week.map((d) => (
          <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 4 }}>
            {times.map((t) => {
              const dose = d.doses.find((x) => x.time === t);
              if (!dose) return <View key={t} style={{ height: 18 }} />;
              const s = STATUS[dose.status];
              const filled = dose.status === "taken" || dose.status === "taken_late";
              return (
                <View
                  key={t}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: dose.status === "missed" ? 3 : 9,
                    backgroundColor: filled ? s.fg : dose.status === "missed" ? s.bg : "transparent",
                    borderWidth: 2,
                    borderColor: dose.status === "upcoming" || dose.status === "due" ? color.line : s.fg,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {dose.status === "missed" && <T style={{ color: s.fg, fontSize: 11, lineHeight: 12 }}>!</T>}
                </View>
              );
            })}
            <T v="small" muted style={{ fontSize: 12, lineHeight: 14 }}>
              {dayLetter(d.date)}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}
