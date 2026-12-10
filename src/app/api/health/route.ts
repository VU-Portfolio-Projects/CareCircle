import { NextResponse } from "next/server";
import { getPool } from "@/lib/server/db";

/** Liveness check that also proves the database answers. */
export async function GET() {
  await getPool().query("SELECT 1");
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
