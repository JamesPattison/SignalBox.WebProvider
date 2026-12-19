import type { VisibilitySource } from './polling/VisibilitySource.js';

/** How to reach Signalbox, and the browser services to use. Only `baseUrl` and `clientKey` are required. */
export interface SignalboxProviderOptions {
  /** The Signalbox API's base URL, for example `http://localhost:5080`. */
  baseUrl: string;
  /** The environment's client key. Browser keys are public by design; the API also checks the page's origin. */
  clientKey: string;
  /** How often to poll for changes, in milliseconds. Default 60,000; at least 1,000. */
  pollIntervalMs?: number;
  /** How long one request may take before it counts as failed, in milliseconds. Default 10,000. */
  requestTimeoutMs?: number;
  /** The prefix of the provider's storage keys. Default `signalbox`; set one per app sharing an origin. */
  cacheNamespace?: string;
  /** Where to cache last known values. Default `localStorage`; `null` turns caching off. */
  storage?: Storage | null;
  /** The `fetch` to use. Default the global `fetch`. */
  fetch?: typeof fetch;
  /**
   * Listen to the API's change stream and evaluate again the moment flags change. Default `false`. Polling stays on as
   * the fallback, so set `pollIntervalMs` longer (for example 30,000). The stream is closed while the tab is hidden.
   */
  streaming?: boolean;
  /**
   * Report how often each flag is read, so the admin can show flags nobody reads any more. Counts only, never context.
   * Default `true`.
   */
  usage?: boolean;
  /** How often to report usage, in milliseconds. Default 60,000; at least 1,000. */
  usageIntervalMs?: number;
  /** Where to watch tab visibility. Default `document`; `null` turns refresh-on-focus off. */
  document?: VisibilitySource | null;
}
