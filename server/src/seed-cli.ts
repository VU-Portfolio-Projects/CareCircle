import { createPool, migrate } from "./db.js";
import { seedShared } from "./seed.js";

// `npm run db:seed`: the shared demo circle with fixed logins, for local development.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL first.");
  process.exit(1);
}
const db = createPool(url, 1);
await migrate(db);
console.log((await seedShared(db)) ? "Seeded. Sign in as priya@carecircle.app / carecircle" : "Demo data already present.");
await db.end();
