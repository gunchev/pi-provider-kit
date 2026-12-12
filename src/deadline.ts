/**
 * Deadline and abort classification.
 *
 * Provider refreshes race caller cancellation against an internal deadline.
 * The two outcomes are deliberately different: a missed deadline degrades
 * (the previous catalog stays), while a caller abort stops the operation.
 */

/**
 * Combines a caller signal with a timeout deadline.
 *
 * The returned signal aborts with the caller's reason when the caller
 * cancels, and with the `TimeoutError` DOMException when the deadline
 * expires.
 */
export function withDeadline(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const deadline = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}

function isTimeoutReason(reason: unknown): boolean {
  if (typeof reason !== "object" || reason === null) return false;
  return (reason as { name?: unknown }).name === "TimeoutError";
}

/**
 * True only when the caller cancelled.
 *
 * A signal that has not aborted, or one that aborted with the deadline's
 * `TimeoutError`, returns false so the caller can degrade instead of failing.
 */
export function callerAborted(signal: AbortSignal | undefined): boolean {
  if (!signal?.aborted) return false;
  return !isTimeoutReason(signal.reason);
}

/** True only when an aborted signal aborted because of the deadline's `TimeoutError`. */
export function isTimeoutAbort(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true && !callerAborted(signal);
}
