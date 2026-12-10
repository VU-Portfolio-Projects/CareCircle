import { migrate } from "@/lib/server/db";
import { testPool } from "./db";

// A clean schema for every run, built from the same migrations production uses.
export default async function setup() {
  const db = testPool();
  await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;");
  await migrate(db);
  await db.end();
}
