import pg from "pg";

const { Pool } = pg;

export function createPool(options: { connectionString: string; ssl: boolean; applicationName?: string }) {
  const pool = new Pool({
    connectionString: options.connectionString,
    ssl: options.ssl ? { rejectUnauthorized: false } : undefined,
    max: 20,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
    application_name: options.applicationName ?? "user-preferences-service"
  });
  pool.on("error", (error) => {
    console.error("[user-preferences-service] idle PostgreSQL client error", error.message);
  });
  return pool;
}
