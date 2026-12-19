# @pattisoft/signalbox-web-provider

The OpenFeature web provider for **Signalbox**, Pattisoft's self-hosted feature flag service. React and Angular apps use it through OpenFeature's React and Angular SDKs: the provider sends the evaluation context to the Signalbox API, holds the flag values it gets back, polls for changes and keeps the last values in `localStorage`.

The API, the product docs and the end-to-end demo instructions are in the `signalbox-api` repository (`../Api`).

## Prerequisites

- Node.js 22.12 or later

## Build and test

```bash
npm ci
npm run check   # typecheck, lint, tests, npm audit
npm run build   # writes dist/
```

See [AGENTS.md](AGENTS.md) for conventions and [docs/sdlc.md](docs/sdlc.md) for how changes are made.
