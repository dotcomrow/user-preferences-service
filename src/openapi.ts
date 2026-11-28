export function buildOpenApiSpec(serverUrl: string) {
  const errorSchema = {
    type: "object",
    required: ["error"],
    properties: { error: { type: "string" } },
    additionalProperties: false
  } as const;
  const preferencesSchema = {
    type: "object",
    additionalProperties: true,
    description: "The authenticated user's complete preferences object."
  } as const;
  return {
    openapi: "3.1.0",
    info: {
      title: "Suncoast User Preferences API",
      version: "0.1.0",
      description: "Durable, user-owned application preferences identified by suncoast_identity_id."
    },
    servers: [{ url: serverUrl }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" }
      },
      schemas: {
        Preferences: preferencesSchema,
        PreferenceUpdate: {
          type: "object",
          required: ["path", "value"],
          additionalProperties: false,
          properties: {
            path: {
              type: "string",
              pattern: "^/",
              example: "/appearance/theme",
              description: "RFC 6901 JSON Pointer to the preference being set."
            },
            value: { description: "Any JSON value, including null." }
          }
        },
        Error: errorSchema
      }
    },
    paths: {
      "/healthz": {
        get: {
          operationId: "preferencesHealthCheck",
          security: [],
          responses: { "200": { description: "Process is alive" } }
        }
      },
      "/readyz": {
        get: {
          operationId: "preferencesReadinessCheck",
          security: [],
          responses: {
            "200": { description: "Database schema is ready" },
            "503": { description: "Database is unavailable" }
          }
        }
      },
      "/v1/preferences": {
        get: {
          operationId: "getUserPreferences",
          summary: "Return the authenticated user's complete preferences object",
          responses: {
            "200": {
              description: "Preferences, or an empty object when the authenticated user has not saved any preferences yet",
              content: { "application/json": { schema: preferencesSchema } }
            }
          }
        },
        post: {
          operationId: "createUserPreferences",
          summary: "Create the authenticated user's preferences object if it does not exist",
          requestBody: {
            required: true,
            content: { "application/json": { schema: preferencesSchema } }
          },
          responses: {
            "201": { description: "Created", content: { "application/json": { schema: preferencesSchema } } },
            "409": { description: "Preferences already exist", content: { "application/json": { schema: errorSchema } } }
          }
        },
        put: {
          operationId: "setUserPreference",
          summary: "Atomically set one top-level or nested preference",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/PreferenceUpdate" } } }
          },
          responses: {
            "200": { description: "Updated preferences", content: { "application/json": { schema: preferencesSchema } } },
            "404": { description: "Preferences do not exist", content: { "application/json": { schema: errorSchema } } }
          }
        },
        delete: {
          operationId: "deleteUserPreference",
          summary: "Delete a preference path or the entire preferences entry",
          parameters: [{
            name: "path",
            in: "query",
            required: false,
            schema: { type: "string", pattern: "^/" },
            description: "RFC 6901 JSON Pointer. Omit to delete the complete entry."
          }],
          responses: {
            "200": { description: "Preference deleted; remaining preferences returned", content: { "application/json": { schema: preferencesSchema } } },
            "204": { description: "Complete preferences entry deleted" },
            "404": { description: "Entry or path does not exist", content: { "application/json": { schema: errorSchema } } }
          }
        }
      }
    }
  } as const;
}
