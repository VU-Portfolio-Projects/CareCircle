"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { demoMember, login } from "@/lib/server/accounts";
import { getPool } from "@/lib/server/db";
import { cleanupDemoCircles, createDemoCircle, isSeedRole } from "@/lib/server/demo";
import { HttpError } from "@/lib/server/service";
import { demoHourlyLimit, endSession, now, requireCtx, service, setLargeText, startSession } from "@/lib/server/session";

/*
 * Every change goes through a Server Action. Each one reads the signed-in
 * person from the session cookie and the service enforces roles, so the
 * buttons the UI hides are also refused on the server.
 */

export type FormState = { error?: string; ok?: string; field?: string } | null;

/** Runs a service call and turns expected errors into a message for the form. */
async function attempt(fn: () => Promise<unknown>): Promise<FormState> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message, field: (e.detail as { field?: string } | undefined)?.field };
    throw e;
  }
}

// ---- signing in ---------------------------------------------------------------

export async function startDemo(_: FormState, formData: FormData): Promise<FormState> {
  const role = formData.get("role");
  if (!isSeedRole(role)) return { error: "Pick who to try it as." };
  let userId: string;
  try {
    const circle = await createDemoCircle(getPool(), now(), demoHourlyLimit());
    userId = circle.users[role].id;
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message };
    throw e;
  }
  await startSession(userId);
  // Old demo circles are cleared as new ones are made, after the response is sent.
  after(() => cleanupDemoCircles(getPool()).then(() => undefined));
  redirect("/today");
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  let userId: string;
  try {
    userId = await login(getPool(), String(formData.get("email") ?? ""), String(formData.get("password") ?? ""));
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message };
    throw e;
  }
  await startSession(userId);
  redirect("/today");
}

export async function signOut() {
  await endSession();
  redirect("/");
}

export async function switchPerson(formData: FormData) {
  const role = formData.get("role");
  const me = await requireCtx();
  if (!isSeedRole(role)) return;
  await startSession(await demoMember(getPool(), me, role));
  redirect("/today");
}

export async function setTextSize(formData: FormData) {
  await setLargeText(formData.get("large") === "1");
  refresh();
}

// ---- doses --------------------------------------------------------------------

export type DoseState =
  | null
  | { status: "done"; kind: "taken" | "skipped"; doseIds: string[]; label: string; at: number }
  | { status: "undone"; at: number }
  | { status: "confirm"; doseIds: string[]; message: string }
  | { status: "error"; message: string };

export async function markTaken(_: DoseState, formData: FormData): Promise<DoseState> {
  const me = await requireCtx();
  const ids = formData.getAll("dose").map(String).filter(Boolean);
  const confirmEarly = formData.get("confirmEarly") === "1";
  const label = String(formData.get("label") ?? "");
  const done: string[] = [];
  try {
    for (const id of ids) {
      await service().markTaken(me, id, { confirmEarly });
      done.push(id);
    }
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    if (done.length) refresh();
    if (e.code === "too_early" && !done.length) return { status: "confirm", doseIds: ids, message: e.message };
    return { status: "error", message: e.message };
  }
  refresh();
  return { status: "done", kind: "taken", doseIds: done, label, at: Date.now() };
}

export async function markSkipped(_: DoseState, formData: FormData): Promise<DoseState> {
  const me = await requireCtx();
  const id = String(formData.get("dose") ?? "");
  const choice = String(formData.get("reason") ?? "");
  const reason = choice === "other" ? String(formData.get("other") ?? "") : choice;
  try {
    await service().markSkipped(me, id, reason);
  } catch (e) {
    if (e instanceof HttpError) return { status: "error", message: e.message };
    throw e;
  }
  refresh();
  return { status: "done", kind: "skipped", doseIds: [id], label: String(formData.get("label") ?? ""), at: Date.now() };
}

export async function undoDoses(_: DoseState, formData: FormData): Promise<DoseState> {
  const me = await requireCtx();
  try {
    for (const id of formData.getAll("dose").map(String)) await service().undo(me, id);
  } catch (e) {
    if (e instanceof HttpError) return { status: "error", message: e.message };
    throw e;
  }
  refresh();
  return { status: "undone", at: Date.now() };
}

// ---- medicines ----------------------------------------------------------------

export async function recordRefill(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireCtx();
  const units = Number(formData.get("units"));
  const r = await attempt(() => service().refill(me, String(formData.get("medicine")), Number.isFinite(units) ? units : 0));
  if (r) return r;
  refresh();
  return { ok: `Added ${units}. Everyone can see the new count.` };
}

export async function stopMedicine(formData: FormData) {
  const me = await requireCtx();
  await service().stopMedicine(me, String(formData.get("medicine")));
  redirect("/medicines");
}

/** Add or change a medicine. The form sends the whole medicine as JSON. */
export async function saveMedicine(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireCtx();
  const edit = String(formData.get("edit") ?? "");
  let input: unknown;
  try {
    input = JSON.parse(String(formData.get("medicine") ?? "{}"));
  } catch {
    return { error: "Check the medicine details." };
  }
  let id = "";
  const r = await attempt(async () => {
    id = (edit ? await service().updateMedicine(me, edit, input) : await service().addMedicine(me, input)).id;
  });
  if (r) return r;
  redirect(`/medicines/${id}`);
}

// ---- visits -------------------------------------------------------------------

export async function addVisit(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireCtx();
  const f = (k: string) => String(formData.get(k) ?? "");
  const r = await attempt(() => service().addAppointment(me, { title: f("title"), withWhom: f("withWhom"), place: f("place"), date: f("date"), time: f("time"), notes: f("notes") }));
  if (r) return r;
  refresh();
  return { ok: "Visit added. The family can see it now." };
}

export async function setCompanion(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireCtx();
  const going = formData.get("going") === "1";
  const r = await attempt(() => service().setCompanion(me, String(formData.get("appointment")), going));
  if (r) return r;
  refresh();
  return { ok: going ? "Thanks. Everyone can see you're going." : "Done. The family will see nobody is going yet." };
}
