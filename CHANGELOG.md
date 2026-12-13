# Changelog

All notable changes to this project are documented here.

## Unreleased

- Added `make preflight` (pi version, cross-repo sync, reserved ids, docs links)
  and `make sync-pi`.
- Documented the release procedure in AGENTS.md and added a 1.0.0 roadmap
  (DoS protection: response-size caps, field range/length validation, hardening).

## 0.1.1 - 2026-12-13

- Published the compiled package (`dist/`, JavaScript plus `.d.ts`).
- Hardened `completeModel` and the mock server, and redacted URLs in errors.
- Added `fetchJsonWithResponse`, `matchesAnyGlob`, `storeExtras`,
  `validateCompat` and `describeError`.

## 0.1.0 - 2026-12-13

- First release: glob matching, deadline/abort classification, fetch-JSON,
  credential narrowing, model assembly, refresh bookkeeping and the mock
  HTTP server.
