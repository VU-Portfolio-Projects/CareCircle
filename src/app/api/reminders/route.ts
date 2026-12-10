import { NextResponse } from "next/server";
import { slots } from "@/lib/format";
import { currentCtx, service } from "@/lib/server/session";

/** Today's dose times still to come, for the in-app reminders. Times are in the circle's own clock. */
export async function GET() {
  const me = await currentCtx();
  if (!me) return NextResponse.json({ error: { code: "unauthenticated" } }, { status: 401 });
  const t = await service().today(me);
  const pending = t.doses.filter((d) => d.status === "upcoming" || d.status === "due");
  return NextResponse.json(
    { nowMinute: t.nowMinute, slots: slots(pending).map((s) => ({ minute: s.minute, names: s.items.map((d) => d.medicine.name) })) },
    { headers: { "cache-control": "no-store" } },
  );
}
