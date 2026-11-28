import assert from "node:assert/strict";
import test from "node:test";
import { extractBearer, stableIdentityId } from "../src/auth.js";

test("extractBearer accepts a single bearer token", () => {
  assert.equal(extractBearer("Bearer abc.def.ghi"), "abc.def.ghi");
  assert.equal(extractBearer("bearer token"), "token");
  assert.equal(extractBearer("Basic token"), null);
  assert.equal(extractBearer(undefined), null);
});

test("stableIdentityId requires the durable platform claim", () => {
  assert.equal(stableIdentityId({ suncoast_identity_id: " github:123 " }), "github:123");
  assert.equal(stableIdentityId({ sub: "generated-keycloak-sub" }), null);
  assert.equal(stableIdentityId({ suncoast_identity_id: "" }), null);
});
