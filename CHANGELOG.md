# Changelog

All notable changes to `@pattisoft/signalbox-web-provider` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-19

### Added

- #0002 `SignalboxWebProvider`: an OpenFeature web provider that posts the evaluation context to `POST /client/v1/evaluate`, polls with `If-None-Match`, refreshes when the tab becomes visible, caches the last values per context in `localStorage`, drops responses for a context that has changed, and reports `ConfigurationChanged`, `Stale` and `Ready`.
- #0001 The repository: licence, AGENTS.md, SDLC docs, local issue tracking, TypeScript, ESLint and Vitest tooling, and CI and publish workflows ready for when a remote exists.
