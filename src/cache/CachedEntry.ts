import type { WireFlag } from '../wire/WireFlag.js';

/** The last values served for one evaluation context, as kept in storage. */
export interface CachedEntry {
  /** The served flags, by flag key. */
  flags: Record<string, WireFlag>;
  /** The ETag they came with, for the next poll's `If-None-Match`. */
  etag: string | null;
}
