import { Backoff } from './Backoff.js';
import { EventStreamParser } from './EventStreamParser.js';
import type { StreamMessage } from './EventStreamParser.js';

/** What the stream reports. */
export interface ChangeStreamHandlers {
  /** The environment's flags changed: evaluate again. */
  onChange: () => void;
  /** The stream is back after a break, and changes may have been missed: evaluate again. */
  onReconnected: () => void;
}

/** The stream's timing; tests may shorten it. */
export interface ChangeStreamTiming {
  /** How long without any bytes before the connection counts as dead (three missed 15 s heartbeats). */
  silenceMs: number;
}

/** How a connection ended. */
type Ending = 'refused' | 'retry';

/**
 * Listens to Signalbox's change stream with `fetch` (so the client key goes in a header, never the URL) and its own
 * parser. Reconnects with backoff after an end, a failure or a silent connection; a 401 or 403 stops it for good.
 * Never throws and never logs.
 */
export class ChangeStream {
  private readonly backoff = new Backoff();
  private controller: AbortController | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private silenceTimer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private refused = false;
  private seenReady = false;

  constructor(
    private readonly url: string,
    private readonly clientKey: string,
    private readonly fetchFn: typeof fetch,
    private readonly handlers: ChangeStreamHandlers,
    private readonly timing: ChangeStreamTiming = { silenceMs: 45_000 },
  ) {}

  /** Opens the stream, unless it is already running or the API refused the key (that lasts for good). */
  start(): void {
    if (this.running || this.refused) {
      return;
    }

    this.running = true;
    void this.connect();
  }

  /** Closes the stream and cancels any reconnect. Safe to call more than once. */
  stop(): void {
    this.running = false;
    clearTimeout(this.retryTimer);
    clearTimeout(this.silenceTimer);
    this.controller?.abort();
    this.controller = null;
  }

  private async connect(): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    const ending = await this.listen(controller).catch((): Ending => 'retry');
    clearTimeout(this.silenceTimer);
    if (!this.running || this.controller !== controller) {
      return;
    }

    if (ending === 'refused') {
      this.refused = true;
      this.stop();
      return;
    }

    this.retryTimer = setTimeout(() => { void this.connect(); }, this.backoff.next());
  }

  private async listen(controller: AbortController): Promise<Ending> {
    const headers = { 'X-Client-Key': this.clientKey, Accept: 'text/event-stream' };
    this.watchSilence(controller);
    const response = await this.fetchFn(this.url, { method: 'GET', headers, signal: controller.signal, cache: 'no-store' });
    if (response.status === 401 || response.status === 403) {
      return 'refused';
    }

    if (!response.ok || response.body === null) {
      return 'retry';
    }

    await this.read(response.body, controller);
    return 'retry';
  }

  private async read(body: ReadableStream<Uint8Array>, controller: AbortController): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = new EventStreamParser();
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      this.watchSilence(controller);
      parser.push(decoder.decode(chunk.value, { stream: true })).forEach((message) => { this.handle(message); });
    }
  }

  private handle(message: StreamMessage): void {
    if (message.event === 'changed') {
      this.handlers.onChange();
    } else if (message.event === 'ready') {
      this.backoff.reset();
      if (this.seenReady) {
        this.handlers.onReconnected();
      }

      this.seenReady = true;
    }
  }

  private watchSilence(controller: AbortController): void {
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => { controller.abort(); }, this.timing.silenceMs);
  }
}
