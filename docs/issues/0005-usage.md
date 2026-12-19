# #0005 [Web] Report flag usage

Type: Story
Points: 3
Status: Done

## What changes and why

Signalbox Stage 8 spec D3. The admin shows which flags are still read, so teams can find flags ready to remove from code. The browser is where most reads happen, so the provider counts them and reports the counts.

## Acceptance criteria

- Given a read of a flag the provider holds, then it is counted under the flag key and the served `variationIndex`; a served default (type mismatch, server error) or a value cached before 0.3.0 counts as `null`.
- Given a read before values arrive, or of a flag the provider doesn't hold, then nothing is counted.
- Given `usageIntervalMs` (default 60,000, at least 1,000), then counts are posted to `/client/v1/usage` with the client key on that interval, when the tab is hidden (`keepalive`) and on `onClose`. Nothing is sent when nothing was counted.
- Given a network error or `5xx`, then the counts are kept and added to the next report; given a `4xx`, they're dropped.
- Given more than 500 pairs, then they're split across reports. At most 1,000 pairs are kept.
- Given `usage: false`, then nothing is counted or sent.

## Self-review

- [x] `UsageCounter` and `UsageSender` tests, and 8 provider tests, all watched failing before the code existed
- [x] `FakeFetch` answers usage reports on a queue of their own (202 by default) and keeps them out of `requests`, so the existing tests are unchanged
- [x] The contract fixture carries `variationIndex`
- [x] `npm run check` green: 152 tests
- [x] README options table and Usage section, CHANGELOG, version 0.3.0
