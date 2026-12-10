// `npm run db:seed`: migrates the local database and adds the shared demo
// circle with fixed logins (priya@carecircle.app / carecircle), for local
// development. Production doesn't need it: visitors get their own demo circle.
import { createPool, migrate } from "../src/lib/server/db";
import { seedShared } from "../src/lib/server/seed";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (see .env.example).");
if (/neon\.tech/.test(url)) throw new Error("Refusing to seed a hosted database from this script.");
const db = createPool(url, 1);
await migrate(db);
console.log((await seedShared(db)) ? "Seeded. Sign in as priya@carecircle.app / carecircle" : "Demo data already present.");
await db.end();
