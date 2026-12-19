# Threat model — @pattisoft/signalbox-web-provider

The provider runs inside a customer's web page. It sends the evaluation context to the Signalbox API and keeps what comes back. The API's own threat model (`signalbox-api/docs/threat-model.md`) covers the server side of this boundary: client keys, origin checks, ETags and request limits.

Reviewed at the end of every stage, and in any change that adds a request, a stored value or a new browser API (see [sdlc.md](sdlc.md)).

## Assets

| Asset | Where it lives | Sensitivity |
| --- | --- | --- |
| Client key | The app's bundle and each request's `X-Client-Key` header | Public by design (like a LaunchDarkly client-side ID): it identifies an environment and the API accepts it only from that key's allowed origins. It grants read access to client-side flags only. |
| Evaluation context | Memory; each request body | The app's own user data (targeting key, attributes). The provider never logs it or stores it raw. |
| Served flag values | Memory; `localStorage` under `<namespace>:<sha-256 of API, client key and context>` | Low: values the page shows anyway. |

## Trust boundaries

1. **Page ↔ API.** The provider trusts the API it was configured with over HTTPS (in production). Responses are still validated, because a proxy or a broken deployment can return anything.
2. **Provider ↔ other scripts on the page.** Every script on the same origin can read and write `localStorage` and replace `fetch`. The provider can't defend against a hostile script on its own page, and doesn't try to.

## Threats and mitigations

| STRIDE | Threat | Mitigation | Proved by |
| --- | --- | --- | --- |
| Spoofing | A user edits the context (for example claims `plan: pro`) to get a flag value | Out of scope by design: the context comes from the browser. **Flags must never gate security or permissions** (design brief, architecture point 1); README says so. | — |
| Tampering | A hostile or broken `200` body (HTML from a proxy, missing `flags`, wrong field types) breaks the app | The body's shape is checked; anything else counts as a failed poll and the last values are kept | `parseEvaluateBody.test.ts`, `EvaluateClient.test.ts` › `evaluate_withNonJson200_shouldReturnFailed`, `…withMalformedBody200…` |
| Tampering | A flag value of the wrong type, or a non-finite number, reaches app code | Wrong types and non-finite numbers return the caller's default with `TYPE_MISMATCH` / `PARSE_ERROR` | `resolveFlag.test.ts` |
| Tampering | Corrupt or hand-edited `localStorage` breaks start-up | Stored entries are parsed in try/catch and shape-checked; anything else reads as empty | `FlagCache.test.ts` › `read_withCorruptJson…`, `read_withWrongShape…` |
| Information disclosure | User A's values are shown to user B after a switch on a shared machine | Each context has its own session; a response for an ended session is dropped and never cached; cache entries are keyed by a hash of the API, client key and whole context, and only the current one is kept | `SignalboxWebProvider.test.ts` › `onContextChange_withRequestInFlight_shouldDiscardOldResponse`, `FlagCache.test.ts` › `write_withNewFingerprint_shouldRemovePreviousEntry` |
| Tampering | Values cached for one environment are served for another (dev and prod keys on one origin) | The cache key hashes the API base URL and client key with the context | `contextFingerprint.test.ts` › `contextFingerprint_withSameContextOtherClientKey_shouldDiffer`, `SignalboxWebProvider.test.ts` › `initialize_withCacheFromOtherClientKey_shouldNotServeIt` |
| Information disclosure | Context values or the client key leak through logs or storage | No logging at all (ESLint `no-console: error`); storage keys are SHA-256 fingerprints; option errors name the option, never its value | `contextFingerprint.test.ts` › `…shouldNotContainRawValues`, `SignalboxWebProvider.test.ts` › `initialize_withFetchOk_shouldCacheUnderContextFingerprintOnly`, `constructor_withInvalidOption_shouldNotEchoClientKey` |
| Denial of service | The API is down, slow or the database is unavailable | Requests time out (default 10 s, held by a strong timer); last values keep serving from memory and from the cache across reloads; polls never overlap | `EvaluateClient.test.ts` › `…withTimeoutElapsed…`, `…withGarbageCollectionDuringRequest…`, `SignalboxWebProvider.test.ts` › `initialize_withFetchFailingAndCachedFlags_shouldServeCachedValues`, `Poller.test.ts` › `Poller_whenRunIsSlow_shouldNotOverlap` |
| Denial of service | Web Crypto is missing (insecure origin), so hashing the cache key throws | The session runs uncached and still fetches and polls | `SignalboxWebProvider.test.ts` › `initialize_withoutWebCrypto_shouldStillFetchAndPoll` |
| Denial of service | Blocked or full storage (private browsing, quota) throws | Every storage call is wrapped; caching silently turns off | `FlagCache.test.ts` › `read_withStorageThrowing…`, `write_withStorageThrowing…` |
| Denial of service | Many tabs or users hammer the API | Polling defaults to 60 s, minimum 1 s; unchanged polls are `304`s with no body | `SignalboxWebProvider.test.ts` › `constructor_withPollIntervalBelowOneSecond_shouldThrow`, `poll_afterInterval_shouldSendIfNoneMatchWithLastEtag` |
| Tampering | A hostile stream (from a proxy or a broken API) sends forged or malformed events | The stream carries no values: any `changed` notice only triggers a normal fetch, whose body is checked as above; unknown events and malformed data are ignored | `EventStreamParser.test.ts`, `SignalboxWebProvider.test.ts` › `streaming_onChanged_shouldPollAtOnce` |
| Information disclosure | The client key leaks through URLs (server logs, history, referrers) | The stream sends the key in the `X-Client-Key` header, never the query string | `ChangeStream.test.ts` › `start_shouldSendKeyHeaderAndAcceptEventStream` |
| Denial of service | Many tabs reconnect in a tight loop while the API is down, or a revoked key retries for ever | Reconnects back off from 1 s doubling to 30 s; `401`/`403` stops streaming; hidden tabs close their stream; the API caps open streams and answers `503` with `Retry-After` | `Backoff.test.ts`, `ChangeStream.test.ts` › `streamEnd_shouldReconnectAfter1sThen2s`, `status401_shouldNotReconnect`, `SignalboxWebProvider.test.ts` › `streaming_whenTabHidden_shouldCloseStreamAndReopenWhenVisible` |
| Denial of service | A proxy holds the stream open but stops passing data, so changes stop arriving | No data for 45 s (heartbeats come every 15 s) aborts and reconnects; polling continues as the fallback | `ChangeStream.test.ts` › `silenceFor45s_shouldAbortAndReconnect`, `SignalboxWebProvider.test.ts` › `streaming_withNoDataFor45s_shouldReconnect` |

## Gaps

- **No response integrity beyond TLS.** Responses aren't signed; a compromised API or TLS-terminating proxy can serve any values. Acceptable while flags never gate security.
- **Same-origin scripts can tamper with the cache** and with `fetch`. Out of reach for any library on the page.
- **Hashed keys are not secret.** The storage key is an unsalted SHA-256 of the API, client key and context. Someone with access to the browser profile who can guess a low-entropy context (an email address) can confirm it. The last user's entry also stays in storage after logout until the next user's values replace it.
- **The context in the request body is visible to anything that can see the request** (browser devtools, proxies). Apps shouldn't put secrets in the evaluation context; README says so.
- **Streaming adds nothing to integrity.** A forged `changed` notice can only make the provider fetch early; with `streaming` off, changes arrive within the poll interval.
