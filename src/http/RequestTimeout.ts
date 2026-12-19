/**
 * A signal that aborts when the caller's signal aborts or the timeout elapses. It holds its timer strongly:
 * `AbortSignal.any([signal, AbortSignal.timeout(ms)])` can let the timeout signal be garbage-collected and never fire.
 */
export class RequestTimeout {
  private readonly controller = new AbortController();
  private readonly timer: ReturnType<typeof setTimeout>;
  private readonly onCallerAbort: () => void;

  constructor(private readonly caller: AbortSignal, timeoutMs: number) {
    this.onCallerAbort = () => { this.controller.abort(caller.reason); };
    this.timer = setTimeout(() => { this.controller.abort(new DOMException('The request timed out.', 'TimeoutError')); }, timeoutMs);
    if (caller.aborted) {
      this.onCallerAbort();
    } else {
      caller.addEventListener('abort', this.onCallerAbort, { once: true });
    }
  }

  /** The signal to pass to `fetch`. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  /** Clears the timer and stops listening to the caller. */
  dispose(): void {
    clearTimeout(this.timer);
    this.caller.removeEventListener('abort', this.onCallerAbort);
  }
}
