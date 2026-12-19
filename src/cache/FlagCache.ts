import { isRecord } from '../http/isRecord.js';
import { parseFlags } from '../http/parseFlags.js';
import type { CachedEntry } from './CachedEntry.js';

/**
 * The last served values in storage, for one context at a time per namespace. Never throws: blocked, full or
 * corrupt storage reads as empty and writes are dropped.
 */
export class FlagCache {
  private readonly currentKey: string;

  constructor(private readonly storage: Storage | null, private readonly namespace: string) {
    this.currentKey = `${namespace}:current`;
  }

  /** The entry cached for this context fingerprint, or null. */
  read(fingerprint: string): CachedEntry | null {
    try {
      const text = this.storage?.getItem(this.entryKey(fingerprint)) ?? null;
      return text === null ? null : parseEntry(JSON.parse(text));
    } catch {
      return null;
    }
  }

  /** Stores the entry for this fingerprint and removes the previous context's entry. */
  write(fingerprint: string, entry: CachedEntry): void {
    try {
      const previous = this.storage?.getItem(this.currentKey) ?? null;
      if (previous !== null && previous !== fingerprint) {
        this.storage?.removeItem(this.entryKey(previous));
      }

      this.storage?.setItem(this.entryKey(fingerprint), JSON.stringify(entry));
      this.storage?.setItem(this.currentKey, fingerprint);
    } catch {
      // Storage is full or blocked: the values still serve from memory.
    }
  }

  private entryKey(fingerprint: string): string {
    return `${this.namespace}:${fingerprint}`;
  }
}

function parseEntry(json: unknown): CachedEntry | null {
  if (!isRecord(json) || !(json['etag'] === null || typeof json['etag'] === 'string')) {
    return null;
  }

  const flags = parseFlags(json['flags']);
  return flags === null ? null : { flags, etag: json['etag'] };
}
