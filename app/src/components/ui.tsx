import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DoseStatus } from "@/lib/api";
import { STATUS, color, font, radius, space, useTextScale } from "@/lib/theme";

type Variant = "hero" | "title" | "heading" | "body" | "bodyBold" | "small" | "label";
const SIZES: Record<Variant, { size: number; line: number; bold: boolean }> = {
  hero: { size: 34, line: 40, bold: true },
  title: { size: 26, line: 32, bold: true },
  heading: { size: 20, line: 26, bold: true },
  body: { size: 17, line: 24, bold: false },
  bodyBold: { size: 17, line: 24, bold: true },
  small: { size: 15, line: 21, bold: false },
  label: { size: 14, line: 19, bold: true },
};

export function T({ v = "body", style, children, muted, numberOfLines, role }: { v?: Variant; style?: StyleProp<TextStyle>; children: ReactNode; muted?: boolean; numberOfLines?: number; role?: "header" | "alert" }) {
  const { scale } = useTextScale();
  const s = SIZES[v];
  return (
    <Text
      role={role === "header" ? "heading" : role}
      numberOfLines={numberOfLines}
      style={[{ fontFamily: s.bold ? font.bold : font.regular, fontSize: s.size * scale, lineHeight: s.line * scale, color: muted ? color.inkSoft : color.ink }, style]}
    >
      {children}
    </Text>
  );
}

export function Screen({ children, padded = true }: { children: ReactNode; padded?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ width: "100%", maxWidth: 620, alignSelf: "center", gap: space.lg, paddingTop: space.lg, paddingBottom: insets.bottom + space.xxl * 2, paddingHorizontal: padded ? space.lg : 0 }}>{children}</View>
      </ScrollView>
    </View>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: "urgent" | "warning" | "info" }) {
  const edge = tone === "urgent" ? color.missed : tone === "warning" ? color.late : tone === "info" ? color.brand : undefined;
  return <View style={[{ backgroundColor: color.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: color.line, borderLeftWidth: edge ? 6 : 1, borderLeftColor: edge ?? color.line }, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = "primary",
  loading,
  disabled,
  big,
  hint,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "taken" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  big?: boolean;
  hint?: string;
}) {
  const { scale } = useTextScale();
  const p = {
    primary: { bg: color.brand, fg: color.white, bd: color.brand },
    taken: { bg: color.taken, fg: color.white, bd: color.taken },
    secondary: { bg: color.card, fg: color.ink, bd: color.line },
    ghost: { bg: "transparent", fg: color.brand, bd: "transparent" },
    danger: { bg: color.card, fg: color.missed, bd: color.missedSoft },
  }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      role="button"
      aria-label={label}
      accessibilityHint={hint}
      aria-disabled={!!off} aria-busy={!!loading}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => ({
        minHeight: (big ? 64 : 50) * Math.min(scale, 1.2),
        paddingHorizontal: space.lg,
        borderRadius: radius.md,
        borderWidth: 2,
        backgroundColor: pressed && !off ? (kind === "primary" ? color.brandDeep : kind === "taken" ? "#0F5730" : color.sunken) : p.bg,
        borderColor: p.bd,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        opacity: off ? 0.5 : 1,
      })}
    >
      {loading && <ActivityIndicator color={p.fg} />}
      <Text style={{ color: p.fg, fontFamily: font.bold, fontSize: (big ? 20 : 17) * scale, textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}

/** Status shown three ways at once: symbol, word and colour. */
export function StatusTag({ status, detail }: { status: DoseStatus; detail?: string }) {
  const s = STATUS[status];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: s.bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
      <T v="label" style={{ color: s.fg }}>
        {s.symbol} {s.label}
        {detail ? ` ${detail}` : ""}
      </T>
    </View>
  );
}

export function Field({ label, error, hint, style, ...rest }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  const { scale } = useTextScale();
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <TextInput
        aria-label={label}
        placeholderTextColor={color.inkFaint}
        style={[{ minHeight: 52, borderWidth: 2, borderColor: error ? color.missed : color.line, borderRadius: radius.md, paddingHorizontal: space.md, backgroundColor: color.card, fontFamily: font.regular, fontSize: 17 * scale, color: color.ink }, style]}
        {...rest}
      />
      {error ? (
        <T v="small" style={{ color: color.missed }}>
          {error}
        </T>
      ) : hint ? (
        <T v="small" muted>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Chip({ label, on, onPress, role = "checkbox" }: { label: string; on: boolean; onPress: () => void; role?: "checkbox" | "radio" }) {
  return (
    <Pressable
      role={role}
      aria-checked={on}
      onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: space.md, justifyContent: "center", borderRadius: radius.pill, borderWidth: 2, borderColor: on ? color.brand : color.line, backgroundColor: on ? color.brandSoft : color.card }}
    >
      <T v="label" style={{ color: on ? color.brandDeep : color.ink }}>
        {label}
      </T>
    </Pressable>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "error" | "ok"; title: string; children?: ReactNode }) {
  const bg = tone === "error" ? color.missedSoft : tone === "ok" ? color.takenSoft : color.brandSoft;
  const edge = tone === "error" ? color.missed : tone === "ok" ? color.taken : color.brand;
  return (
    <View role={tone === "error" ? "alert" : undefined} style={{ backgroundColor: bg, borderLeftWidth: 5, borderLeftColor: edge, borderRadius: radius.sm, padding: space.md }}>
      <T v="bodyBold">{title}</T>
      {children ? <T v="small">{children}</T> : null}
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xxl, backgroundColor: color.bg }}>
      <ActivityIndicator color={color.brand} size="large" />
    </View>
  );
}
