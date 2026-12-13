/**
 * Two-phase refresh bookkeeping.
 *
 * Providers restore the stored catalog synchronously, then optionally fetch
 * and publish a newer one. Persistence policy stays with the provider; these
 * helpers only remove the repeated copy/freshness/publication plumbing.
 */

import type { AnyModel, ModelsPublication, ModelsStoreEntry } from "@earendil-works/pi-ai";

import { abortKind } from "./deadline.ts";

/** The part of `RefreshModelsContext` needed to read stored models. */
export interface StoredModelsContext {
  readonly stored?: Readonly<ModelsStoreEntry>;
}

/** The part of `RefreshModelsContext` needed to publish, plus abort gating. */
export interface PublishContext {
  readonly stored?: Readonly<ModelsStoreEntry>;
  readonly signal?: AbortSignal;
  publish(publication: ModelsPublication): Promise<boolean>;
}

/** Provider-specific store fields published alongside the catalog. */
export type ModelsStoreExtra = {
  lastModified?: number;
  etag?: string;
  [field: string]: unknown;
};

/**
 * Types provider-private fields persisted alongside the standard store entry.
 *
 * `ModelsStoreEntry` cannot declare custom fields, so providers name their
 * extension type here once instead of casting at every read.
 */
export function storeExtras<T extends object>(
  stored: Readonly<ModelsStoreEntry> | undefined,
): (Readonly<ModelsStoreEntry> & T) | undefined {
  return stored as (Readonly<ModelsStoreEntry> & T) | undefined;
}

/**
 * Returns a mutable copy of the stored models.
 *
 * pi hands providers a read-only snapshot; callers own the array they return
 * from `refreshModels`, so they never mutate the store's array in place.
 */
export function storedModels(context: StoredModelsContext): AnyModel[] {
  return [...(context.stored?.models ?? [])];
}

/**
 * Whether the stored catalog was checked within `ttlMs`.
 *
 * A missing, non-finite or future `checkedAt` is never fresh, so a first run
 * always attempts a network refresh and a clock-skewed or corrupt store cannot
 * stay fresh forever.
 */
export function isStoredFresh(
  stored: Readonly<ModelsStoreEntry> | undefined,
  ttlMs: number,
  now: number = Date.now(),
): boolean {
  const checkedAt = stored?.checkedAt;
  return (
    typeof checkedAt === "number" &&
    Number.isFinite(checkedAt) &&
    checkedAt <= now &&
    now - checkedAt < ttlMs
  );
}

/**
 * Publishes a freshly fetched catalog.
 *
 * The publication is generation-checked by `context.publish`; its boolean
 * result is returned unchanged. Any abort of the caller's signal publishes
 * nothing: the caller stopped caring, whether it cancelled or its own
 * deadline expired. A deadline on the combined `withDeadline` signal is not
 * an abort of the caller signal, so a degraded refresh still publishes.
 */
export async function publishCatalog(
  context: PublishContext,
  models: readonly AnyModel[],
  checkedAt: number,
  extra: ModelsStoreExtra = {},
): Promise<boolean> {
  if (abortKind(context.signal) !== "none") return false;
  return context.publish({ persist: { ...extra, models: [...models], checkedAt } });
}

/**
 * Records a completed check that produced no new catalog.
 *
 * Only an existing stored entry is republished, with its `checkedAt` moved
 * forward; a first-run failure publishes nothing so pi keeps treating the
 * provider as never checked. Any abort of the caller's signal publishes
 * nothing; a deadline on the combined signal still republishes so the
 * failure is remembered.
 */
export async function publishFailedCheck(
  context: PublishContext,
  stored: Readonly<ModelsStoreEntry> | undefined,
  checkedAt: number,
): Promise<boolean> {
  if (!stored || abortKind(context.signal) !== "none") return false;
  return context.publish({ persist: { ...stored, checkedAt } });
}
