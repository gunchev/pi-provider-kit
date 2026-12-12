import assert from "node:assert/strict";
import { test } from "node:test";

import type { Model } from "@earendil-works/pi-ai";

import { clampMaxTokens, completeModel, type CompleteModelFields } from "../src/index.ts";

function fields(): CompleteModelFields {
  return {
    id: "test/model",
    name: "Test Model",
    api: "openai-completions",
    provider: "test-provider",
    baseUrl: "http://127.0.0.1:8080/v1",
    input: ["text", "image"],
    cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 32_768,
    maxTokens: 4096,
    reasoning: true,
  };
}

test("models: completeModel returns every runtime field", () => {
  assert.deepEqual(completeModel(fields()), {
    id: "test/model",
    name: "Test Model",
    api: "openai-completions",
    provider: "test-provider",
    baseUrl: "http://127.0.0.1:8080/v1",
    input: ["text", "image"],
    cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 32_768,
    maxTokens: 4096,
    reasoning: true,
  });
});

test("models: completeModel copies the input array and cost object", () => {
  const source = fields();
  const model = completeModel(source);
  assert.notEqual(model.input, source.input);
  assert.notEqual(model.cost, source.cost);
  (model.input as string[]).push("text");
  assert.deepEqual(source.input, ["text", "image"]);
});

test("models: completeModel passes through optional model fields", () => {
  const model = completeModel({
    ...fields(),
    thinkingLevelMap: { high: "high" },
    headers: { "x-test": "1" },
  });
  assert.deepEqual(model.thinkingLevelMap, { high: "high" });
  assert.deepEqual(model.headers, { "x-test": "1" });
});

test("models: completeModel throws for every missing required field", () => {
  const required = [
    "id",
    "name",
    "api",
    "provider",
    "baseUrl",
    "input",
    "cost",
    "contextWindow",
    "maxTokens",
    "reasoning",
  ];
  for (const field of required) {
    const incomplete = { ...fields() };
    delete incomplete[field];
    assert.throws(() => completeModel(incomplete), new RegExp(field), `missing ${field}`);
  }
});

test("models: completeModel rejects malformed required fields", () => {
  const malformed = (overrides: Record<string, unknown>): CompleteModelFields =>
    ({ ...fields(), ...overrides }) as CompleteModelFields;
  assert.throws(() => completeModel(malformed({ id: "" })), /id/);
  assert.throws(() => completeModel(malformed({ input: "text" })), /input/);
  assert.throws(() => completeModel(malformed({ input: [] })), /input/);
  assert.throws(() => completeModel(malformed({ cost: null })), /cost/);
  assert.throws(() => completeModel(malformed({ contextWindow: Number.NaN })), /contextWindow/);
  assert.throws(() => completeModel(malformed({ maxTokens: -1 })), /maxTokens/);
  assert.throws(() => completeModel(malformed({ reasoning: "yes" })), /reasoning/);
});

test("models: clampMaxTokens returns the smaller budget", () => {
  assert.equal(clampMaxTokens(4096, 32_768), 4096);
  assert.equal(clampMaxTokens(32_768, 4096), 4096);
  assert.equal(clampMaxTokens(8192, 8192), 8192);
});

test("models: clampMaxTokens is a literal min", () => {
  assert.equal(clampMaxTokens(0, 4096), 0);
  assert.equal(clampMaxTokens(4096, 0), 0);
});

test("models: the generic pins the API type", () => {
  const model: Model<"openai-completions"> = completeModel<"openai-completions">({
    ...fields(),
    api: "openai-completions",
  });
  assert.equal(model.api, "openai-completions");
});

test("models: completeModel rejects malformed nested shapes", () => {
  assert.throws(() => completeModel({ ...fields(), cost: {} as never }), /cost\.input/);
  assert.throws(() => completeModel({ ...fields(), cost: { ...fields().cost!, input: Number.NaN } }), /cost\.input/);
  assert.throws(() => completeModel({ ...fields(), cost: { ...fields().cost!, output: -1 } }), /cost\.output/);
  assert.throws(
    () => completeModel({ ...fields(), cost: { ...fields().cost!, imageOutput: -1 } }),
    /cost\.imageOutput/,
  );
  assert.throws(
    () => completeModel({ ...fields(), cost: { ...fields().cost!, tiers: "bad" } as never }),
    /cost\.tiers/,
  );
  assert.throws(() => completeModel({ ...fields(), input: [1, "bogus"] as never }), /input/);
  assert.throws(() => completeModel({ ...fields(), contextWindow: 1.5 }), /contextWindow/);
  assert.throws(() => completeModel({ ...fields(), maxTokens: 0 }), /maxTokens/);
  assert.throws(
    () => completeModel({ ...fields(), cost: { ...fields().cost, tiers: [{ input: 1 }] } as never }),
    /cost\.tiers/,
  );
});
