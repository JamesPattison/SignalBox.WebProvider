# @pattisoft/signalbox-web-provider

The OpenFeature web provider for **Signalbox**, Pattisoft's self-hosted feature flag service. React and Angular apps use it through OpenFeature's React and Angular SDKs. The provider sends the evaluation context to the Signalbox API, holds the flag values it gets back, polls for changes and keeps the last values in `localStorage`.

The API, the product docs and the end-to-end demo instructions are in the `signalbox-api` repository (`../Api`).

## Install

Nothing is published while Signalbox is local-only. Link the package into an app instead:

```bash
npm ci && npm run build && npm link
# in the app:
npm link @pattisoft/signalbox-web-provider
npm install @openfeature/web-sdk   # plus @openfeature/react-sdk or @openfeature/angular-sdk
```

## Use

```ts
import { OpenFeature } from '@openfeature/web-sdk';
import { SignalboxWebProvider } from '@pattisoft/signalbox-web-provider';

const provider = new SignalboxWebProvider({
  baseUrl: 'http://localhost:5080',
  clientKey: 'dev-client-key',      // the environment's client key; the API also checks the page's origin
  pollIntervalMs: 5_000,            // the demo polls every 5 s; the default is 60 s
});

await OpenFeature.setProviderAndWait(provider, { targetingKey: user.id, country: user.country, plan: user.plan });
```

| Option | Default | Notes |
| --- | --- | --- |
| `baseUrl` | (required) | The Signalbox API |
| `clientKey` | (required) | The environment's client key |
| `pollIntervalMs` | `60000` | At least `1000`. The provider also refreshes when the tab becomes visible. |
| `requestTimeoutMs` | `10000` | A request slower than this counts as failed |
| `cacheNamespace` | `signalbox` | Prefix of the storage keys; set one per app if several share an origin |
| `storage` | `localStorage` | `null` turns caching off |
| `fetch` | global `fetch` | |
| `document` | `document` | `null` turns refresh-on-focus off |

### React

```tsx
import { OpenFeatureProvider, useBooleanFlagValue } from '@openfeature/react-sdk';

root.render(<OpenFeatureProvider><App /></OpenFeatureProvider>);

function Checkout() {
  const newCheckout = useBooleanFlagValue('new-checkout', false);   // re-renders when the flag changes
  return newCheckout ? <NewCheckout /> : <OldCheckout />;
}
```

### Angular

Register the provider with the Angular SDK's `provideOpenFeature()` (standalone apps) or `OpenFeatureModule.forRoot()`, passing `provider` as above. Then use its flag service or structural directives (`*booleanFeatureFlag`).

### Login and logout

Call `await OpenFeature.setContext({ targetingKey: newUser.id, ... })`. The provider drops the old user's values, cancels any request still in flight for them, and fetches for the new user. Every context needs a non-empty `targetingKey`; without one the provider sends nothing and every flag returns its default with `TARGETING_KEY_MISSING`. For anonymous visitors, use a stable random ID kept in the browser.

## Fail-safe behaviour

| Situation | What the app gets |
| --- | --- |
| API reachable | The served values; `ConfigurationChanged` (with `flagsChanged`) when a poll brings a change |
| API or its database down, values cached for this context | The cached values with reason `CACHED`, at start-up and across reloads; `Stale` once, then `Ready` when the API is back |
| API down, nothing cached for this context | The provider reports `ERROR` and every flag returns the default in code; `Ready` once the API answers |
| Unknown flag, wrong type, or an error on the server | The default in code, with `FLAG_NOT_FOUND`, `TYPE_MISMATCH` or the server's error code |

Reasons are passed through as the server sends them: `OFF`, `PREREQUISITE_FAILED`, `TARGET_MATCH`, `RULE_MATCH`, `FALLTHROUGH` or `ERROR`.

## Limits

- **Flags never gate security or permissions.** The evaluation context comes from the browser, and a user can change it.
- Don't put secrets in the evaluation context: it's visible in the request.
- The cache needs Web Crypto, which browsers only provide on secure origins (`https://` and `http://localhost`). On a plain-http address such as `http://192.168.1.20:5174` the provider still fetches and polls normally, but keeps nothing in `localStorage`.
- Cached values are keyed by the API, the client key and the whole evaluation context, so switching environment or user never serves another's values.
- The API accepts at most 50 attributes besides `targetingKey`, attribute names of 64 characters, a `targetingKey` of 256 characters and a 32 KB body. A context over these gets a `400`, so the provider serves cached values or defaults.

## Build and test

Requires Node.js 22.12 or later.

```bash
npm ci
npm run check   # typecheck, lint, tests, npm audit
npm run build   # writes dist/
```

See [AGENTS.md](AGENTS.md) for conventions, [docs/sdlc.md](docs/sdlc.md) for how changes are made and [docs/threat-model.md](docs/threat-model.md) for the security analysis.
