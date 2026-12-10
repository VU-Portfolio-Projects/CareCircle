import type { ReactNode } from "react";
import type { DoseStatus } from "@/lib/domain/schedule";
import { STATUS } from "@/lib/status";

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

type Kind = "primary" | "taken" | "secondary" | "quiet" | "danger";
const KIND: Record<Kind, string> = {
  primary: "bg-brand text-brand-ink border-brand hover:bg-brand-deep hover:border-brand-deep",
  taken: "bg-taken text-taken-ink border-taken hover:brightness-110",
  secondary: "bg-surface text-ink border-line-strong hover:bg-sunken",
  quiet: "bg-transparent text-brand border-transparent hover:bg-brand-soft underline-offset-4",
  danger: "bg-surface text-missed border-missed/40 hover:bg-missed-soft",
};

/** Class names for a button. Minimum 48px tall (64px for `big`), which is above the 44px touch target guideline. */
export function btn(kind: Kind = "primary", size: "md" | "big" | "sm" = "md") {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-2xl border-2 px-5 text-center font-bold transition-[background-color,transform,filter] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
    size === "big" ? "min-h-16 text-[1.15rem]" : size === "sm" ? "min-h-11 px-4 text-[0.9rem]" : "min-h-12 text-base",
    KIND[kind],
  );
}

export function Card({ children, className, tone, as: As = "section", ...rest }: { children: ReactNode; className?: string; tone?: "urgent" | "warning" | "info"; as?: "section" | "div" | "article" | "li" } & Record<string, unknown>) {
  const edge = tone === "urgent" ? "border-l-missed" : tone === "warning" ? "border-l-late" : tone === "info" ? "border-l-brand" : "";
  return (
    <As className={cx("rounded-3xl border border-line bg-surface p-5 shadow-card", tone && "border-l-[6px]", edge, className)} {...rest}>
      {children}
    </As>
  );
}

/** Status shown three ways at once: symbol, word and colour. */
export function StatusTag({ status, detail, className }: { status: DoseStatus; detail?: string; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-0.5 text-[0.85rem] font-bold", s.bg, s.fg, className)}>
      <span aria-hidden>{s.symbol}</span>
      {s.label}
      {detail ? ` ${detail}` : ""}
    </span>
  );
}

export function Notice({ tone = "info", title, children, live }: { tone?: "info" | "error" | "ok" | "warning"; title: ReactNode; children?: ReactNode; live?: boolean }) {
  const t = { info: "bg-brand-soft border-brand", error: "bg-missed-soft border-missed", ok: "bg-taken-soft border-taken", warning: "bg-late-soft border-late" }[tone];
  return (
    <div role={live ? (tone === "error" ? "alert" : "status") : undefined} className={cx("rounded-xl border-l-[5px] p-3.5", t)}>
      <p className="font-bold">{title}</p>
      {children ? <div className="mt-0.5 text-[0.92rem] text-ink-soft">{children}</div> : null}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="pt-2">
      {eyebrow ? <p className="text-[0.9rem] font-bold uppercase tracking-wide text-ink-faint">{eyebrow}</p> : null}
      <h1 className="text-[1.85rem] font-extrabold leading-tight tracking-tight text-balance">{title}</h1>
      {children ? <div className="mt-1 text-ink-soft">{children}</div> : null}
    </header>
  );
}

export const inputClass =
  "min-h-12 w-full rounded-xl border-2 border-line-strong bg-surface px-3.5 text-base text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus-visible:outline-3 focus-visible:outline-focus aria-[invalid=true]:border-missed";

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string | null; children: ReactNode; htmlFor: string }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[0.9rem] font-bold text-missed" id={`${htmlFor}-error`}>
          {error}
        </p>
      ) : hint ? (
        <p className="text-[0.9rem] text-ink-soft" id={`${htmlFor}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
