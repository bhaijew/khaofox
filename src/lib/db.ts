import { Pool, type QueryResult, type QueryResultRow } from "pg";

const globalForPg = globalThis as unknown as {
  pgPool: Pool | undefined;
};

function resolveSslConfig(
  connectionString: string
): boolean | { rejectUnauthorized: boolean } {
  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable")) {
    return false;
  }
  if (lower.includes("sslmode=verify-full")) {
    return { rejectUnauthorized: true };
  }
  if (
    lower.includes("sslmode=require") ||
    lower.includes("sslmode=no-verify") ||
    lower.includes("sslmode=prefer") ||
    process.env.NODE_ENV === "production"
  ) {
    // Support self-hosted Coolify PostgreSQL with TLS / self-signed certificates
    return { rejectUnauthorized: false };
  }
  return false;
}

function stripCustomSslParam(connectionString: string): string {
  // pg v8 overrides pool.ssl if sslmode=no-verify/require/prefer is left in the URL
  return connectionString
    .replace(/([?&])sslmode=(?:no-verify|prefer|require)(&?)/i, (_, p1, p2) =>
      p2 ? p1 : ""
    )
    .replace(/[?&]$/, "");
}

function createPool(): Pool {
  const rawConnectionString = process.env.DATABASE_URL;
  if (!rawConnectionString) {
    throw new Error("DATABASE_URL environment variable is not set");
  }
  const connectionString = stripCustomSslParam(rawConnectionString);
  const maxConnections = Number(process.env.PG_POOL_MAX) || 10;

  const pool = new Pool({
    connectionString,
    application_name: "khaofox-web",
    max: maxConnections,
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: 15_000,
    query_timeout: 25_000,
    statement_timeout: 20_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    ssl: resolveSslConfig(rawConnectionString),
  });
  pool.on("error", () => {
    // Evict idle clients dropped by network reset
  });
  return pool;
}

export function getPool(): Pool {
  if (!globalForPg.pgPool) {
    globalForPg.pgPool = createPool();
  }
  return globalForPg.pgPool;
}

/**
 * Execute a parameterized SQL query to prevent SQL injection.
 * Retries once on transient connection timeouts.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: readonly unknown[] = []
): Promise<QueryResult<T>> {
  const pool = getPool();
  try {
    return await pool.query<T>(text, [...params]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("timeout") || msg.includes("Connection terminated")) {
      return await pool.query<T>(text, [...params]);
    }
    throw err;
  }
}
