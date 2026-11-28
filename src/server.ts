import { createApp } from "./app.js";
import { createAuthenticate } from "./auth.js";
import { loadConfig } from "./config.js";
import { createPool } from "./db.js";
import { buildOpenApiSpec } from "./openapi.js";
import { PostgresPreferencesStore } from "./store.js";

const config = loadConfig();
const pool = createPool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl
});
const store = new PostgresPreferencesStore(pool);
const app = createApp({
  store,
  authenticate: createAuthenticate({ issuers: config.oidcIssuers, audiences: config.oidcAudiences }),
  openApiSpec: buildOpenApiSpec(config.openApiServerUrl)
});

const server = app.listen(config.port, () => {
  console.info(`[user-preferences-service] listening on ${config.port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.info(`[user-preferences-service] received ${signal}`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
