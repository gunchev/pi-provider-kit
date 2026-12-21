# Changelog

All notable changes to this project are documented here.

## 0.1.3 - 2026-12-21

- Relicensed from MIT to MIT + NO CLAUDE (MITNC-1.0): MIT-style terms for
  everyone except Anthropic, PBC, its affiliates and personnel, and its crawlers,
  models and training/evaluation pipelines. Source-available, not OSI open source;
  the package metadata now reads `SEE LICENSE IN LICENSE`.

## 0.1.2 - 2026-12-13

- Added `make preflight` (pi version, cross-repo sync, reserved ids, docs links)
  and `make sync-pi`.
- Documented the release procedure in AGENTS.md and added a 1.0.0 roadmap
  (DoS protection: response-size caps, field range/length validation, hardening).
- Hardened the preflight range checks and corrected this changelog's
  attribution (0.1.0 was never published).

## 0.1.1 - 2026-12-13

First published release.
- glob matching, deadline/abort classification, fetch-JSON, credential
  narrowing, model assembly, refresh bookkeeping and the mock HTTP server.
- `fetchJsonWithResponse`, `matchesAnyGlob`, `storeExtras`, `validateCompat`
  and `describeError`.
- The published tarball ships `dist/` (JavaScript plus `.d.ts`).

## 0.1.0 - 2026-12-13

Local tag only; this version was never published to npm.
