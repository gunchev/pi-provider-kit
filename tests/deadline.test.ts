import assert from "node:assert/strict";
import { test } from "node:test";

import { abortKind, callerAborted, isTimeoutAbort, withDeadline } from "../src/index.ts";

function abortedReason(signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) return Promise.resolve(signal.reason);
  return new Promise((resolve) => {
    signal.addEventListener("abort", () => resolve(signal.reason), { once: true });
  });
}

test("deadline: a timeout aborts with the TimeoutError DOMException", async () => {
  const signal = withDeadline(undefined, 5);
  const reason = await abortedReason(signal);
  assert.ok(reason instanceof DOMException);
  assert.equal((reason as DOMException).name, "TimeoutError");
  assert.equal(callerAborted(signal), false);
  assert.equal(isTimeoutAbort(signal), true);
});

test("deadline: the caller's abort reason wins over a later deadline", async () => {
  const controller = new AbortController();
  const signal = withDeadline(controller.signal, 60_000);
  controller.abort(new Error("operator cancelled"));
  assert.equal(signal.aborted, true);
  assert.equal((signal.reason as Error).message, "operator cancelled");
  assert.equal(callerAborted(signal), true);
  assert.equal(isTimeoutAbort(signal), false);
});

test("deadline: an already-aborted caller signal is propagated", () => {
  const controller = new AbortController();
  controller.abort(new Error("already gone"));
  const signal = withDeadline(controller.signal, 60_000);
  assert.equal(signal.aborted, true);
  assert.equal(callerAborted(signal), true);
});

test("deadline: an unaborted signal is neither a caller abort nor a timeout", () => {
  const controller = new AbortController();
  assert.equal(callerAborted(controller.signal), false);
  assert.equal(isTimeoutAbort(controller.signal), false);
});

test("deadline: undefined signals are classified as neither", () => {
  assert.equal(callerAborted(undefined), false);
  assert.equal(isTimeoutAbort(undefined), false);
  assert.equal(abortKind(undefined), "none");
});

test("deadline: abortKind names the three endings", async () => {
  const open = new AbortController();
  assert.equal(abortKind(open.signal), "none");
  open.abort();
  assert.equal(abortKind(open.signal), "caller");
  // A caller may impose its own TimeoutError; only the reason is classified here,
  // which is why a publish gate tests for "none" instead.
  const timedOut = AbortSignal.timeout(0);
  await abortedReason(timedOut);
  assert.equal(abortKind(timedOut), "timeout");
});
