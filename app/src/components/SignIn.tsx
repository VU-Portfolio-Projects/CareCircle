import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";
import { Button, Field, Notice, Screen, T } from "./ui";

const DEMO = [
  { email: "lakshmi@carecircle.app", who: "Lakshmi (Amma)", what: "The person being cared for. Big type, one button per dose time." },
  { email: "priya@carecircle.app", who: "Priya, her daughter", what: "Caregiver. Manages medicines and sees everything." },
  { email: "arjun@carecircle.app", who: "Arjun, her son", what: "Family. Keeps an eye on things from Dubai." },
];

export default function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState(DEMO[1]!.email);
  const [password, setPassword] = useState("carecircle");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't sign in. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <Screen>
        <View style={{ paddingTop: space.xxl, gap: space.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 5, borderColor: color.brand }} />
            <T v="heading">CareCircle</T>
          </View>
          <T v="hero" role="header">
            Know Amma took her medicines, without calling three times a day.
          </T>
          <T muted>One shared list of medicines and appointments for the person you care for and everyone who helps.</T>
        </View>
        <View style={{ gap: space.sm }}>
          <T v="label">Try it as</T>
          {DEMO.map((d) => {
            const on = email === d.email;
            return (
              <Pressable
                key={d.email}
                role="radio"
                aria-checked={on}
                onPress={() => setEmail(d.email)}
                style={{ padding: space.md, borderRadius: radius.md, borderWidth: 2, borderColor: on ? color.brand : color.line, backgroundColor: on ? color.brandSoft : color.card }}
              >
                <T v="bodyBold">{d.who}</T>
                <T v="small" muted>
                  {d.what}
                </T>
              </Pressable>
            );
          })}
        </View>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} hint="Demo password: carecircle" />
        {error && <Notice tone="error" title={error} />}
        <Button label="Sign in" onPress={submit} loading={busy} big />
      </Screen>
    </KeyboardAvoidingView>
  );
}
