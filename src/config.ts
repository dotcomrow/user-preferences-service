import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL: z.string().default("false").transform((value) => value.toLowerCase() === "true"),
  OIDC_ISSUERS: z.string().min(1),
  OIDC_AUDIENCES: z.string().default(""),
  OPENAPI_SERVER_URL: z.string().default("/preferences")
});

export type ServiceConfig = ReturnType<typeof loadConfig>;

export function loadConfig(environment: NodeJS.ProcessEnv = process.env) {
  const parsed = schema.parse(environment);
  return {
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    databaseSsl: parsed.DATABASE_SSL,
    oidcIssuers: parsed.OIDC_ISSUERS.split(",").map((value) => value.trim().replace(/\/$/, "")).filter(Boolean),
    oidcAudiences: parsed.OIDC_AUDIENCES.split(",").map((value) => value.trim()).filter(Boolean),
    openApiServerUrl: parsed.OPENAPI_SERVER_URL
  };
}
