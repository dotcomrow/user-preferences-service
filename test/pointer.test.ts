import assert from "node:assert/strict";
import test from "node:test";
import { parseJsonPointer } from "../src/pointer.js";

test("parses nested JSON pointers and RFC 6901 escapes", () => {
  assert.deepEqual(parseJsonPointer("/appearance/theme"), ["appearance", "theme"]);
  assert.deepEqual(parseJsonPointer("/a~1b/~0value"), ["a/b", "~value"]);
});

test("rejects root replacement and invalid escapes", () => {
  assert.throws(() => parseJsonPointer(""), /preference_path_must_be_json_pointer/);
  assert.throws(() => parseJsonPointer("/"), /preference_path_segment_invalid/);
  assert.throws(() => parseJsonPointer("/bad~2escape"), /preference_path_has_invalid_escape/);
});
