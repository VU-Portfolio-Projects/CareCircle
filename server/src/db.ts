import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

export type Db = pg.Pool;
/** Anything that can run a query: the pool, or a client inside a transaction. */
export type Q = Pick<pg.Pool, "query"> | pg.PoolClient;
export type Row = Record<string, unknown>;

// Postgres `date`-like columns are stored as text; keep numeric types as JS numbers.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));

/**
 * One small pool per process. On Vercel, Fluid Compute reuses the instance
 * across requests, so the pool is created once per instance and kept small.
 */
export function createPool(connectionString: string, max = 5): Db {
  return new pg.Pool({ connectionString, max, idleTimeoutMillis: 10_000 });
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

// server/migrations, whether this runs from src/ (tsx) or dist/src/ (compiled).
const migrationsDir = () => ["../migrations/", "../../migrations/"].map((p) => fileURLToPath(new URL(p, import.meta.url))).find((d) => existsSync(d))!;

/**
 * Applies the SQL files in migrations/ in name order, each once, inside a
 * transaction. An advisory lock keeps two runs from racing.
 */
export async function migrate(db: Db, log: (s: string) => void = () => {}): Promise<string[]> {
  const dir = migrationsDir();
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  return tx(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(4600)");
    await c.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await all<{ name: string }>(c, "SELECT name FROM schema_migrations")).map((r) => r.name));
    const applied: string[] = [];
    for (const f of files) {
      if (done.has(f)) continue;
      await c.query(await readFile(dir + f, "utf8"));
      await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
      applied.push(f);
      log(`applied ${f}`);
    }
    return applied;
  });
}
