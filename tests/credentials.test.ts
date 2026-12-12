import assert from "node:assert/strict";
import { test } from "node:test";

import { apiKeyOf } from "../src/index.ts";

test("credentials: api_key yields its non-empty key", () => {
  assert.equal(apiKeyOf({ type: "api_key", key: "sk-test" }), "sk-test");
});

test("credentials: api_key with no key or an empty key yields undefined", () => {
  assert.equal(apiKeyOf({ type: "api_key" }), undefined);
  assert.equal(apiKeyOf({ type: "api_key", key: "" }), undefined);
  assert.equal(apiKeyOf({ type: "api_key", key: "   " }), undefined);
});

test("credentials: oauth credentials never yield an API key", () => {
  const credential = { type: "oauth", refresh: "r", access: "a", expires: 0, key: "not-an-api-key" } as const;
  assert.equal(apiKeyOf(credential), undefined);
});

test("credentials: undefined and null yield undefined", () => {
  assert.equal(apiKeyOf(undefined), undefined);
  assert.equal(apiKeyOf(null), undefined);
});
