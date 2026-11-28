import assert from "node:assert/strict";
import test from "node:test";
import { buildOpenApiSpec } from "../src/openapi.js";

test("documents the four authenticated preference operations", () => {
  const spec = buildOpenApiSpec("/preferences");
  assert.equal(spec.servers[0].url, "/preferences");
  assert.equal(spec.paths["/v1/preferences"].get.operationId, "getUserPreferences");
  assert.ok(spec.paths["/v1/preferences"].get.responses["200"]);
  assert.equal(Object.hasOwn(spec.paths["/v1/preferences"].get.responses, "404"), false);
  assert.equal(spec.paths["/v1/preferences"].post.operationId, "createUserPreferences");
  assert.equal(spec.paths["/v1/preferences"].put.operationId, "setUserPreference");
  assert.equal(spec.paths["/v1/preferences"].delete.operationId, "deleteUserPreference");
});
