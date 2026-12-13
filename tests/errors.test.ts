import assert from "node:assert/strict";
import { test } from "node:test";

import { describeError } from "../src/index.ts";

test("errors: describeError keeps the message and an Error cause", () => {
  assert.equal(describeError(new Error("outer", { cause: new Error("inner") })), "outer (inner)");
  assert.equal(describeError(new Error("plain")), "plain");
  assert.equal(describeError("text"), "text");
});

test("errors: describeError skips an empty cause and surfaces a nested code", () => {
  assert.equal(describeError(new Error("outer", { cause: new Error("") })), "outer");
  const refused = new AggregateError([Object.assign(new Error(""), { code: "ECONNREFUSED" })]);
  assert.equal(describeError(new TypeError("fetch failed", { cause: refused })), "fetch failed (ECONNREFUSED)");
});
