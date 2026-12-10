import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MedicineForm } from "@/components/MedicineForm";
import { PageHeader } from "@/components/ui";
import { requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "Add a medicine" };

export default async function NewMedicine() {
  const me = await requireCtx();
  if (me.role !== "caregiver") redirect("/medicines");
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <Link href="/medicines" className="justify-self-start font-bold text-brand underline-offset-4 hover:underline">
        ← Medicines
      </Link>
      <PageHeader title="Add a medicine">Copy it from the strip or the prescription. Only caregivers can do this.</PageHeader>
      <MedicineForm today={service().localNow(me).date} />
    </div>
  );
}
