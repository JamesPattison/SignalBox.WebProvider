# #0001 [Web] Set up the repository, its tooling and its SDLC docs

Type: Story
Points: 2
Status: Done

## What changes and why

`signalbox-web-provider` is a new repository (decisions P1). Before any provider code, it needs the same governance as `signalbox-api`: the proprietary licence, AGENTS.md with the standing orders, the SDLC document, local issue tracking, and a single local quality gate (`npm run check`) that typechecks, lints, tests and audits. CI and publish workflows are written now so they work the day a remote exists; neither runs while the product is local-only.

## Acceptance criteria

- Given a fresh clone, when `npm ci && npm run check` runs, then typecheck, lint (zero warnings), tests and `npm audit --omit=dev` all pass.
- Given the repository, when its files are listed, then `LICENSE`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES`, `docs/sdlc.md`, `docs/issues/` and `.github/` (CI, publish, PR template, Dependabot) exist.
- Given every installed package, when its licence is checked, then it is MIT, BSD, Apache-2.0 or ISC, and every direct dependency is recorded in `THIRD_PARTY_NOTICES`.
- Given `src/`, when it contains `console.log`, then lint fails.

## Audit events

None.

## Self-review

- [x] Typecheck and lint pass with zero warnings (`npm run typecheck`, `npm run lint`)
- [x] All tests pass (`npm test`): the import smoke test, 1/1
- [x] New behaviour has tests: lint rejecting `console.log` in `src/` was checked by hand with a probe file
- [x] No secrets, client keys or real data; nothing logs a client key or context value
- [x] `npm audit --omit=dev` reports no vulnerabilities
- [x] New packages are permissive (MIT, BSD, Apache-2.0) and recorded in `THIRD_PARTY_NOTICES`: every installed package swept; transitive dev-only exceptions (argparse Python-2.0, lightningcss MPL-2.0) recorded
- [x] AGENTS.md conventions followed
- [x] `CHANGELOG.md` updated

Tested with `npm ci && npm run check` on Node 22.12.
