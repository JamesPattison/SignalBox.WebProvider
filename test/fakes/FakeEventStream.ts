/** A `text/event-stream` response the test writes to, ends or breaks; aborting the request breaks it like fetch does. */
export class FakeEventStream {
  /** Whether the request was aborted. */
  aborted = false;
  private controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  private readonly encoder = new TextEncoder();

  /** The fake's reply for one fetch call. */
  open(signal: AbortSignal | undefined, status = 200): Promise<Response> {
    const body = new ReadableStream<Uint8Array>({ start: (controller) => { this.controller = controller; } });
    signal?.addEventListener('abort', () => {
      this.aborted = true;
      this.controller?.error(new DOMException('The operation was aborted.', 'AbortError'));
    });
    return Promise.resolve(new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } }));
  }

  /** Writes raw text to the stream. */
  send(text: string): void {
    this.controller?.enqueue(this.encoder.encode(text));
  }

  /** Writes one event. */
  event(event: string, data: string): void {
    this.send(`event: ${event}\ndata: ${data}\n\n`);
  }

  /** Ends the stream cleanly, as when the server closes it. */
  end(): void {
    this.controller?.close();
  }
}
