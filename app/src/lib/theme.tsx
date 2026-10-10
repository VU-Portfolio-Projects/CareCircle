import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { DoseStatus } from "./api";

/**
 * Atkinson Hyperlegible was designed by the Braille Institute for readers with
 * low vision: letters that are easy to confuse (I/l/1, O/0, rn/m) are drawn
 * to look different. That's the whole reason it's here.
 */
export const font = { regular: "AtkinsonHyperlegible_400Regular", bold: "AtkinsonHyperlegible_700Bold" } as const;

export const color = {
  bg: "#F2F3F6",
  card: "#FFFFFF",
  sunken: "#E6E8EE",
  line: "#D5D8E0",
  ink: "#15131C",
  inkSoft: "#47445A",
  inkFaint: "#6E6B80",
  brand: "#4B2A7B",
  brandDeep: "#35195C",
  brandSoft: "#ECE5F7",
  taken: "#15703F",
  takenSoft: "#DBF1E3",
  missed: "#B42318",
  missedSoft: "#FCE3DF",
  late: "#8A5300",
  lateSoft: "#FCEFD2",
  due: "#1F48C2",
  dueSoft: "#E1E8FB",
  white: "#FFFFFF",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

/** Each status has a colour, a symbol and a word, so no one has to rely on colour. */
export const STATUS: Record<DoseStatus, { label: string; fg: string; bg: string; symbol: string }> = {
  upcoming: { label: "Later", fg: color.inkSoft, bg: color.sunken, symbol: "○" },
  due: { label: "Due now", fg: color.due, bg: color.dueSoft, symbol: "●" },
  taken: { label: "Taken", fg: color.taken, bg: color.takenSoft, symbol: "✓" },
  taken_late: { label: "Taken late", fg: color.late, bg: color.lateSoft, symbol: "✓" },
  skipped: { label: "Skipped", fg: color.inkSoft, bg: color.sunken, symbol: "–" },
  missed: { label: "Not taken", fg: color.missed, bg: color.missedSoft, symbol: "!" },
};

// ---- Text size ---------------------------------------------------------------

const SCALE_KEY = "carecircle.largeText";
interface ScaleCtx {
  large: boolean;
  scale: number;
  setLarge: (v: boolean) => void;
}
const Ctx = createContext<ScaleCtx>({ large: false, scale: 1, setLarge: () => {} });

/**
 * "Larger text" multiplies every size in the app by 1.3, on top of the
 * phone's own text size setting. It defaults to on for the person being
 * cared for.
 */
export function TextScaleProvider({ children, defaultLarge }: { children: ReactNode; defaultLarge: boolean }) {
  const [large, setLargeState] = useState(defaultLarge);
  useEffect(() => {
    AsyncStorage.getItem(SCALE_KEY)
      .then((v) => v != null && setLargeState(v === "1"))
      .catch(() => {});
  }, []);
  const setLarge = (v: boolean) => {
    setLargeState(v);
    AsyncStorage.setItem(SCALE_KEY, v ? "1" : "0").catch(() => {});
  };
  return <Ctx.Provider value={{ large, scale: large ? 1.3 : 1, setLarge }}>{children}</Ctx.Provider>;
}

export const useTextScale = () => useContext(Ctx);
