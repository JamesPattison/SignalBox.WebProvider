import type { UsageEntry } from './UsageEntry.js';

/** The most distinct (flag, variation) pairs kept between reports; new pairs beyond it are dropped. */
const MaxEntries = 1_000;

/** Counts flag reads by flag and variation until the next report. Never holds context values. */
export class UsageCounter {
  private readonly entries = new Map<string, UsageEntry>();

  /** Counts one read; a new pair is dropped when the counter is full. */
  count(key: string, variation: number | null, by = 1): void {
    const id = `${String(variation)}\n${key}`;
    const entry = this.entries.get(id);
    if (entry !== undefined) {
      entry.count += by;
    } else if (this.entries.size < MaxEntries) {
      this.entries.set(id, { key, variation, count: by });
    }
  }

  /** Returns every count and empties the counter. */
  take(): UsageEntry[] {
    const taken = [...this.entries.values()];
    this.entries.clear();
    return taken;
  }

  /** Adds counts back after a report that may not have arrived. */
  restore(entries: readonly UsageEntry[]): void {
    entries.forEach((entry) => { this.count(entry.key, entry.variation, entry.count); });
  }
}
