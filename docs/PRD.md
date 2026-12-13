# PRD: pi-provider-kit

## Summary

Shared runtime library for the pi provider extensions: `pi-provider-opper`,
`pi-provider-local`, and future providers (halogen, strata). It owns the
generic provider-lifecycle code so each extension keeps only its config
loader, discovery adapters and persistence policy.

- pi floor: 1.8.0. Node floor: 22.19.0.
- Library only: it registers no provider and has no pi extension entry point.
- Consumers import it as an npm dependency (a version range).

## Problem

The 2026-12-12 five-way comparison showed every provider extension
re-implementing the same primitives: glob matching, credential narrowing,
deadline/abort classification, fetch-JSON error handling, complete-model
assembly and two-phase refresh bookkeeping. Divergence already caused real
bugs - a `/props` deadline treated as a caller abort (failing the refresh
instead of degrading), and single-element price arrays treated as scalars.
One owner removes that drift.

## Goals

- One implementation of each shared primitive, tested once.
- No dependency on `pi-coding-agent`: `pi-ai` types only.
- Consumers stay standalone pi extensions.
- No import-time side effects and no secrets in errors.

## Non-goals

- Reading config files, discovery adapters, persistence policy or provider
  registration - those stay in each extension.
- A pi extension entry point: pi never loads the kit directly.
- UI code.

## Requirements

- **K1.** `globMatch(pattern, value)`: `*` matches any run of characters
  (including none), `?` exactly one, case-sensitive full-string match; every
  other character is literal (regex metacharacters escaped). `**` gets no
  special meaning. `matchesAnyGlob(patterns, value)` is the plural form; an
  absent or empty list matches nothing.
- **K2.** Deadline helpers: `withDeadline(signal, timeoutMs)` returns
  `AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])`, or the timeout
  signal alone when `signal` is undefined; `abortKind(signal)` reports `"none"`,
  `"caller"` or `"timeout"`; `callerAborted(signal)` is true only for the
  `"caller"` kind; `isTimeoutAbort(signal)` is true only for the `"timeout"`
  kind (never for an unaborted signal). The reason-based split classifies the
  combined signal this helper builds: a deadline abort degrades, a caller abort
  stops the operation. A publish gate inspects the caller's own signal, where
  every abort - including a caller-imposed `TimeoutError` - means "do not
  publish".
- **K3.** `fetchJson<T>(fetchFn, url, options)` performs one GET with `signal`
  and optional headers and returns the parsed body. It throws `HttpError`
  (with status and url) for a non-2xx response and `MalformedJsonError` when
  the body is not JSON. Error messages never include headers or credentials.
  `fetchJsonWithResponse` returns status, headers and an optional body instead,
  for conditional requests (304/ETag) that must inspect the response.
- **K4.** `apiKeyOf(credential)` returns the non-empty key only for
  `type === "api_key"`, otherwise `undefined`.
- **K5.** Model assembly: `completeModel(fields)` returns a complete runtime
  model (id, name, api, provider, baseUrl, input, cost, contextWindow,
  maxTokens, reasoning) or throws on a missing required field or an invalid
  value, with the API
  as a generic parameter (`completeModel<"openai-completions">`);
  `clampMaxTokens(maxTokens, contextWindow)` returns `min(maxTokens, contextWindow)`.
- **K6.** Refresh bookkeeping: `storedModels(context)` returns a mutable copy
  of the stored models; `isStoredFresh(stored, ttlMs, now)` is false when
  `checkedAt` is missing, non-finite, or in the future; `publishCatalog(context, models, checkedAt, extra)`
  publishes a generation-checked persist entry; `publishFailedCheck(context,
  stored, checkedAt)` publishes `{ ...stored, checkedAt }` only when a stored
  entry exists (a first-run failure publishes nothing). Any abort of the
  caller signal publishes nothing, whatever its reason; a deadline on the
  combined signal is not a caller abort, so the degraded refresh still
  publishes. `storeExtras<T>(stored)` types provider-private fields persisted
  alongside the standard entry.
- **K7.** `pi-provider-kit/testing` exports `startMockServer(handler)` (a
  `node:http` server on an ephemeral localhost port with its URL, request log
  and idempotent close) and `jsonResponse(body, status?)`.
- **K8.** ESM TypeScript, `node --test` for tests and `tsc --noEmit` for
  typechecking. Every requirement is tested, against the mock server where
  network behavior is involved.
- **K9.** House style: LF, two-space indent, 120 columns, exactly one trailing
  newline.
- **K10.** Importing the package has no side effects: no network, filesystem or
  environment access at module scope.
- **K11.** `validateCompat(value, label)` checks an OpenAI-completions compat object
  field by field against pi-ai's schema and returns the accepted fields plus a
  list of issues; `describeError(error)` formats an unknown error, keeping an
  `Error` cause.

## Success criteria

- Each helper has a passing test and can replace its local copies in both
  provider extensions.
- No source file imports from `@earendil-works/pi-coding-agent`.
- `make check` passes.
