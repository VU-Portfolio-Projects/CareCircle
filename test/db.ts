import { createPool } from "@/lib/server/db";

/** Tests run against a real Postgres (the local Docker one), never Neon. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:local@127.0.0.1:5444/carecircle_test";
if (/neon\.tech|vercel/i.test(TEST_DATABASE_URL)) throw new Error("Refusing to run tests against a hosted database.");

export const testPool = () => createPool(TEST_DATABASE_URL, 8);
