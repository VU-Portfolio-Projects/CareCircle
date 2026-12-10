import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getPool } from "./db";
import { clockFrom, readEnv } from "./env";
import { CareService, HttpError, type Ctx } from "./service";

const SESSION_COOKIE = "cc_session";
const TEXT_COOKIE = "cc_text";
const MAX_AGE = 30 * 24 * 3600;

const env = () => readEnv();
const key = () => new TextEncoder().encode(env().sessionSecret);

let clock: (() => Date) | null = null;
/** The server clock (or the pinned DEMO_NOW clock, locally). */
export const now = () => (clock ??= clockFrom(env().pinnedNow))();

export const service = () => new CareService(getPool(), now);

export async function startSession(userId: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("30d").sign(key());
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: env().production, path: "/", maxAge: MAX_AGE });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(TEXT_COOKIE);
}

/** The signed-in person, or null. Cached for the length of one request. */
export const currentCtx = cache(async (): Promise<Ctx | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let sub: string;
  try {
    sub = String((await jwtVerify(token, key(), { algorithms: ["HS256"] })).payload.sub);
  } catch {
    return null;
  }
  try {
    return await service().me(sub);
  } catch (e) {
    // The person no longer exists: a demo circle past its two days.
    if (e instanceof HttpError && e.statusCode === 401) return null;
    throw e;
  }
});

/** The signed-in person; anyone else goes to the welcome page. */
export async function requireCtx(): Promise<Ctx> {
  const me = await currentCtx();
  if (!me) redirect("/?signedout=1");
  return me;
}

/**
 * "Larger text" is a per-device choice kept in a cookie, so the page is
 * rendered at the right size from the first byte. It defaults to on for the
 * person being cared for.
 */
export async function largeText(me: Ctx | null): Promise<boolean> {
  const v = (await cookies()).get(TEXT_COOKIE)?.value;
  if (v === "large") return true;
  if (v === "normal") return false;
  return me?.role === "patient";
}

export async function setLargeText(on: boolean) {
  (await cookies()).set(TEXT_COOKIE, on ? "large" : "normal", { sameSite: "lax", secure: env().production, path: "/", maxAge: 365 * 24 * 3600 });
}

export const demoHourlyLimit = () => env().demoHourlyLimit;
