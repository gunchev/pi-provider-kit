/**
 * Glob matching for provider include/exclude filters.
 *
 * Only `*` and `?` are special; every other character is literal, so a
 * pattern such as `openai/gpt-5.1` never needs escaping by the caller.
 */

const REGEX_METACHARACTERS = new Set(["\\", "^", "$", ".", "|", "?", "*", "+", "(", ")", "[", "]", "{", "}"]);

function escapeCharacter(character: string): string {
  return REGEX_METACHARACTERS.has(character) ? `\\${character}` : character;
}

/**
 * Matches `value` against `pattern` as a full string.
 *
 * `*` matches any run of characters including none, `?` matches exactly one,
 * and matching is case-sensitive. A doubled `**` has no special meaning; it
 * behaves as two consecutive `*` wildcards.
 */
export function globMatch(pattern: string, value: string): boolean {
  let source = "";
  for (const character of pattern) {
    if (character === "*") {
      source += "[\\s\\S]*";
    } else if (character === "?") {
      source += "[\\s\\S]";
    } else {
      source += escapeCharacter(character);
    }
  }
  return new RegExp(`^${source}$`, "u").test(value);
}

/** True when any pattern matches; an absent or empty list matches nothing. */
export function matchesAnyGlob(patterns: readonly string[] | undefined, value: string): boolean {
  return (patterns ?? []).some((pattern) => globMatch(pattern, value));
}
