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

/** How a signal ended: still open, cancelled by its owner, or expired on a deadline. */
export type AbortKind = "none" | "caller" | "timeout";

function isTimeoutReason(reason: unknown): boolean {
  if (typeof reason !== "object" || reason === null) return false;
  return (reason as { name?: unknown }).name === "TimeoutError";
}

/**
 * Classifies the abort reason of a signal.
 *
 * Only the combined signal built by {@link withDeadline} may report
 * `"timeout"`: a publish gate sees the caller's own signal, where every abort
 * - including a caller-imposed `TimeoutError` - means "stop", so it must test
 * for `"none"` instead of distinguishing the two.
 */
export function abortKind(signal: AbortSignal | undefined): AbortKind {
  if (!signal?.aborted) return "none";
  return isTimeoutReason(signal.reason) ? "timeout" : "caller";
}

/**
 * True only when the caller cancelled.
 *
 * A signal that has not aborted, or one that aborted with the deadline's
 * `TimeoutError`, returns false so the caller can degrade instead of failing.
 * This classification belongs to the combined {@link withDeadline} signal.
 */
export function callerAborted(signal: AbortSignal | undefined): boolean {
  return abortKind(signal) === "caller";
}

/** True only when an aborted signal aborted because of the deadline's `TimeoutError`. */
export function isTimeoutAbort(signal: AbortSignal | undefined): boolean {
  return abortKind(signal) === "timeout";
}
