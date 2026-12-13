/** Error formatting shared by the provider extensions. */

function detailOf(cause: unknown): string | undefined {
  if (cause instanceof Error) {
    if (cause.message) {
      return cause.message;
    }
    if ("code" in cause && typeof (cause as { code?: unknown }).code === "string") {
      return (cause as { code: string }).code;
    }
    if (cause instanceof AggregateError) {
      for (const nested of cause.errors) {
        const detail = detailOf(nested);
        if (detail) {
          return detail;
        }
      }
    }
    return undefined;
  }
  if (typeof cause === "object" && cause !== null && "code" in cause) {
    const code = (cause as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/** Formats an unknown error for a message, including a useful cause detail when present. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const detail = detailOf(error.cause);
    return detail ? `${error.message} (${detail})` : error.message;
  }
  return String(error);
}
