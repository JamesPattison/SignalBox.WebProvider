import type { EvaluationContext } from '@openfeature/web-sdk';
import type { WireFlag } from '../wire/WireFlag.js';
import { hasTargetingKey } from './hasTargetingKey.js';

/** Everything held for one evaluation context. A context change ends the session, and its late responses are dropped. */
export class ContextSession {
  /** Aborted when the session ends: cancels its requests and marks its responses as stale. */
  readonly controller = new AbortController();
  /** Whether the context can be sent to the API at all. */
  readonly hasTargetingKey: boolean;
  /** The context's cache key once computed; null when it can't be (no Web Crypto), so the session runs uncached. */
  fingerprint: string | null = null;
  /** The flags being served. */
  flags: Readonly<Record<string, WireFlag>> = {};
  /** The ETag of the flags being served. */
  etag: string | null = null;
  /** Whether the flags came from storage and are not yet confirmed by the API. */
  cached = false;

  constructor(readonly context: EvaluationContext) {
    this.hasTargetingKey = hasTargetingKey(context);
  }

  /** Whether a newer context, or closing the provider, has ended this session. */
  isEnded(): boolean {
    return this.controller.signal.aborted;
  }
}
