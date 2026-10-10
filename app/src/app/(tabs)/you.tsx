import { Pressable, View } from "react-native";
import { Button, Card, Loading, Screen, T } from "@/components/ui";
import type { Circle } from "@/lib/api";
import { remindersSupported } from "@/lib/reminders";
import { useApi, useSession } from "@/lib/session";
import { color, radius, space, useTextScale } from "@/lib/theme";

const ROLE: Record<string, string> = { patient: "Cared for", caregiver: "Caregiver: manages medicines", family: "Family: sees everything" };

export default function You() {
  const { user, signOut } = useSession();
  const { data } = useApi<Circle>("/circle");
  const { large, setLarge } = useTextScale();
  if (!user || !data) return <Loading />;
  return (
    <Screen>
      <View style={{ paddingTop: space.md }}>
        <T v="title" role="header">
          {user.name}
        </T>
        <T muted>
          {user.relation}, {ROLE[user.role]}
        </T>
      </View>

      <Pressable
        role="switch"
        aria-checked={large}
        onPress={() => setLarge(!large)}
        style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color.card, borderWidth: 2, borderColor: large ? color.brand : color.line }}
      >
        <View style={{ flex: 1 }}>
          <T v="bodyBold">Larger text</T>
          <T v="small" muted>
            Makes everything in CareCircle bigger, on top of your phone's own setting.
          </T>
        </View>
        <View style={{ width: 56, height: 32, borderRadius: 16, backgroundColor: large ? color.brand : color.sunken, padding: 3, alignItems: large ? "flex-end" : "flex-start" }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: color.white }} />
        </View>
      </Pressable>

      {user.role === "patient" && (
        <Card style={{ gap: space.sm }}>
          <T v="heading">Reminders</T>
          <T muted>
            {remindersSupported
              ? "Your phone reminds you at each medicine time. If you mark them taken early, the reminder doesn't ring."
              : "Reminders ring in the phone app. A web browser can't remind you."}
          </T>
        </Card>
      )}

      <Card style={{ gap: space.md }}>
        <T v="heading">{data.name}</T>
        {data.members.map((m) => (
          <View key={m.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: space.md }}>
            <T v="bodyBold">
              {m.name}
              {m.id === user.id ? " (you)" : ""}
            </T>
            <T muted>{m.relation}</T>
          </View>
        ))}
      </Card>

      <Button kind="danger" label="Sign out" onPress={() => void signOut()} />
      <T v="small" muted>
        CareCircle is a portfolio project. It helps a family keep track; it doesn't replace a doctor or pharmacist.
      </T>
    </Screen>
  );
}
