/** Runtime model assembly shared by provider discovery adapters. */

import type { Api, Model, ModelCost, ModelInputModality } from "@earendil-works/pi-ai";

/**
 * The fields every runtime chat model needs.
 *
 * They are optional here so untrusted discovery data can be passed in and
 * validated at runtime; {@link completeModel} throws when one is missing or
 * malformed instead of producing a partially usable model.
 */
export interface CompleteModelFields {
  id?: string;
  name?: string;
  api?: Api;
  provider?: string;
  baseUrl?: string;
  input?: readonly string[];
  cost?: ModelCost;
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  [field: string]: unknown;
}

function requiredString(fields: CompleteModelFields, field: string): string {
  const value = fields[field];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`completeModel: missing or invalid required field "${field}"`);
  }
  return value;
}

function requiredPositiveInteger(fields: CompleteModelFields, field: string): number {
  const value = fields[field];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`completeModel: missing or invalid required field "${field}"`);
  }
  return value;
}

function requiredRate(rates: Record<string, unknown>, field: string, label = `cost.${field}`): number {
  const value = rates[field];
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`completeModel: missing or invalid required field "${label}"`);
  }
  return value;
}

function requiredCost(fields: CompleteModelFields): ModelCost {
  const cost = fields.cost;
  if (typeof cost !== "object" || cost === null) {
    throw new Error('completeModel: missing or invalid required field "cost"');
  }
  const rates = cost as Record<string, unknown>;
  const tiers = rates.tiers;
  if (tiers !== undefined && !Array.isArray(tiers)) {
    throw new Error('completeModel: invalid field "cost.tiers"');
  }
  return {
    input: requiredRate(rates, "input"),
    output: requiredRate(rates, "output"),
    cacheRead: requiredRate(rates, "cacheRead"),
    cacheWrite: requiredRate(rates, "cacheWrite"),
    ...(rates.imageOutput !== undefined ? { imageOutput: requiredRate(rates, "imageOutput") } : {}),
    ...(Array.isArray(tiers)
      ? {
          tiers: tiers.map((tier) => {
            if (typeof tier !== "object" || tier === null) {
              throw new Error('completeModel: invalid field "cost.tiers"');
            }
            const entry = tier as Record<string, unknown>;
            const label = (field: string): string => `cost.tiers[].${field}`;
            return {
              input: requiredRate(entry, "input", label("input")),
              output: requiredRate(entry, "output", label("output")),
              cacheRead: requiredRate(entry, "cacheRead", label("cacheRead")),
              cacheWrite: requiredRate(entry, "cacheWrite", label("cacheWrite")),
              inputTokensAbove: requiredRate(entry, "inputTokensAbove", label("inputTokensAbove")),
            };
          }),
        }
      : {}),
  };
}

/**
 * Assembles a complete runtime chat model.
 *
 * Throws when a required field is missing or has the wrong shape. Additional
 * optional model fields (`headers`, `thinkingLevelMap`, ...) pass through
 * unchanged; the ten required runtime fields are always present. The generic
 * parameter types the result for the API the caller registered.
 */
export function completeModel<TApi extends Api = Api>(
  fields: CompleteModelFields & { api?: TApi },
): Model<TApi> {
  const id = requiredString(fields, "id");
  const name = requiredString(fields, "name");
  const api = requiredString(fields, "api");
  const provider = requiredString(fields, "provider");
  const baseUrl = requiredString(fields, "baseUrl");
  const contextWindow = requiredPositiveInteger(fields, "contextWindow");
  const maxTokens = requiredPositiveInteger(fields, "maxTokens");

  if (
    !Array.isArray(fields.input) ||
    fields.input.length === 0 ||
    !fields.input.every((modality) => modality === "text" || modality === "image")
  ) {
    throw new Error('completeModel: missing or invalid required field "input"');
  }
  if (typeof fields.reasoning !== "boolean") {
    throw new Error('completeModel: missing or invalid required field "reasoning"');
  }
  const cost = requiredCost(fields);

  return {
    ...fields,
    id,
    name,
    api,
    provider,
    baseUrl,
    input: [...fields.input] as ModelInputModality[],
    cost,
    contextWindow,
    maxTokens,
    reasoning: fields.reasoning,
  } as Model<TApi>;
}

/** Keeps a requested output budget within the model's context window. */
export function clampMaxTokens(maxTokens: number, contextWindow: number): number {
  return Math.min(maxTokens, contextWindow);
}
