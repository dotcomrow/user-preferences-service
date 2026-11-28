import assert from "node:assert/strict";
import test from "node:test";
import type { RequestHandler } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { JsonObject, PreferencesRecord, PreferencesStore } from "../src/store.js";

function record(preferences: JsonObject, version: number): PreferencesRecord {
  return {
    preferences: structuredClone(preferences),
    version,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(version * 1000).toISOString()
  };
}

class MemoryStore implements PreferencesStore {
  readonly records = new Map<string, PreferencesRecord>();
  async ready() {}
  async get(userId: string) { return this.records.get(userId) ?? null; }
  async create(userId: string, preferences: JsonObject) {
    if (this.records.has(userId)) return null;
    const created = record(preferences, 1);
    this.records.set(userId, created);
    return created;
  }
  async set(userId: string, path: string[], value: unknown) {
    const current = this.records.get(userId);
    if (!current) return null;
    const preferences = structuredClone(current.preferences);
    let cursor: Record<string, unknown> = preferences;
    for (const segment of path.slice(0, -1)) {
      const child = cursor[segment];
      if (!child || typeof child !== "object" || Array.isArray(child)) cursor[segment] = {};
      cursor = cursor[segment] as Record<string, unknown>;
    }
    cursor[path.at(-1)!] = structuredClone(value);
    const updated = record(preferences, current.version + 1);
    this.records.set(userId, updated);
    return updated;
  }
  async deletePath(userId: string, path: string[]) {
    const current = this.records.get(userId);
    if (!current) return null;
    const preferences = structuredClone(current.preferences);
    let cursor: unknown = preferences;
    for (const segment of path.slice(0, -1)) {
      if (!cursor || typeof cursor !== "object" || !(segment in cursor)) return null;
      cursor = (cursor as Record<string, unknown>)[segment];
    }
    if (!cursor || typeof cursor !== "object" || !(path.at(-1)! in cursor)) return null;
    delete (cursor as Record<string, unknown>)[path.at(-1)!];
    const updated = record(preferences, current.version + 1);
    this.records.set(userId, updated);
    return updated;
  }
  async deleteAll(userId: string) { return this.records.delete(userId); }
}

const authenticate: RequestHandler = (req, res, next) => {
  const userId = req.header("x-test-user");
  if (!userId) {
    res.status(401).json({ error: "missing_test_identity" });
    return;
  }
  req.identity = { userId, keycloakSubject: `sub-${userId}`, issuer: "test", claims: {} };
  next();
};

function fixture() {
  const store = new MemoryStore();
  const app = createApp({ store, authenticate, openApiSpec: {} });
  return { app, store };
}

test("creates, reads, updates, and deletes one user's preferences", async () => {
  const { app } = fixture();
  const created = await request(app)
    .post("/v1/preferences")
    .set("x-test-user", "github:1")
    .send({ appearance: { theme: "light", density: "comfortable" }, locale: "en-US" });
  assert.equal(created.status, 201);
  assert.equal(created.headers["x-preferences-version"], "1");

  const updated = await request(app)
    .put("/v1/preferences")
    .set("x-test-user", "github:1")
    .send({ path: "/appearance/theme", value: "dark" });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body, {
    appearance: { theme: "dark", density: "comfortable" },
    locale: "en-US"
  });

  const deletedPath = await request(app)
    .delete("/v1/preferences")
    .query({ path: "/appearance/density" })
    .set("x-test-user", "github:1");
  assert.equal(deletedPath.status, 200);
  assert.deepEqual(deletedPath.body, { appearance: { theme: "dark" }, locale: "en-US" });

  const deletedAll = await request(app).delete("/v1/preferences").set("x-test-user", "github:1");
  assert.equal(deletedAll.status, 204);
  const empty = await request(app).get("/v1/preferences").set("x-test-user", "github:1");
  assert.equal(empty.status, 200);
  assert.equal(empty.headers["x-preferences-version"], "0");
  assert.deepEqual(empty.body, {});
});

test("does not expose another user's preferences", async () => {
  const { app } = fixture();
  await request(app).post("/v1/preferences").set("x-test-user", "github:1").send({ secret: "one" });
  const other = await request(app).get("/v1/preferences").set("x-test-user", "google:2");
  assert.equal(other.status, 200);
  assert.equal(other.headers["x-preferences-version"], "0");
  assert.deepEqual(other.body, {});
});

test("POST does not overwrite an existing object and PUT requires one", async () => {
  const { app } = fixture();
  await request(app).post("/v1/preferences").set("x-test-user", "github:1").send({ value: 1 });
  const duplicate = await request(app).post("/v1/preferences").set("x-test-user", "github:1").send({ value: 2 });
  assert.equal(duplicate.status, 409);
  assert.deepEqual((await request(app).get("/v1/preferences").set("x-test-user", "github:1")).body, { value: 1 });
  const missing = await request(app)
    .put("/v1/preferences")
    .set("x-test-user", "github:missing")
    .send({ path: "/value", value: 2 });
  assert.equal(missing.status, 404);
});

test("rejects non-object roots and invalid paths", async () => {
  const { app } = fixture();
  assert.equal((await request(app).post("/v1/preferences").set("x-test-user", "github:1").send([1, 2])).status, 400);
  await request(app).post("/v1/preferences").set("x-test-user", "github:1").send({});
  const invalid = await request(app)
    .put("/v1/preferences")
    .set("x-test-user", "github:1")
    .send({ path: "appearance/theme", value: "dark" });
  assert.equal(invalid.status, 400);
});
