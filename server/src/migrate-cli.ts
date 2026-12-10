import { createPool, migrate } from "./db.js";

// `npm run db:migrate`: applies pending migrations to DATABASE_URL. Never run from the build.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL first.");
  process.exit(1);
}
const db = createPool(url, 1);
const applied = await migrate(db, console.log);
console.log(applied.length ? `Applied ${applied.length} migration(s).` : "Database is up to date.");
await db.end();
