/** An in-memory `Storage` with switches to make reads or writes throw, as blocked or full storage does. */
export class MemoryStorage implements Storage {
  /** When true, `getItem` throws (storage blocked). */
  failReads = false;
  /** When true, `setItem` throws (quota exceeded). */
  failWrites = false;
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    if (this.failReads) {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    }

    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    }

    this.items.set(key, value);
  }

  /** Every stored key, for assertions. */
  keys(): string[] {
    return [...this.items.keys()];
  }
}
