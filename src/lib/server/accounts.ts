import { checkPassword } from "./auth";
import { one, type Db } from "./db";
import type { SeedRole } from "./seed";
import { HttpError, type Ctx } from "./service";

/** Email and password sign-in. Returns the user id. */
export async function login(db: Db, email: string, password: string): Promise<string> {
  const e = email.trim().toLowerCase();
  if (!e || !password) throw new HttpError(400, "invalid_request", "Enter your email and password.");
  const u = await one<{ id: string; password_hash: string }>(db, "SELECT id, password_hash FROM users WHERE lower(email) = $1", [e]);
  if (!u || !checkPassword(password, u.password_hash)) throw new HttpError(401, "invalid_credentials", "That email and password don't match.");
  return u.id;
}

/** Inside a demo circle, the person with the given role (to switch to without signing in again). */
export async function demoMember(db: Db, me: Ctx, role: SeedRole): Promise<string> {
  if (!me.isDemo) throw new HttpError(403, "forbidden", "Switching people only works in a demo circle.");
  const u = await one<{ id: string }>(db, "SELECT id FROM users WHERE circle_id = $1 AND role = $2 ORDER BY name LIMIT 1", [me.circleId, role]);
  if (!u) throw new HttpError(404, "not_found", "Nobody in this circle has that role.");
  return u.id;
}
