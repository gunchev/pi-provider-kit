import assert from "node:assert/strict";
import { test } from "node:test";

import { globMatch, matchesAnyGlob } from "../src/index.ts";

test("glob: * matches any run including none", () => {
  assert.equal(globMatch("*", ""), true);
  assert.equal(globMatch("*", "anything"), true);
  assert.equal(globMatch("a*b", "ab"), true);
  assert.equal(globMatch("a*b", "axxxb"), true);
  assert.equal(globMatch("a*b", "axxx"), false);
});

test("glob: ? matches exactly one character", () => {
  assert.equal(globMatch("?", "a"), true);
  assert.equal(globMatch("?", ""), false);
  assert.equal(globMatch("?", "ab"), false);
  assert.equal(globMatch("a?c", "abc"), true);
  assert.equal(globMatch("a?c", "ac"), false);
});

test("glob: match is a full-string, case-sensitive comparison", () => {
  assert.equal(globMatch("model", "model"), true);
  assert.equal(globMatch("model", "model-extra"), false);
  assert.equal(globMatch("model", "xmodel"), false);
  assert.equal(globMatch("Model", "model"), false);
});

test("glob: every non-wildcard character is literal", () => {
  assert.equal(globMatch("a.b", "a.b"), true);
  assert.equal(globMatch("a.b", "axb"), false);
  assert.equal(globMatch("(x)", "(x)"), true);
  assert.equal(globMatch("[x]", "[x]"), true);
  assert.equal(globMatch("a+b", "a+b"), true);
  assert.equal(globMatch("a\\b", "a\\b"), true);
  assert.equal(globMatch("$^|{}", "$^|{}"), true);
});

test("glob: ** has no special meaning", () => {
  assert.equal(globMatch("a**b", "ab"), true);
  assert.equal(globMatch("a**b", "axxb"), true);
  assert.equal(globMatch("**", ""), true);
  assert.equal(globMatch("**", "a/b"), true);
});

test("glob: empty pattern matches only the empty value", () => {
  assert.equal(globMatch("", ""), true);
  assert.equal(globMatch("", "x"), false);
});

test("glob: newlines are ordinary characters for wildcards", () => {
  assert.equal(globMatch("a*b", "a\nb"), true);
  assert.equal(globMatch("a?b", "a\nb"), true);
});

test("glob: matchesAnyGlob is the plural form", () => {
  assert.equal(matchesAnyGlob(["anthropic/*", "openai/*"], "openai/gpt"), true);
  assert.equal(matchesAnyGlob(["anthropic/*"], "openai/gpt"), false);
  assert.equal(matchesAnyGlob(undefined, "anything"), false);
  assert.equal(matchesAnyGlob([], "anything"), false);
});

test("glob: ? matches one code point", () => {
  assert.equal(globMatch("?", "😀"), true);
  assert.equal(globMatch("??", "😀"), false);
});
