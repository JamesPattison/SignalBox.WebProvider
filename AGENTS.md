# AGENTS.md — signalbox-web-provider

> **Signalbox** by **Pattisoft**. This repository holds the npm package `@pattisoft/signalbox-web-provider`: the OpenFeature web provider that React and Angular apps use to read Signalbox flags. The API, the product docs (design brief, decisions, threat model) and the end-to-end demo instructions live in `signalbox-api` (`..\Api`).

> Canonical copy: signalbox-api AGENTS.md › Standing orders. Keep this section in step with it.

## Standing orders

These apply to every task. If a request conflicts with one, say so and ask; don't quietly pick one.

### Work tracking

- Every change starts from an issue in the tracker. Nothing is built without one.
- Work is a **Story**, estimated when it's created with Story Points 1, 2, 3, 5 or 8. A real defect is a **Bug**: record who found it, leave it unestimated, and never convert it to a Story. Don't create "Task" issues.
- Each Story has a plain description of what changes and why, and **Given / When / Then** acceptance criteria. A change that spans areas gets one Story per area, titled `[DB] ...`, `[API] ...`, `[Web] ...`, `[Core] ...`.
- A design change gets **new** issues. Never retitle, rewrite or reopen an existing issue; touch one only to change its status, or when the developer names it. A replaced issue is closed as superseded, with a comment linking its replacement.
- Keep status in step with the work: **In Progress** when you start it or open its PR, **Done** when every PR for it has merged.
- A finished change gets its issue, commit and PR in the same session. Never leave finished work uncommitted.
- Until a GitHub remote exists, Stories live in this repository's `docs/issues/` and PRs are local squash-merges — see `docs/sdlc.md`. Cross-repository references use `pattisoft/<repo>#<n>`.

### Branches, commits and PRs

- `master` is the default branch (protected once a remote exists). Branch from it as `feature/<issue>-<short-name>` (`bugfix/<issue>-<short-name>` for a Bug).
- PR title: `#<issue> | <what changes, as a plain sentence> (Core|DB|API|Web)`.
- Within a change the order is DB migration, then API, then web. A web PR merges only after the API it needs has merged.
- Fill in the PR template: what changed, why, how it was tested, security impact, linked issue. Write the description to a file and pass it by path; then read the PR back to check it.
- Commits are signed and use Conventional Commit messages (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- Merge only when every required check is green and the review is done: **squash**, delete the source branch, merge message `<PR title> (#<n>)`. Never set auto-complete.
- No one approves their own PR. While there's only one developer, the self-review checklist in the PR template is mandatory and recorded on the PR (see `docs/sdlc.md`).
- After every push, read the PR's review and code-scanning threads. Fix real findings; reply on the thread when something is by design. If a check still fails because something is by design, ask the developer before merging.
- A red build: fix review comments first, then failing tests, then coverage.
- One issue per PR. Keep PRs small enough to review in one sitting.
- Whenever you mention a PR, a CI run or anything a person must act on, give its full link.

### Environments, data and secrets

- This product runs **locally only** for now. Never deploy anything, and never run infrastructure tools (`terraform apply` and the like).
- Seed and test data are **fake**. Never put real customer data, real user data, or anything from any employer's systems, code, tickets or documents into this repo.
- The **Demo** project in the local database is safe to reset and reseed. Never reset a database you didn't create.
- Never print or commit secrets, keys or connection strings. Locally they live in an uncommitted `.env`.

### Built to be licensed

Signalbox starts as a local demo but may be licensed and installed by customers on their own infrastructure. Every change must keep that possible:

- One customer per install, with their own database. No multi-tenancy, no Pattisoft-hosted dependency, no data leaving the install.
- All configuration from environment variables or config files. Never hard-code hosts, ports, origins, identity providers or connection strings.
- Migrations are forward-only and safe to run on an existing install. Never edit a merged migration.
- No telemetry, analytics or update checks unless a setting turns them on, off by default.
- Licensing code, when it arrives, lives behind one interface. **Flag evaluation must never fail or degrade because of licensing.** Development runs with a built-in development licence.

### Local working copy

- Branch in place. No git worktrees and no new top-level folders.
- Another session or person may have uncommitted work in the checkout. Don't stash, reset or switch branches away from it: stage only your own files by name, or ask.

### Dependencies and licensing

This product will be sold, so every dependency must be safe to ship.

- The product is proprietary: `LICENSE` reads `Copyright (c) 2026 Pattisoft. All rights reserved.` Never add an open-source licence file, licence headers that contradict it, or code you can't relicense.
- Only add packages under permissive licences: MIT, BSD, Apache-2.0. Record each new one in `THIRD_PARTY_NOTICES` in the same PR.
- **Banned:** anything GPL, AGPL, RPL or commercial-only; MediatR 13+; AutoMapper 15+; FluentAssertions 8+; MassTransit 9+. Use AwesomeAssertions for assertions.
- Never copy code from Unleash (AGPLv3) or Flipt v2 (Fair Core License). Code from MIT/BSD/Apache projects may be adapted with attribution in `THIRD_PARTY_NOTICES`.

### Tests

- Agents write tests themselves in the main session, not through sub-agents, and run them before raising the PR.
- Names say what things are (`OtherProjectId`, `AliceUserKey`, `CheckoutFlagKey`), never `T1`, `R1` or `A1` shorthand. Every fixture property gets a doc comment.

### Wording

Use the product's vocabulary consistently in code, UI text, issues and docs:

| Say | Not |
| --- | --- |
| flag | toggle, switch, feature |
| variation | value, option (for a flag's possible values) |
| rule, clause | condition, filter |
| segment | group, audience |
| project, environment | app, stage |
| client key | API key, token (for browser keys) |
| evaluation context | user object, attributes bag |

---

## 1. What this package is

A client-side OpenFeature provider (`runsOn: 'client'`). It posts the evaluation context to the API's `POST /client/v1/evaluate` with the environment's client key, holds the returned values, polls for changes (ETag and `304`), refreshes when the tab becomes visible, and keeps the last values in `localStorage` so an app still shows them when the API is unreachable. Evaluation happens on the server: the browser never sees rules, segments or other users' keys.

The wire contract is defined by the API (`Signalbox.Contracts/Client`). A contract change lands in `signalbox-api` first; this package follows (decisions P3: a web change merges only after the API change it needs).

## 2. Layout

```
src/
  index.ts                    public exports only
  SignalboxWebProvider.ts     the provider: lifecycle, polling, events
  SignalboxProviderOptions.ts
  resolution/                 wire flag → OpenFeature ResolutionDetails
  http/                       one round trip to the evaluate endpoint
  cache/                      last known values in storage
  polling/                    timer chain and tab visibility
  wire/                       the API's response types
test/                         mirrors src/; fakes/ holds fetch, storage and document fakes
docs/                         sdlc.md, threat-model.md, issues/
```

## 3. Web conventions

- Strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). ESM only. Named exports only, no default exports.
- One exported class, function or type per file, named after it.
- Functions and methods of about 20 lines at most (ESLint `max-lines-per-function` enforces it in `src/`).
- **No logging.** No `console.*` anywhere in `src/` (ESLint `no-console: error`). Never put client keys or evaluation context values in an error message, a storage key or a thrown error.
- Every browser API (`fetch`, `localStorage`, `document`, timers) is reached through an injected dependency with a browser default, so tests run in Node without a DOM.
- Storage access is always wrapped in try/catch: blocked, full or corrupt storage must never throw out of the provider.
- The provider never rejects or throws from an evaluation method; errors become the caller's default value with an OpenFeature error code.
- Public API changes follow semver and get a `CHANGELOG.md` line. Breaking `@pattisoft/signalbox-web-provider` without a version bump is forbidden.

## 4. Testing

- Vitest, in `test/`, mirroring `src/`. Browser APIs are faked (`test/fakes/`), never the code under test.
- Test names read `method_withCondition_shouldExpectation`. Each test has `// Arrange`, `// Act`, `// Assert` comments.
- Names say what things are (`AliceContext`, `CheckoutFlagKey`), never `t1` or `a1`.
- `test/fixtures/evaluate-response.json` is a response captured from the real API; the contract test keeps it parseable. Recapture it when the API contract changes.

## 5. Build, run, test

```bash
npm ci
npm run check      # typecheck, lint (0 warnings), tests, npm audit
npm run build      # dist/: ES2022 ESM + .d.ts
```

Linking into the samples before anything is published (nothing is published while the product is local-only):

```bash
npm run build && npm link
# then in Samples/react-app or Samples/angular-app:
npm link @pattisoft/signalbox-web-provider
```

## 6. Anti-patterns — do NOT do these

- `console.*`, or a client key or context value in any message, key or log.
- Reading `localStorage`, `document` or global `fetch` directly instead of through the injected dependency.
- `setInterval` for polling (requests can overlap); use the `Poller`'s timer chain.
- Applying a response after the context it was requested for has changed.
- Running `npm publish` or the publish workflow.
- Adding a dependency to `dependencies`: the package has none at runtime besides its OpenFeature peer.

## 7. When in doubt

Read the API's `docs/design-brief.md` and `docs/superpowers/specs/2026-12-18-signalbox-v1-decisions.md`. If a request conflicts with a standing order, say so and ask.
