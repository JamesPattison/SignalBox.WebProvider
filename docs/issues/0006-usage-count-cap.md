# #0006 [Web] Cap usage counts at the API's limit

Type: Bug
Found by: Stage 8 final review
Status: Done

## What changes and why

The API refuses a usage report if any entry's count is over 1,000,000, and the provider drops a refused report. Counts kept through a long API outage could pass that limit and make every later report fail, so the flag looked unused in the admin. Counts are now capped at 1,000,000 per entry: the flag is still marked used, and its read count is a lower bound.

## Acceptance criteria

- Given a flag read 2,500,000 times since the last report, when the report is taken, then its entry's count is 1,000,000.

## Self-review

- [x] Test written first and seen to fail: `caps a count at the API limit of 1,000,000`
- [x] `npm run check` green: 153 tests
- [x] Version 0.3.1, `CHANGELOG.md` updated, package packed
