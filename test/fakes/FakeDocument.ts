/** The part of `document` the provider uses, with a switch for tab visibility. */
export class FakeDocument {
  /** The tab's current visibility. */
  visibilityState: DocumentVisibilityState = 'visible';
  private readonly listeners = new Set<() => void>();

  addEventListener(_type: string, listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: string, listener: () => void): void {
    this.listeners.delete(listener);
  }

  /** Hides the tab and tells listeners. */
  hide(): void {
    this.visibilityState = 'hidden';
    this.listeners.forEach((listener) => { listener(); });
  }

  /** Shows the tab and tells listeners. */
  show(): void {
    this.visibilityState = 'visible';
    this.listeners.forEach((listener) => { listener(); });
  }

  /** How many listeners are attached, for assertions. */
  get listenerCount(): number {
    return this.listeners.size;
  }
}
