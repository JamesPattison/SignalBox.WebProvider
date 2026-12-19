import type { VisibilitySource } from '../polling/VisibilitySource.js';

/** The options with every default filled in and checked. */
export interface ResolvedOptions {
  /** The API's base URL. */
  baseUrl: string;
  /** The environment's client key. */
  clientKey: string;
  /** The poll interval, in milliseconds. */
  pollIntervalMs: number;
  /** The request timeout, in milliseconds. */
  requestTimeoutMs: number;
  /** The storage key prefix. */
  cacheNamespace: string;
  /** The cache's storage, or null for none. */
  storage: Storage | null;
  /** The fetch function. */
  fetch: typeof fetch;
  /** Whether to listen to the change stream. */
  streaming: boolean;
  /** Whether to report flag usage. */
  usage: boolean;
  /** The usage report interval, in milliseconds. */
  usageIntervalMs: number;
  /** The visibility source, or null for none. */
  document: VisibilitySource | null;
}
