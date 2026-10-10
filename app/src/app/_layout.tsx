import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold, useFonts } from "@expo-google-fonts/atkinson-hyperlegible";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SignIn from "@/components/SignIn";
import { Loading } from "@/components/ui";
import { SessionProvider, useSession } from "@/lib/session";
import { TextScaleProvider, color, font } from "@/lib/theme";

function Root() {
  const { user, ready } = useSession();
  if (!ready) return <Loading />;
  if (!user) return <SignIn />;
  return (
    <TextScaleProvider key={user.id} defaultLarge={user.role === "patient"}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.bg },
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: font.bold, fontSize: 18, color: color.ink },
          headerTintColor: color.brand,
          contentStyle: { backgroundColor: color.bg },
          headerBackTitle: "Back",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="medicine/[id]" options={{ title: "Medicine" }} />
        <Stack.Screen name="medicine/new" options={{ title: "Add a medicine", presentation: "modal" }} />
      </Stack>
    </TextScaleProvider>
  );
}

export default function Layout() {
  const [loaded] = useFonts({ AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
