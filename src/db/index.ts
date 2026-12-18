import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";
import { env } from "../config/env.js";

const { Pool } = pg;

let _pool: pg.Pool | null = null;
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

/** Neon requires TLS. Normalise old `sslmode=require` URLs to avoid the
 * pg deprecation warning and to keep certificate verification enabled. */
export function pooledConnectionString(raw: string): string {
  const url = new URL(raw);
  const mode = url.searchParams.get("sslmode");
  if (!mode || mode === "require" || mode === "prefer" || mode === "verify-ca") {
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.toString();
}

function getPool() {
  if (_pool) return _pool;

  // Neon: use the pooled connection string (-pooler host) in DATABASE_URL.
  // TLS with full certificate verification is enforced above.
  _pool = new Pool({
    connectionString: pooledConnectionString(env().DATABASE_URL),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  _pool.on("error", (err) => {
    console.error("[db] unexpected pool error", err);
  });

  return _pool;
}

export function db() {
  if (_db) return _db;
  _db = drizzle(getPool(), { schema });
  return _db;
}

export async function pingDb(): Promise<void> {
  const pool = getPool();
  await pool.query("select 1");
}

export async function closeDb(): Promise<void> {
  if (_pool) {
    await _pool.end();
    _pool = null;
    _db = null;
  }
}

export type Database = ReturnType<typeof db>;
