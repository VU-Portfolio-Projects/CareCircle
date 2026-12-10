import type { Metadata } from "next";
import Link from "next/link";
import { Pill } from "@/components/Pill";
import { PageHeader, btn } from "@/components/ui";
import { Week } from "@/components/Week";
import { scheduleWords } from "@/lib/format";
import { requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "Medicines" };

export default async function MedicinesPage() {
  const me = await requireCtx();
  const meds = await service().medicines(me);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Medicines">
          {meds.length} current. Open one for details and refills.
        </PageHeader>
        {me.role === "caregiver" && (
          <Link href="/medicines/new" className={btn("primary")}>
            Add a medicine
          </Link>
        )}
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {meds.map((m) => (
          <li key={m.id}>
            <Link
              href={`/medicines/${m.id}`}
              className={`grid h-full gap-3 rounded-3xl border bg-surface p-5 shadow-card transition-colors hover:border-brand ${m.needsRefill ? "border-late border-l-[6px]" : "border-line"}`}
            >
              <span className="flex items-center gap-4">
                <Pill look={m.pill} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[1.15rem] font-extrabold">
                    {m.name} <span className="font-normal text-ink-soft">{m.strength}</span>
                  </span>
                  <span className="block text-[0.92rem] text-ink-soft">{m.purpose}</span>
                </span>
                {m.critical && <span className="rounded-full bg-missed-soft px-2.5 py-0.5 text-[0.8rem] font-bold text-missed">Critical</span>}
              </span>
              <span className="text-[0.92rem]">{scheduleWords(m.schedule)}</span>
              <Week week={m.week} />
              <span className="flex flex-wrap justify-between gap-2 text-[0.9rem]">
                <span className={m.needsRefill ? "font-bold text-late" : "text-ink-soft"}>
                  {m.daysOfStock == null
                    ? ""
                    : m.needsRefill
                      ? `Runs out in ${m.daysOfStock} day${m.daysOfStock === 1 ? "" : "s"}: ${m.stock} left`
                      : `${m.stock} left, about ${m.daysOfStock} days`}
                  {m.endDate ? ". Course ends soon" : ""}
                </span>
                <span className="text-ink-soft">{m.adherence == null ? "" : `${Math.round(m.adherence * 100)}% taken this week`}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {me.role !== "caregiver" && <p className="text-[0.9rem] text-ink-soft">Only caregivers can add or change medicines.</p>}
    </div>
  );
}
