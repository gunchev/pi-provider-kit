/** Credential narrowing shared by every provider refresh. */

import type { Credential } from "@earendil-works/pi-ai";

/**
 * Returns the stored API key for an `api_key` credential.
 *
 * OAuth credentials never yield a key here; they are resolved by pi before a
 * provider refresh runs. Empty and whitespace-only keys count as missing.
 */
export function apiKeyOf(credential: Credential | undefined | null): string | undefined {
  if (credential?.type !== "api_key") return undefined;
  const key = credential.key;
  if (typeof key !== "string" || key.trim().length === 0) return undefined;
  return key;
}
