import type { Metadata } from "next";
import Link from "next/link";
import { Pill } from "@/components/Pill";
import { RefillForm, StopMedicine } from "@/components/RefillForm";
import { Card, Notice, btn } from "@/components/ui";
import { Week } from "@/components/Week";
import { amount, dateLabel, scheduleWords } from "@/lib/format";
import { requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "Medicine" };

export default async function MedicinePage({ params }: PageProps<"/medicines/[id]">) {
  const { id } = await params;
  const me = await requireCtx();
  const m = (await service().medicines(me)).find((x) => x.id === id);
  if (!m)
    return (
      <div className="mx-auto grid max-w-2xl gap-4">
        <Notice title="This medicine isn't current any more">It may have been stopped, or replaced by a new schedule.</Notice>
        <Link href="/medicines" className="font-bold text-brand underline underline-offset-4">
          Back to medicines
        </Link>
      </div>
    );
  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <Link href="/medicines" className="justify-self-start font-bold text-brand underline-offset-4 hover:underline">
        ← Medicines
      </Link>
      <header className="flex items-center gap-5">
        <Pill look={m.pill} size={80} label={`${m.pill.shape} ${m.form}`} />
        <div>
          <h1 className="text-[1.85rem] font-extrabold leading-tight">{m.name}</h1>
          <p className="text-ink-soft">
            {m.strength}
            {m.purpose ? `, ${m.purpose}` : ""}
          </p>
        </div>
      </header>
      {m.critical && (
        <Notice tone="error" title="Critical medicine">
          Missing a dose of this one matters. Everyone in the circle sees an urgent alert if it isn&apos;t marked.
        </Notice>
      )}
      <Card className="grid gap-2">
        <h2 className="text-[1.2rem] font-extrabold">How to take it</h2>
        <p>
          {amount(m.unitsPerDose, m.form)}. {scheduleWords(m.schedule)}.
        </p>
        {m.instructions ? <p className="text-ink-soft">{m.instructions}</p> : null}
        {m.endDate && <p className="text-ink-soft">Course ends {dateLabel(m.endDate)}.</p>}
        <h3 className="mt-2 font-bold">If a dose is missed</h3>
        <p className="text-ink-soft">{m.missedDoseNote}</p>
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-[1.2rem] font-extrabold">This week</h2>
        <Week week={m.week} />
        <p className="text-[0.9rem] text-ink-soft">
          {m.adherence == null ? "No doses due yet." : `${Math.round(m.adherence * 100)}% of doses taken.`} Filled circles were taken; red squares with “!” weren&apos;t.
        </p>
      </Card>
      <Card className="grid gap-3" id="stock">
        <h2 className="text-[1.2rem] font-extrabold">Stock</h2>
        <p className={m.needsRefill ? "font-bold text-late" : ""}>
          {m.stock} {m.form}s left{m.daysOfStock != null ? `, enough for about ${m.daysOfStock} day${m.daysOfStock === 1 ? "" : "s"}` : ""}.
        </p>
        {me.role !== "patient" && <RefillForm medicineId={m.id} />}
      </Card>
      {me.role === "caregiver" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href={`/medicines/${m.id}/edit`} className={btn("secondary")}>
            Change dose or schedule
          </Link>
          <StopMedicine medicineId={m.id} name={m.name} />
        </div>
      )}
    </div>
  );
}
