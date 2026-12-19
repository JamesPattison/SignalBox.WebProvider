# #0002 [Web] Add the Signalbox OpenFeature web provider

Type: Story
Points: 5
Status: Done

## What changes and why

React and Angular apps read flags through OpenFeature, so moving off LaunchDarkly is a provider swap (design brief, "Clients"). This adds `SignalboxWebProvider`: it posts the evaluation context to `POST /client/v1/evaluate` with the environment's client key, serves the returned values, polls for changes with `If-None-Match`, refreshes when the tab becomes visible, and caches the last values in `localStorage` per context so an app keeps working while the API or its database is down (demo script step 6).

## Acceptance criteria

- Given the API serves `new-checkout = true` for Alice, when an app calls `getBooleanValue('new-checkout', false)` after `setProviderAndWait`, then it gets `true` with the server's variant and reason.
- Given a flag changes on the server, when the next poll returns it, then `ConfigurationChanged` fires with that flag's key, and nothing fires on a `304`.
- Given the API is unreachable and values for this context are cached, when the app starts, then it serves the cached values with reason `CACHED`.
- Given the API is unreachable and nothing is cached, when the app starts, then the provider reports an error and every flag returns the caller's default.
- Given a request for Alice is in flight, when the context changes to Bob, then Alice's response is never served or cached for Bob.
- Given a flag value of the wrong type, an unknown flag or a server-side error, when it is resolved, then the caller's default is returned with `TYPE_MISMATCH`, `FLAG_NOT_FOUND` or the server's error code.
- Given a context without a `targetingKey`, when the provider starts, then it sends no request and flags return defaults with `TARGETING_KEY_MISSING`.
- Given storage that is blocked, full or corrupt, when the provider reads or writes the cache, then nothing throws.
- Given any path, when the provider runs, then it writes nothing to the console and never stores the client key or raw context values.

## Audit events

None (no server writes).

## Self-review

- [x] Typecheck and lint pass with zero warnings (`npm run typecheck`, `npm run lint`)
- [x] All tests pass (`npm test`): 97/97 (resolution, HTTP, cache, polling, provider, SDK integration, contract)
- [x] New behaviour has tests: every acceptance criterion above has at least one test; the stale-response guard was mutation-checked
- [x] No secrets, client keys or real data; nothing logs a client key or context value (ESLint `no-console: error`; storage keys are hashes)
- [x] `npm audit --omit=dev` reports no vulnerabilities
- [x] New packages are permissive (MIT, BSD, Apache-2.0) and recorded in `THIRD_PARTY_NOTICES`: none added
- [x] AGENTS.md conventions followed
- [x] `CHANGELOG.md` updated

Tested with `npm run check`, plus a live run of the built package through the OpenFeature SDK against the local API: turning `new-checkout` off arrived as `ConfigurationChanged` in under a second, a user switch refetched, `304` and the CORS preflight behaved. The contract fixture was captured from that API. A fresh whole-branch review found two Important issues (no Stale after a cached start-up; no requests without Web Crypto); both were fixed test-first, along with scoping the cache per environment.
