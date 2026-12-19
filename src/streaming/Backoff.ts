/** The first reconnect delay, in milliseconds. */
const FirstDelayMs = 1_000;

/** The longest reconnect delay, in milliseconds. */
const MaxDelayMs = 30_000;

/** Reconnect delays: 1 s, doubling, at most 30 s; `reset` after a good connection. */
export class Backoff {
  private delayMs = FirstDelayMs;

  /** The next delay, then doubles it up to the cap. */
  next(): number {
    const delay = this.delayMs;
    this.delayMs = Math.min(this.delayMs * 2, MaxDelayMs);
    return delay;
  }

  /** Starts again at 1 s. */
  reset(): void {
    this.delayMs = FirstDelayMs;
  }
}
