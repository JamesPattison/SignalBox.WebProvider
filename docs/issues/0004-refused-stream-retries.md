# #0004 [Web] A refused stream retries when the tab is shown again

Type: Bug
Found by: Stage 6 final review
Status: Done

## What changes and why

The spec and README say a `401` or `403` stops streaming for the life of the provider. But a refusal only marked the stream stopped, so the next time the tab became visible the provider opened it again: one refused request per tab show. A refusal now lasts for good; polling carries on.

## Acceptance criteria

- Given the stream was refused with `401`, when the tab is hidden and shown again, then no new stream request is sent and the provider still fetches.

## Audit events

None.

## Self-review

- [x] Typecheck and lint pass with zero warnings
- [x] All tests pass (`npm test`): 132/132
- [x] New behaviour has tests: `streaming_on401ThenTabShownAgain_shouldNotOpenStreamAgain` failed before the fix (two stream requests) and passes after
- [x] No secrets, client keys or real data; nothing logs a client key or context value
- [x] `npm audit --omit=dev` reports no vulnerabilities
- [x] New packages: none
- [x] AGENTS.md conventions followed
- [x] `CHANGELOG.md` updated
