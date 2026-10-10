import { Tabs } from "expo-router";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useSession } from "@/lib/session";
import { color, font, useTextScale } from "@/lib/theme";

const icon = {
  today: (c: string) => (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round">
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </Svg>
  ),
  meds: (c: string) => (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2}>
      <Rect x={3} y={8} width={18} height={8} rx={4} transform="rotate(-35 12 12)" />
      <Path d="M9.2 7.6l5.6 8.8" />
    </Svg>
  ),
  visits: (c: string) => (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round">
      <Rect x={3} y={5} width={18} height={16} rx={3} />
      <Path d="M3 10h18M8 3v4M16 3v4" />
    </Svg>
  ),
  family: (c: string) => (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round">
      <Circle cx={8} cy={8} r={3} />
      <Circle cx={17} cy={9} r={2.4} />
      <Path d="M2.5 20c.6-3.4 2.8-5.3 5.5-5.3s4.9 1.9 5.5 5.3M15 14.6c2.6.1 4.3 2 4.8 5.4" />
    </Svg>
  ),
  you: (c: string) => (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round">
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c1-4.2 4-6.5 8-6.5s7 2.3 8 6.5" />
    </Svg>
  ),
};

export default function TabsLayout() {
  const { user } = useSession();
  const { scale } = useTextScale();
  const patient = user?.role === "patient";
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.brand,
        tabBarInactiveTintColor: color.inkFaint,
        tabBarStyle: { backgroundColor: color.card, borderTopColor: color.line, height: 64 + (scale - 1) * 30, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: font.bold, fontSize: 13 * Math.min(scale, 1.2) },
        sceneStyle: { backgroundColor: color.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: ({ color: c }) => icon.today(String(c)) }} />
      {/* The person being cared for gets three tabs, not five. */}
      <Tabs.Screen name="medicines" options={{ title: "Medicines", href: patient ? null : undefined, tabBarIcon: ({ color: c }) => icon.meds(String(c)) }} />
      <Tabs.Screen name="visits" options={{ title: "Visits", tabBarIcon: ({ color: c }) => icon.visits(String(c)) }} />
      <Tabs.Screen name="family" options={{ title: "Updates", href: patient ? null : undefined, tabBarIcon: ({ color: c }) => icon.family(String(c)) }} />
      <Tabs.Screen name="you" options={{ title: "You", tabBarIcon: ({ color: c }) => icon.you(String(c)) }} />
    </Tabs>
  );
}
