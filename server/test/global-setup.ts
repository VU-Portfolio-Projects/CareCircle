import { migrate } from "../src/db.js";
import { testPool } from "./db.js";

// A clean schema for every run, built from the same migrations production uses.
export default async function setup() {
  const db = testPool();
  await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate(db);
  await db.end();
}
