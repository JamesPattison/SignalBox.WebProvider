# Changelog

All notable changes to `@pattisoft/signalbox-web-provider` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.1] - 2026-12-19

### Fixed

- A flag read more than 1,000,000 times between reports is reported as 1,000,000 instead of making the API refuse the whole report, which marked busy flags unused. (#0006)

## [0.3.0] - 2026-12-19

### Added

- #0005 Flag usage: the provider counts reads by flag and served variation and reports them to `POST /client/v1/usage` every `usageIntervalMs` (default 60,000), when the tab is hidden and on `onClose`. Counts only, never context; at most 1,000 pairs; kept on network errors and `5xx`, dropped on `4xx`. `usage: false` turns it off. Evaluate responses' `variationIndex` is read when present (API 0.8.0).

## [0.2.1] - 2026-12-19

### Fixed

- #0004 A `401` or `403` on the change stream now stops streaming for the life of the provider, as documented; before, showing the tab again opened the stream again.

## [0.2.0] - 2026-12-19

### Added

- #0003 `streaming` option (default `false`): keeps a change stream open to `GET /client/v1/stream` and fetches as soon as a flag changes. Reconnects with backoff from 1 s to 30 s, reconnects after 45 s of silence, stops on `401`/`403`, closes while the tab is hidden, and never changes the provider's status. Polling stays on as the fallback.

## [0.1.0] - 2026-12-19

### Added

- #0002 `SignalboxWebProvider`: an OpenFeature web provider that posts the evaluation context to `POST /client/v1/evaluate`, polls with `If-None-Match`, refreshes when the tab becomes visible, caches the last values per context in `localStorage`, drops responses for a context that has changed, and reports `ConfigurationChanged`, `Stale` and `Ready`.
- #0001 The repository: licence, AGENTS.md, SDLC docs, local issue tracking, TypeScript, ESLint and Vitest tooling, and CI and publish workflows ready for when a remote exists.
