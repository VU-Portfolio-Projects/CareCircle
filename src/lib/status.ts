import type { DoseStatus } from "@/lib/domain/schedule";

/** Each status has a colour, a symbol and a word, so nobody has to rely on colour. */
export const STATUS: Record<DoseStatus, { label: string; symbol: string; fg: string; bg: string; solid: string }> = {
  upcoming: { label: "Later", symbol: "○", fg: "text-ink-soft", bg: "bg-sunken", solid: "bg-surface border-line-strong text-ink-soft" },
  due: { label: "Due now", symbol: "●", fg: "text-due", bg: "bg-due-soft", solid: "bg-due border-due text-surface" },
  taken: { label: "Taken", symbol: "✓", fg: "text-taken", bg: "bg-taken-soft", solid: "bg-taken border-taken text-taken-ink" },
  taken_late: { label: "Taken late", symbol: "✓", fg: "text-late", bg: "bg-late-soft", solid: "bg-late border-late text-surface" },
  skipped: { label: "Skipped", symbol: "–", fg: "text-ink-soft", bg: "bg-sunken", solid: "bg-sunken border-line-strong text-ink-soft" },
  missed: { label: "Not taken", symbol: "!", fg: "text-missed", bg: "bg-missed-soft", solid: "bg-missed border-missed text-surface" },
};
