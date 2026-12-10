import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MedicineForm } from "@/components/MedicineForm";
import { PageHeader } from "@/components/ui";
import { requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "Change a medicine" };

export default async function EditMedicine({ params }: PageProps<"/medicines/[id]/edit">) {
  const { id } = await params;
  const me = await requireCtx();
  if (me.role !== "caregiver") redirect(`/medicines/${id}`);
  const svc = service();
  const m = (await svc.medicines(me)).find((x) => x.id === id);
  if (!m) redirect("/medicines");
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <Link href={`/medicines/${id}`} className="justify-self-start font-bold text-brand underline-offset-4 hover:underline">
        ← {m.name}
      </Link>
      <PageHeader title={`Change ${m.name}`} />
      <MedicineForm original={m} today={svc.localNow(me).date} />
    </div>
  );
}
