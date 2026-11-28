import type pg from "pg";

export type JsonObject = Record<string, unknown>;

export type PreferencesRecord = {
  preferences: JsonObject;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export interface PreferencesStore {
  ready(): Promise<void>;
  get(userId: string): Promise<PreferencesRecord | null>;
  create(userId: string, preferences: JsonObject): Promise<PreferencesRecord | null>;
  set(userId: string, path: string[], value: unknown): Promise<PreferencesRecord | null>;
  deletePath(userId: string, path: string[]): Promise<PreferencesRecord | null>;
  deleteAll(userId: string): Promise<boolean>;
}

type DatabaseRow = {
  preferences: JsonObject;
  version: string | number;
  created_at: Date | string;
  updated_at: Date | string;
};

function toRecord(row: DatabaseRow): PreferencesRecord {
  return {
    preferences: row.preferences,
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

export class PostgresPreferencesStore implements PreferencesStore {
  constructor(private readonly pool: pg.Pool) {}

  async ready(): Promise<void> {
    const result = await this.pool.query<{ table_name: string | null }>(
      "SELECT to_regclass('preferences.user_preferences')::text AS table_name"
    );
    if (result.rows[0]?.table_name !== "preferences.user_preferences") {
      throw new Error("preferences_schema_not_migrated");
    }
  }

  private async withIdentity<T>(userId: string, operation: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('preferences.user_id', $1, true)", [userId]);
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async get(userId: string): Promise<PreferencesRecord | null> {
    return this.withIdentity(userId, async (client) => {
      const result = await client.query<DatabaseRow>(
        `SELECT preferences, version, created_at, updated_at
         FROM preferences.user_preferences WHERE user_id = $1`,
        [userId]
      );
      return result.rows[0] ? toRecord(result.rows[0]) : null;
    });
  }

  async create(userId: string, preferences: JsonObject): Promise<PreferencesRecord | null> {
    return this.withIdentity(userId, async (client) => {
      const result = await client.query<DatabaseRow>(
        `INSERT INTO preferences.user_preferences (user_id, preferences)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (user_id) DO NOTHING
         RETURNING preferences, version, created_at, updated_at`,
        [userId, JSON.stringify(preferences)]
      );
      return result.rows[0] ? toRecord(result.rows[0]) : null;
    });
  }

  async set(userId: string, path: string[], value: unknown): Promise<PreferencesRecord | null> {
    return this.withIdentity(userId, async (client) => {
      const result = await client.query<DatabaseRow>(
        `UPDATE preferences.user_preferences
         SET preferences = preferences.jsonb_set_deep(preferences, $2::text[], $3::jsonb),
             version = version + 1,
             updated_at = now()
         WHERE user_id = $1
         RETURNING preferences, version, created_at, updated_at`,
        [userId, path, JSON.stringify(value)]
      );
      return result.rows[0] ? toRecord(result.rows[0]) : null;
    });
  }

  async deletePath(userId: string, path: string[]): Promise<PreferencesRecord | null> {
    return this.withIdentity(userId, async (client) => {
      const result = await client.query<DatabaseRow>(
        `UPDATE preferences.user_preferences
         SET preferences = preferences #- $2::text[],
             version = version + 1,
             updated_at = now()
         WHERE user_id = $1 AND preferences #> $2::text[] IS NOT NULL
         RETURNING preferences, version, created_at, updated_at`,
        [userId, path]
      );
      return result.rows[0] ? toRecord(result.rows[0]) : null;
    });
  }

  async deleteAll(userId: string): Promise<boolean> {
    return this.withIdentity(userId, async (client) => {
      const result = await client.query("DELETE FROM preferences.user_preferences WHERE user_id = $1", [userId]);
      return result.rowCount === 1;
    });
  }
}
