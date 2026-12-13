import assert from "node:assert/strict";
import { test } from "node:test";

import { validateCompat } from "../src/index.ts";

test("compat: a valid compat passes with no issues", () => {
  const result = validateCompat(
    {
      supportsStore: true,
      maxTokensField: "max_tokens",
      thinkingFormat: "chat-template",
      openRouterRouting: { only: ["provider"] },
      vllmPriority: 5,
      chatTemplateKwargs: { enable_thinking: { $var: "thinking.enabled" }, plain: true },
      chatTemplateArgs: { messages: null },
    },
    "compat",
  );
  assert.deepEqual(result.issues, []);
  assert.ok(result.compat);
});

test("compat: a non-object is reported and yields no compat", () => {
  const result = validateCompat("nope", "compat");
  assert.deepEqual(result.issues, ["compat must be an object"]);
  assert.equal(result.compat, undefined);
});

test("compat: unknown fields are reported", () => {
  const result = validateCompat({ nonsense: true }, "compat");
  assert.deepEqual(result.issues, ['compat: unknown field "nonsense"']);
});

test("compat: every field kind is type-checked", () => {
  const result = validateCompat(
    { supportsStore: "yes", maxTokensField: "bogus", openRouterRouting: 3, vllmPriority: "high" },
    "compat",
  );
  assert.deepEqual(result.issues, [
    "compat.supportsStore must be a boolean",
    "compat.maxTokensField must be one of max_completion_tokens, max_tokens",
    "compat.openRouterRouting must be an object",
    "compat.vllmPriority must be a number",
  ]);
});

test("compat: chat template maps must be objects and their values template values", () => {
  const result = validateCompat(
    { chatTemplateKwargs: "nope", chatTemplateArgs: { a: { $var: "thinking.nope" } } },
    "compat",
  );
  assert.deepEqual(result.issues, [
    "compat.chatTemplateKwargs must be an object",
    "compat.chatTemplateArgs.a is not a template value",
  ]);
});

test("compat: the label prefixes every issue", () => {
  const result = validateCompat({ nonsense: true }, "servers[0]: fields.compat");
  assert.deepEqual(result.issues, ['servers[0]: fields.compat: unknown field "nonsense"']);
});

test("compat: only the accepted fields are returned", () => {
  const result = validateCompat({ maxTokensField: "max_tokens", nonsense: true }, "compat");
  assert.deepEqual(result.compat, { maxTokensField: "max_tokens" });
  assert.equal(result.issues.length, 1);
  assert.equal(validateCompat({ nonsense: true }, "compat").compat, undefined);
});
