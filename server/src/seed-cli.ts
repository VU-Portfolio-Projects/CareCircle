import { openDb } from "./db.js";
import { seed } from "./seed.js";

const db = openDb(process.env.DATABASE_PATH ?? "carecircle.db");
console.log(seed(db) ? "Seeded. Sign in as priya@carecircle.app / carecircle" : "Demo data already present.");
