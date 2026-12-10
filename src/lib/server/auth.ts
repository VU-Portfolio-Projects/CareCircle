import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${scryptSync(pw, salt, 32).toString("base64url")}`;
}

export function checkPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(".");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, "base64url"), expected.length), expected);
}
