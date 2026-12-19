/** One request the fake received. */
export interface RecordedRequest {
  /** The requested URL. */
  url: string;
  /** The request options as passed to fetch. */
  init: RequestInit;
}

/** What the fake does for one call: answer, fail, or wait until released or aborted. */
type Reply = (signal: AbortSignal | undefined) => Promise<Response>;

/** A `fetch` that records calls and plays back queued replies in order. */
export class FakeFetch {
  /** Every call, in order. */
  readonly requests: RecordedRequest[] = [];
  private readonly replies: Reply[] = [];

  /** The function to inject as `fetch`. */
  readonly fetch: typeof fetch = (input, init = {}) => {
    this.requests.push({ url: input instanceof Request ? input.url : String(input), init });
    const reply = this.replies.shift();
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

  private respond(response: Response): this {
    this.replies.push(() => Promise.resolve(response));
    return this;
  }
}
