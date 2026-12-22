import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";
import { env } from "../config/env.js";
const { Pool } = pg;
let _pool = null;
let _db = null;
const TRANSIENT_DB_CODES = new Set([
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "EPIPE",
    "ENOTFOUND",
    "EAI_AGAIN",
    "08000",
    "08001",
    "08003",
    "08004",
    "08006",
    "57P01",
    "57P02",
    "57P03",
    "53300",
]);
function isTransientDbError(err) {
    if (!(err instanceof Error))
        return false;
    const code = err.code ?? "";
    if (TRANSIENT_DB_CODES.has(code))
        return true;
    const msg = err.message.toLowerCase();
    return (msg.includes("connection terminated") ||
        msg.includes("connection timeout") ||
        msg.includes("connection is closed") ||
        msg.includes("server closed the connection") ||
        msg.includes("client has encountered a connection error"));
}
/** Neon requires TLS. Normalise old `sslmode=require` URLs to avoid the
 * pg deprecation warning and to keep certificate verification enabled. */
export function pooledConnectionString(raw) {
    const url = new URL(raw);
    const mode = url.searchParams.get("sslmode");
    if (!mode || mode === "require" || mode === "prefer" || mode === "verify-ca") {
        url.searchParams.set("sslmode", "verify-full");
    }
    return url.toString();
}
/** Retries queries that fail because Neon's pooler closed or timed out an
 * idle connection. Only retries transient connection errors, never SQL errors. */
class ResilientPool extends Pool {
    // pg.Pool.query has several overloads; forward all arguments unchanged.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async query(...args) {
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                return await Pool.prototype.query.apply(this, args);
            }
            catch (err) {
                if (!isTransientDbError(err) || attempt === 2)
                    throw err;
                await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
            }
        }
    }
}
function getPool() {
    if (_pool)
        return _pool;
    // Neon: use the pooled connection string (-pooler host) in DATABASE_URL.
    // TLS with full certificate verification is enforced above.
    _pool = new ResilientPool({
        connectionString: pooledConnectionString(env().DATABASE_URL),
        max: env().DB_POOL_MAX,
        idleTimeoutMillis: 15_000,
        connectionTimeoutMillis: 20_000,
        maxUses: 50,
    });
    _pool.on("error", (err) => {
        console.error(`[db] unexpected pool error (${err.code ?? "unknown"}): ${err.message}`);
    });
    return _pool;
}
export function db() {
    if (_db)
        return _db;
    _db = drizzle(getPool(), { schema });
    return _db;
}
export async function pingDb() {
    const pool = getPool();
    await pool.query("select 1");
}
export async function closeDb() {
    if (_pool) {
        await _pool.end();
        _pool = null;
        _db = null;
    }
}
//# sourceMappingURL=index.js.map