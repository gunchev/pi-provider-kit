# pi-provider-kit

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

Requires Node 22.19+ and pi 1.8.0.

The package ships TypeScript sources (`exports` point at `src/*.ts`): consume it
through pi's TypeScript loader or a local `file:` symlink. Plain Node cannot
type-strip a package installed inside `node_modules`.

Publishing is therefore ordered: build the kit to JavaScript plus `.d.ts` and
publish it first; only then may `pi-provider-opper` and `pi-provider-local`
replace their `file:../pi-provider-kit` dependency with a version range (their
`make publish` refuses a `file:` spec, which npm would otherwise ship as-is).

## License

MIT
