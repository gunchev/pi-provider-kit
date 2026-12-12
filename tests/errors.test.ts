import assert from "node:assert/strict";
import { test } from "node:test";

import { describeError } from "../src/index.ts";

test("errors: describeError keeps the message and an Error cause", () => {
  assert.equal(describeError(new Error("outer", { cause: new Error("inner") })), "outer (inner)");
  assert.equal(describeError(new Error("plain")), "plain");
  assert.equal(describeError("text"), "text");
});
