# #0003 [Web] Stream flag changes

Type: Story
Points: 5
Status: Done

## What changes and why

Stage 6 (`../Api/docs/superpowers/specs/2026-12-19-signalbox-streaming-design.md`): with the new `streaming` option, the provider listens to the API's `GET /client/v1/stream` and evaluates again the moment the API says its environment's flags changed. Polling stays on as the fallback. The client key goes in a header (`fetch` and a small SSE parser, not `EventSource`).

## Acceptance criteria

- Given `streaming: true`, when the provider starts, then it opens the stream with `X-Client-Key` and `Accept: text/event-stream`.
- Given a `changed` event, when it arrives, then the provider polls at once; if a poll is in flight, one more runs straight after it.
- Given the stream ends or fails, when it does, then the provider reconnects after 1 s, doubling to 30 s, and polls once it is back.
- Given a 401 or 403, when the stream is refused, then the provider stops streaming and keeps polling.
- Given no bytes for 45 s, when the connection is silent, then the provider drops it and reconnects.
- Given the tab is hidden, when it hides, then the stream closes, and it reopens when the tab is visible.
- Given stream problems, when they happen, then the provider's status doesn't change.
- Given `streaming` is not set, when the provider starts, then no stream is opened.

## Audit events

None.

## Self-review

- [x] Typecheck and lint pass with zero warnings (`npm run typecheck`, `npm run lint`)
- [x] All tests pass (`npm test`): 131/131
- [x] New behaviour has tests: every acceptance criterion above has a provider test, plus parser, backoff and stream tests and an OpenFeature integration test
- [x] No secrets, client keys or real data; nothing logs a client key or context value (the key travels in a header, never the URL)
- [x] `npm audit --omit=dev` reports no vulnerabilities
- [x] New packages are permissive (MIT, BSD, Apache-2.0) and recorded in `THIRD_PARTY_NOTICES`: none added
- [x] AGENTS.md conventions followed
- [x] `CHANGELOG.md` updated

Tested with `npm run check`, plus a live run of the built package against the local API with `streaming: true`: saving `new-checkout` arrived as `ConfigurationChanged` 28 ms after the save, and the flag was restored afterwards.
