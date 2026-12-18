import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";
import { env } from "../config/env.js";
const { Pool } = pg;
let _pool = null;
let _db = null;
function getPool() {
    if (_pool)
        return _pool;
    // Neon: use the pooled connection string (-pooler host) in DATABASE_URL.
    // SSL is required by Neon.
    _pool = new Pool({
        connectionString: env().DATABASE_URL,
        ssl: { rejectUnauthorized: false },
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