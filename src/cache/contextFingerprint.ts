import type { EvaluationContext } from '@openfeature/web-sdk';
import { canonicalJson } from './canonicalJson.js';

/**
 * A SHA-256 hex digest of the scope (API and client key) and the context: the cache key, so raw context values and
 * the client key never reach storage, and one environment's values are never served for another.
 * Rejects where Web Crypto is unavailable (insecure origins); callers then run without a cache.
 */
export async function contextFingerprint(scope: string, context: EvaluationContext): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson({ scope, context }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
