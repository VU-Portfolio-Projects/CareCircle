import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate as drizzleMigrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "@/db/schema";

export type Db = pg.Pool;
/** Anything that can run a query: the pool, or a client inside a transaction. */
export type Q = Pick<pg.Pool, "query"> | pg.PoolClient;
export type Row = Record<string, unknown>;

pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));

/** A small pool. On Vercel, Fluid Compute reuses the instance across requests, and attachDatabasePool closes idle clients cleanly. */
export function createPool(connectionString: string, max = 5): Db {
  const pool = new pg.Pool({ connectionString, max, idleTimeoutMillis: 10_000 });
  attachDatabasePool(pool);
  return pool;
}

const g = globalThis as unknown as { __carecirclePool?: Db };

/** The app's one pool, created on first use (and kept across hot reloads in development). */
export function getPool(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL to a Postgres connection string.");
  return (g.__carecirclePool ??= createPool(url));
}

export const drizzleFor = (pool: Db) => drizzle(pool, { schema });

/** Applies the migrations in drizzle/. Used by tests and the local seed script; production runs `npm run db:migrate`. */
export async function migrate(pool: Db) {
  await drizzleMigrate(drizzleFor(pool), { migrationsFolder: "drizzle" });
}

export async function all<T = Row>(q: Q, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await q.query(sql, params)).rows as T[];
}
export async function one<T = Row>(q: Q, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q.query(sql, params)).rows[0] as T | undefined;
}

export async function tx<T>(db: Db, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
