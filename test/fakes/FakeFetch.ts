import type { FakeEventStream } from './FakeEventStream.js';

/** One request the fake received. */
export interface RecordedRequest {
  /** The requested URL. */
  url: string;
  /** The request options as passed to fetch. */
  init: RequestInit;
}

/** What the fake does for one call: answer, fail, or wait until released or aborted. */
type Reply = (signal: AbortSignal | undefined) => Promise<Response>;

/**
 * A `fetch` that records calls and plays back queued replies in order. Calls to the change stream
 * (`…/client/v1/stream`) take their replies from a queue of their own, so they can interleave with evaluate calls.
 */
export class FakeFetch {
  /** Every call, in order, except usage reports. */
  readonly requests: RecordedRequest[] = [];
  /** Every usage report (`…/client/v1/usage`), in order. These answer 202 unless a reply is queued. */
  readonly usageRequests: RecordedRequest[] = [];
  private readonly usageReplies: Reply[] = [];
  private readonly replies: Reply[] = [];
  private readonly streamReplies: Reply[] = [];

  /** The function to inject as `fetch`. */
  readonly fetch: typeof fetch = (input, init = {}) => {
    if (String(input instanceof Request ? input.url : input).endsWith('/client/v1/usage')) {
      this.usageRequests.push({ url: input instanceof Request ? input.url : String(input), init });
      const usageReply = this.usageReplies.shift();
      return usageReply === undefined ? Promise.resolve(new Response(null, { status: 202 })) : usageReply(init.signal ?? undefined);
    }

    this.requests.push({ url: input instanceof Request ? input.url : String(input), init });
    const queue = String(input instanceof Request ? input.url : input).endsWith('/client/v1/stream') ? this.streamReplies : this.replies;
    const reply = queue.shift();
    if (reply === undefined) {
      return Promise.reject(new TypeError('FakeFetch: no reply queued'));
    }

    return reply(init.signal ?? undefined);
  };

  /** Queues a JSON response. */
  json(status: number, body: unknown, headers: Record<string, string> = {}): this {
    return this.respond(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } }));
  }

  /** Queues a response with no body (304, or an error with a non-JSON body). */
  empty(status: number, headers: Record<string, string> = {}, text: string | null = null): this {
    return this.respond(new Response(text, { status, headers }));
  }

  /** Queues an event-stream response the test controls, for the next change-stream call. */
  stream(eventStream: FakeEventStream): this {
    this.streamReplies.push((signal) => eventStream.open(signal));
    return this;
  }

  /** Queues a bodiless status for the next change-stream call. */
  streamStatus(status: number): this {
    this.streamReplies.push(() => Promise.resolve(new Response(null, { status })));
    return this;
  }

  /** Queues a network failure for the next change-stream call. */
  streamNetworkError(): this {
    this.streamReplies.push(() => Promise.reject(new TypeError('Failed to fetch')));
    return this;
  }

  /** The calls made to the change stream. */
  get streamRequests(): RecordedRequest[] {
    return this.requests.filter((request) => request.url.endsWith('/client/v1/stream'));
  }

  /** The calls made to evaluate. */
  get evaluateRequests(): RecordedRequest[] {
    return this.requests.filter((request) => request.url.endsWith('/client/v1/evaluate'));
  }

  /** Queues a network failure. */
  networkError(): this {
    this.replies.push(() => Promise.reject(new TypeError('Failed to fetch')));
    return this;
  }

  /**
   * Queues a reply that settles when the returned function is called, or rejects when aborted.
   * With `ignoreAbort` it settles only when released, like a response already on its way back.
   */
  held(ignoreAbort = false): (response: Response) => void {
    let release: (response: Response) => void = () => undefined;
    this.replies.push((signal) => new Promise<Response>((resolve, reject) => {
      release = resolve;
      if (!ignoreAbort) {
        signal?.addEventListener('abort', () => { reject(signal.reason as Error); });
      }
    }));
    return (response) => { release(response); };
  }

  /** Queues a status for the next usage report. */
  usageStatus(status: number): this {
    this.usageReplies.push(() => Promise.resolve(new Response(null, { status })));
    return this;
  }

  /** Queues a network failure for the next usage report. */
  usageNetworkError(): this {
    this.usageReplies.push(() => Promise.reject(new TypeError('Failed to fetch')));
    return this;
  }

  /** The usage reports' bodies, parsed. */
  get usageBodies(): { flags: { key: string; variation: number | null; count: number }[] }[] {
    return this.usageRequests.map((request) => JSON.parse(request.init.body as string) as { flags: { key: string; variation: number | null; count: number }[] });
  }

  private respond(response: Response): this {
    this.replies.push(() => Promise.resolve(response));
    return this;
  }
}
