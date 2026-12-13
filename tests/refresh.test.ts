import assert from "node:assert/strict";
import { test } from "node:test";

import type { AnyModel, ModelsPublication, ModelsStoreEntry } from "@earendil-works/pi-ai";

import {
  isStoredFresh,
  isTimeoutAbort,
  publishCatalog,
  publishFailedCheck,
  type PublishContext,
  storedModels,
  storeExtras,
  withDeadline,
} from "../src/index.ts";

function abortReason(signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) return Promise.resolve(signal.reason);
  return new Promise((resolve) => {
    signal.addEventListener("abort", () => resolve(signal.reason), { once: true });
  });
}

const MODEL = {
  id: "test/model",
  name: "Test Model",
  api: "openai-completions",
  provider: "test-provider",
  baseUrl: "http://127.0.0.1:8080/v1",
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 4096,
  maxTokens: 1024,
  reasoning: false,
} as unknown as AnyModel;

function store(overrides: Partial<ModelsStoreEntry> = {}): ModelsStoreEntry {
  return { models: [MODEL], checkedAt: 1_000, etag: '"v1"', ...overrides };
}

function context(overrides: Partial<PublishContext> = {}): {
  ctx: PublishContext;
  publications: ModelsPublication[];
} {
  const publications: ModelsPublication[] = [];
  const ctx: PublishContext = {
    signal: new AbortController().signal,
    publish: async (publication) => {
      publications.push(publication);
      return true;
    },
    ...overrides,
  };
  return { ctx, publications };
}

test("refresh: storedModels returns a mutable copy of the stored array", () => {
  const context = { stored: store() };
  const models = storedModels(context);
  assert.deepEqual(models, [MODEL]);
  models.push(MODEL);
  assert.equal(context.stored.models.length, 1);
  assert.equal(models.length, 2);
});

test("refresh: storedModels is empty without a stored entry", () => {
  assert.deepEqual(storedModels({}), []);
  assert.deepEqual(storedModels({ stored: undefined }), []);
});

test("refresh: isStoredFresh is false when checkedAt is missing", () => {
  assert.equal(isStoredFresh(undefined, 60_000, 10_000), false);
  assert.equal(isStoredFresh({ models: [] }, 60_000, 10_000), false);
  assert.equal(isStoredFresh({ models: [], checkedAt: Number.NaN }, 60_000, 10_000), false);
});

test("refresh: isStoredFresh compares checkedAt against the TTL", () => {
  const stored = store({ checkedAt: 1_000 });
  assert.equal(isStoredFresh(stored, 500, 1_499), true);
  assert.equal(isStoredFresh(stored, 500, 1_500), false);
  assert.equal(isStoredFresh(stored, 500, 2_000), false);
});

test("refresh: isStoredFresh is false for a future checkedAt (clock skew or corrupt store)", () => {
  assert.equal(isStoredFresh(store({ checkedAt: 2_000 }), 60_000, 1_000), false);
  assert.equal(isStoredFresh(store({ checkedAt: 1_000 }), 60_000, 1_000), true);
});

test("refresh: isStoredFresh defaults now to the current clock", () => {
  assert.equal(isStoredFresh(store({ checkedAt: Date.now() }), 60_000), true);
});

test("refresh: publishCatalog publishes a persist entry with extras", async () => {
  const { ctx, publications } = context();
  const published = await publishCatalog(ctx, [MODEL], 2_000, { etag: '"v2"', lastModified: 500 });
  assert.equal(published, true);
  assert.equal(publications.length, 1);
  assert.deepEqual(publications[0].persist, {
    models: [MODEL],
    checkedAt: 2_000,
    etag: '"v2"',
    lastModified: 500,
  });
});

test("refresh: publishCatalog copies models and cannot have its core fields overridden", async () => {
  const models = [MODEL];
  const { ctx, publications } = context();
  await publishCatalog(ctx, models, 2_000, { models: [], checkedAt: 0 } as never);
  const entry = publications[0].persist as ModelsStoreEntry;
  assert.deepEqual(entry.models, [MODEL]);
  assert.notEqual(entry.models, models);
  assert.equal(entry.checkedAt, 2_000);
});

test("refresh: publishCatalog returns a failed generation check unchanged", async () => {
  const { ctx, publications } = context({ publish: async () => false });
  assert.equal(await publishCatalog(ctx, [MODEL], 2_000), false);
  assert.equal(publications.length, 0);
});

test("refresh: publishCatalog publishes nothing after a caller abort", async () => {
  const controller = new AbortController();
  controller.abort(new Error("operator cancelled"));
  const { ctx, publications } = context({ signal: controller.signal });
  assert.equal(await publishCatalog(ctx, [MODEL], 2_000), false);
  assert.equal(publications.length, 0);
});

test("refresh: publishFailedCheck republishes the stored entry with a new checkedAt", async () => {
  const stored = store({ checkedAt: 1_000, etag: '"v1"' });
  const { ctx, publications } = context();
  assert.equal(await publishFailedCheck(ctx, stored, 3_000), true);
  assert.deepEqual(publications[0].persist, { ...stored, checkedAt: 3_000 });
});

test("refresh: a first-run failure publishes nothing", async () => {
  const { ctx, publications } = context();
  assert.equal(await publishFailedCheck(ctx, undefined, 3_000), false);
  assert.equal(publications.length, 0);
});

test("refresh: a caller signal that timed out publishes nothing", async () => {
  // pi's auth login and /opper-refresh hand a timeout signal to the refresh as
  // the caller signal; any abort of it means "do not publish", regardless of reason.
  const callerTimeout = AbortSignal.timeout(0);
  await abortReason(callerTimeout);
  const { ctx, publications } = context({ signal: callerTimeout });
  assert.equal(await publishCatalog(ctx, [MODEL], 2_000), false);
  assert.equal(await publishFailedCheck(ctx, store(), 2_000), false);
  assert.equal(publications.length, 0);
});

test("refresh: a deadline on the combined signal still publishes because the refresh degrades", async () => {
  const caller = new AbortController();
  const combined = withDeadline(caller.signal, 0);
  await abortReason(combined);
  assert.equal(isTimeoutAbort(combined), true);
  assert.equal(caller.signal.aborted, false, "the deadline never aborts the caller signal");
  const { ctx, publications } = context({ signal: caller.signal });
  assert.equal(await publishCatalog(ctx, [MODEL], 2_000), true);
  assert.equal(await publishFailedCheck(ctx, store(), 2_000), true);
  assert.equal(publications.length, 2);
});

test("refresh: publishFailedCheck publishes nothing after a caller abort", async () => {
  const controller = new AbortController();
  controller.abort();
  const { ctx, publications } = context({ signal: controller.signal });
  assert.equal(await publishFailedCheck(ctx, store(), 3_000), false);
  assert.equal(publications.length, 0);
});

test("storeExtras: types provider-private fields on a stored entry", () => {
  const stored = { models: [], checkedAt: 1, custom: "x" } as unknown as ModelsStoreEntry;
  assert.equal(storeExtras<{ custom?: string }>(stored)?.custom, "x");
  assert.equal(storeExtras<{ custom?: string }>(undefined), undefined);
});
