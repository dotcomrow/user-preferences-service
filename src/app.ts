import { randomUUID } from "node:crypto";
import express, { type ErrorRequestHandler, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import helmet from "helmet";
import { ZodError, z } from "zod";
import { parseJsonPointer } from "./pointer.js";
import type { JsonObject, PreferencesRecord, PreferencesStore } from "./store.js";

const preferenceObject = z.record(z.string(), z.unknown());
const updateInput = z.object({ path: z.string().min(1), value: z.unknown() }).strict();

function sendPreferences(res: Response, record: PreferencesRecord, status = 200): void {
  res.setHeader("ETag", `W/\"${record.version}\"`);
  res.setHeader("X-Preferences-Version", String(record.version));
  res.status(status).json(record.preferences);
}

function identityUserId(req: Request): string {
  if (!req.identity?.userId) {
    throw Object.assign(new Error("authenticated_identity_required"), { statusCode: 401 });
  }
  return req.identity.userId;
}

function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  const requestId = req.header("x-request-id")?.trim() || randomUUID();
  res.setHeader("x-request-id", requestId);
  res.on("finish", () => {
    console.info("[user-preferences-service] request", JSON.stringify({
      request_id: requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration_ms: Date.now() - startedAt
    }));
  });
  next();
}

export function createApp(options: {
  store: PreferencesStore;
  authenticate: RequestHandler;
  openApiSpec: unknown;
}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json({ limit: "64kb", strict: true }));
  app.use(requestLogger);

  app.get("/healthz", (_req, res) => res.json({ ok: true, service: "user-preferences-service" }));
  app.get("/readyz", async (_req, res) => {
    try {
      await options.store.ready();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: "database_unavailable" });
    }
  });
  app.get("/openapi.json", (_req, res) => res.json(options.openApiSpec));

  app.use("/v1", options.authenticate);

  app.get("/v1/preferences", async (req, res) => {
    const record = await options.store.get(identityUserId(req));
    if (!record) {
      res.setHeader("X-Preferences-Version", "0");
      res.status(200).json({});
      return;
    }
    sendPreferences(res, record);
  });

  app.post("/v1/preferences", async (req, res) => {
    const preferences = preferenceObject.parse(req.body) as JsonObject;
    const record = await options.store.create(identityUserId(req), preferences);
    if (!record) {
      res.status(409).json({ error: "preferences_already_exist" });
      return;
    }
    sendPreferences(res, record, 201);
  });

  app.put("/v1/preferences", async (req, res) => {
    const input = updateInput.parse(req.body);
    const path = parseJsonPointer(input.path);
    const record = await options.store.set(identityUserId(req), path, input.value);
    if (!record) {
      res.status(404).json({ error: "preferences_not_found" });
      return;
    }
    sendPreferences(res, record);
  });

  app.delete("/v1/preferences", async (req, res) => {
    const userId = identityUserId(req);
    if (req.query.path === undefined) {
      const deleted = await options.store.deleteAll(userId);
      if (!deleted) {
        res.status(404).json({ error: "preferences_not_found" });
        return;
      }
      res.status(204).end();
      return;
    }
    if (typeof req.query.path !== "string") {
      res.status(400).json({ error: "preference_path_must_be_string" });
      return;
    }
    const path = parseJsonPointer(req.query.path);
    const record = await options.store.deletePath(userId, path);
    if (!record) {
      res.status(404).json({ error: "preference_path_not_found" });
      return;
    }
    sendPreferences(res, record);
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ZodError) {
      res.status(400).json({ error: "invalid_request", issues: error.issues });
      return;
    }
    if (error instanceof SyntaxError && "body" in error) {
      res.status(400).json({ error: "invalid_json" });
      return;
    }
    const statusCode = typeof error?.statusCode === "number" ? error.statusCode : 500;
    if (statusCode >= 500) {
      console.error("[user-preferences-service] request failed", error);
    }
    res.status(statusCode).json({ error: error instanceof Error ? error.message : "internal_error" });
  };
  app.use(errorHandler);
  return app;
}
