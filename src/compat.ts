/**
 * Validation for the `compat` override object shared by the provider settings loaders.
 *
 * pi-ai's `OpenAICompletionsCompat` is a wide, loosely typed record, so a config typo
 * would otherwise reach the runtime model unvalidated. The helper checks every field
 * pi-ai defines and reports one issue per problem, phrased against the caller's label
 * so each loader can prefix it with its own context.
 */

import type { OpenAICompletionsCompat } from "@earendil-works/pi-ai";

const COMPAT_FIELDS = [
  "supportsStore",
  "supportsDeveloperRole",
  "supportsReasoningEffort",
  "supportsUsageInStreaming",
  "supportsFinishReason",
  "maxTokensField",
  "requiresToolResultName",
  "requiresAssistantAfterToolResult",
  "requiresNonNullAssistantContent",
  "requiresToolsWithToolHistory",
  "requiresThinkingAsText",
  "requiresReasoningContentOnAssistantMessages",
  "thinkingFormat",
  "chatTemplateKwargs",
  "chatTemplateArgs",
  "openRouterRouting",
  "vercelGatewayRouting",
  "zaiToolStream",
  "thinkingTokenBudgetField",
  "supportsThinkingTokenBudget",
  "supportsOpenAIGrammarTools",
  "supportsMidConvoSystemMessages",
  "supportsMidConvoToolAdditions",
  "supportsStrictMode",
  "cacheControlFormat",
  "sendSessionAffinityHeaders",
  "sessionAffinityFormat",
  "promptCacheKeyMode",
  "supportsLongCacheRetention",
  "vllmPriority",
] as const;

const BOOLEAN_COMPAT_FIELDS = new Set([
  "supportsStore",
  "supportsDeveloperRole",
  "supportsReasoningEffort",
  "supportsUsageInStreaming",
  "supportsFinishReason",
  "requiresToolResultName",
  "requiresAssistantAfterToolResult",
  "requiresNonNullAssistantContent",
  "requiresToolsWithToolHistory",
  "requiresThinkingAsText",
  "requiresReasoningContentOnAssistantMessages",
  "zaiToolStream",
  "supportsThinkingTokenBudget",
  "supportsOpenAIGrammarTools",
  "supportsMidConvoSystemMessages",
  "supportsMidConvoToolAdditions",
  "supportsStrictMode",
  "sendSessionAffinityHeaders",
  "supportsLongCacheRetention",
]);

const ENUM_COMPAT_FIELDS: Readonly<Record<string, readonly string[] | undefined>> = {
  maxTokensField: ["max_completion_tokens", "max_tokens"],
  thinkingFormat: [
    "ant-ling",
    "baseten",
    "chat-template",
    "deepseek",
    "openai",
    "openrouter",
    "qwen",
    "qwen-chat-template",
    "string-thinking",
    "together",
    "zai",
  ],
  thinkingTokenBudgetField: ["thinking_budget", "thinking_budget_tokens", "thinking_token_budget"],
  cacheControlFormat: ["anthropic"],
  sessionAffinityFormat: ["openai", "openai-nosession", "openrouter"],
  promptCacheKeyMode: ["auto", "disabled", "enabled"],
};

const OBJECT_COMPAT_FIELDS = new Set(["openRouterRouting", "vercelGatewayRouting"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isChatTemplateValue(value: unknown): boolean {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return true;
  }
  if (!isRecord(value)) return false;
  const variable = value.$var;
  return (
    (variable === "thinking.budget" || variable === "thinking.effort" || variable === "thinking.enabled") &&
    (value.omitWhenOff === undefined || typeof value.omitWhenOff === "boolean")
  );
}

/** The outcome of {@link validateCompat}: the accepted fields plus every problem found. */
export interface CompatValidation {
  /** Only the fields that validated; undefined when none did. */
  compat?: OpenAICompletionsCompat;
  /** One entry per problem, phrased against the label; empty when the value is valid. */
  issues: string[];
}

/**
 * Validates an `OpenAICompletionsCompat` override against the fields pi-ai defines.
 *
 * Returns only the fields that validated, so a lenient caller can keep the valid part
 * of a typo'd object while a strict one can reject it on any issue; a non-record yields
 * no compat. `chatTemplateKwargs`/`chatTemplateArgs` must be objects whose values are
 * template values (a primitive or a `$var` reference).
 */
export function validateCompat(value: unknown, label: string): CompatValidation {
  const issues: string[] = [];
  if (!isRecord(value)) {
    issues.push(`${label} must be an object`);
    return { issues };
  }
  // Only accepted fields are returned: a caller may keep the valid part of a typo'd object.
  const accepted: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!(COMPAT_FIELDS as readonly string[]).includes(key)) {
      issues.push(`${label}: unknown field "${key}"`);
      continue;
    }
    if (BOOLEAN_COMPAT_FIELDS.has(key)) {
      if (typeof entry !== "boolean") issues.push(`${label}.${key} must be a boolean`);
      else accepted[key] = entry;
      continue;
    }
    const allowed = ENUM_COMPAT_FIELDS[key];
    if (allowed) {
      if (typeof entry !== "string" || !allowed.includes(entry)) {
        issues.push(`${label}.${key} must be one of ${allowed.join(", ")}`);
      } else {
        accepted[key] = entry;
      }
      continue;
    }
    if (OBJECT_COMPAT_FIELDS.has(key)) {
      if (!isRecord(entry)) issues.push(`${label}.${key} must be an object`);
      else accepted[key] = entry;
      continue;
    }
    if (key === "vllmPriority") {
      if (typeof entry === "number" && Number.isFinite(entry)) accepted[key] = entry;
      else issues.push(`${label}.vllmPriority must be a number`);
    }
  }
  for (const key of ["chatTemplateKwargs", "chatTemplateArgs"] as const) {
    const raw = value[key];
    if (raw === undefined) continue;
    if (!isRecord(raw)) {
      issues.push(`${label}.${key} must be an object`);
      continue;
    }
    const kept: Record<string, unknown> = {};
    for (const [name, entry] of Object.entries(raw)) {
      if (isChatTemplateValue(entry)) kept[name] = entry;
      else issues.push(`${label}.${key}.${name} is not a template value`);
    }
    if (Object.keys(kept).length > 0) accepted[key] = kept;
  }
  if (Object.keys(accepted).length === 0) {
    return { issues };
  }
  return { compat: accepted as OpenAICompletionsCompat, issues };
}
