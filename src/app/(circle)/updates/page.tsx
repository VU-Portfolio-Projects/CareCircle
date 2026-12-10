import type { Metadata } from "next";
import { PageHeader, cx } from "@/components/ui";
import { ago } from "@/lib/format";
import { requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "Updates" };

const MARK: Record<string, { c: string; s: string; word: string }> = {
  dose_taken: { c: "bg-taken text-taken-ink", s: "✓", word: "Dose taken" },
  dose_skipped: { c: "bg-sunken text-ink-soft", s: "–", word: "Dose skipped" },
  dose_undone: { c: "bg-sunken text-ink-soft", s: "↺", word: "Undone" },
  refill: { c: "bg-brand text-brand-ink", s: "+", word: "Refill" },
  companion: { c: "bg-brand text-brand-ink", s: "→", word: "Visit" },
};

export default async function UpdatesPage() {
  const me = await requireCtx();
  const svc = service();
  const items = await svc.activity(me);
  const now = svc.clock(me);
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <PageHeader title="Updates">Everything anyone in the circle has done, newest first.</PageHeader>
      <ol className="divide-y divide-line rounded-3xl border border-line bg-surface shadow-card">
        {items.map((i) => {
          const m = MARK[i.kind] ?? { c: "bg-brand text-brand-ink", s: "•", word: "Change" };
          return (
            <li key={i.id} className="flex gap-4 p-4">
              <span className={cx("grid size-9 shrink-0 place-items-center rounded-full font-bold", m.c)} aria-hidden>
                {m.s}
              </span>
              <div>
                <p>
                  <span className="sr-only">{m.word}: </span>
                  {i.text}
                </p>
                <p className="text-[0.88rem] text-ink-soft">
                  <time dateTime={i.at}>{ago(i.at, now)}</time>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
