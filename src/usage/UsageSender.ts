import type { UsageCounter } from './UsageCounter.js';
import type { UsageEntry } from './UsageEntry.js';

/** The usage endpoint, relative to the API's base URL. */
const UsagePath = 'client/v1/usage';

/** The most entries the API takes in one report. */
const MaxEntriesPerReport = 500;

/** How a report went: sent, worth trying again, or refused for good. */
type Delivery = 'sent' | 'retry' | 'refused';

/**
 * Reports the counter to `POST /client/v1/usage` on an interval and on demand. A network error or 5xx puts the counts
 * back for next time; a 4xx drops them. Never throws.
 */
export class UsageSender {
  private readonly url: string;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    baseUrl: string,
    private readonly clientKey: string,
    private readonly fetchFn: typeof fetch,
    private readonly counter: UsageCounter,
    private readonly intervalMs: number,
    private readonly timeoutMs: number,
  ) {
    this.url = `${baseUrl.replace(/\/+$/, '')}/${UsagePath}`;
  }

  /** Starts reporting on the interval; does nothing if already started. */
  start(): void {
    this.timer ??= setInterval(() => { void this.sendNow(); }, this.intervalMs);
  }

  /** Stops the interval. Counts stay until the next `sendNow`. */
  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Reports everything counted so far. `keepalive` lets the report outlive the page. */
  async sendNow(options: { keepalive?: boolean } = {}): Promise<void> {
    const entries = this.counter.take();
    for (let start = 0; start < entries.length; start += MaxEntriesPerReport) {
      const batch = entries.slice(start, start + MaxEntriesPerReport);
      if (await this.send(batch, options.keepalive === true) === 'retry') {
        this.counter.restore(entries.slice(start));
        return;
      }
    }
  }

  private async send(entries: UsageEntry[], keepalive: boolean): Promise<Delivery> {
    try {
      const response = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client-Key': this.clientKey },
        body: JSON.stringify({ flags: entries }),
        keepalive,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (response.ok) {
        return 'sent';
      }

      return response.status >= 500 ? 'retry' : 'refused';
    } catch {
      return 'retry';
    }
  }
}
