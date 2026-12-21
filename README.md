# pi-provider-kit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

Shared provider-lifecycle helpers for pi provider extensions
(`pi-provider-opper`, `pi-provider-local`, and future providers such as halogen and strata).

The kit is a library, not a pi extension: it registers no provider and has no
extension entry point. Each consumer keeps its own config loader, discovery
adapters and persistence policy, and imports the generic pieces from here:

- glob matching (`*`, `?`, full string, case-sensitive)
- deadline/abort classification (timeout degrades, caller abort stops)
- fetch-JSON with classified HTTP and malformed-body errors
- API-key credential narrowing
- complete runtime model assembly and max-token clamping
- two-phase refresh bookkeeping (stored copy, TTL, catalog/failure publishing)
- compat validation and error formatting (`validateCompat`, `describeError`)
- a mock HTTP server for tests (`pi-provider-kit/testing`)

Specification: [docs/PRD.md](docs/PRD.md).

## Development

```sh
make setup   # dev dependencies
make link    # point node_modules at the installed pi
make check   # typecheck + tests
make build   # compile src/ to dist/ (what consumers resolve)
```

Consumers resolve this package through `dist/`, so run `make build` after
changing `src/`; `make pack` and `make publish` build automatically.

Requires Node 22.19+ and pi 1.8.0 or newer (developed against
<!-- tested-pi -->1.10.0<!-- /tested-pi -->).

The published package ships `dist/` (JavaScript plus `.d.ts`): plain Node
cannot type-strip a package installed inside `node_modules`. Consumers depend
on a version range, and their `make publish` (and `npm publish`, through
`prepublishOnly`) refuses any `file:` spec.

## Roadmap

- **1.0.0 - DoS protection and hardening.** Cap the maximum response size
  `fetchJson` accepts, validate every model and compat field against its
  allowed range and length, and reject oversized or adversarial payloads
  before they are assembled into a runtime model.

## License

[MIT + NO CLAUDE (MITNC-1.0)](LICENSE) — MIT-style terms for everyone except Anthropic, PBC (and
its affiliates, personnel acting for it, and its crawlers, models and training/evaluation
pipelines). Source-available, not OSI open source; the license text is the [LICENSE](LICENSE)
file.
