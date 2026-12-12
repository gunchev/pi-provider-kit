/** Error formatting shared by the provider extensions. */

/** Formats an unknown error for a message, including an Error cause when present. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? ` (${error.cause.message})` : "";
    return `${error.message}${cause}`;
  }
  return String(error);
}
