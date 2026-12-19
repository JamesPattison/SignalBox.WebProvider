/** One Server-Sent Events message. */
export interface StreamMessage {
  /** The `event:` field; `message` when absent. */
  event: string;
  /** The `data:` lines joined with newlines. */
  data: string;
}

/**
 * Turns `text/event-stream` text into messages, per the HTML spec's line rules: lines end with LF, CRLF or CR (and
 * may be split across chunks), `:` lines are comments, one leading space is stripped from values, and a blank line
 * dispatches a message that has data. `id` and `retry` are ignored: the provider manages its own reconnects.
 */
export class EventStreamParser {
  private buffer = '';
  private skipLeadingLf = false;
  private event = '';
  private data: string[] = [];

  /** Adds decoded text; returns the messages it completed. */
  push(chunk: string): StreamMessage[] {
    this.buffer += chunk;
    const messages: StreamMessage[] = [];
    let line = this.nextLine();
    while (line !== null) {
      const message = this.take(line);
      if (message !== null) {
        messages.push(message);
      }

      line = this.nextLine();
    }

    return messages;
  }

  private nextLine(): string | null {
    if (this.skipLeadingLf && this.buffer.startsWith('\n')) {
      this.buffer = this.buffer.slice(1);
    }

    this.skipLeadingLf = false;
    const end = this.buffer.search(/[\r\n]/);
    if (end === -1) {
      return null;
    }

    const line = this.buffer.slice(0, end);
    const crlf = this.buffer[end] === '\r' && this.buffer[end + 1] === '\n';
    this.skipLeadingLf = this.buffer[end] === '\r' && end + 1 === this.buffer.length;
    this.buffer = this.buffer.slice(end + (crlf ? 2 : 1));
    return line;
  }

  private take(line: string): StreamMessage | null {
    if (line === '') {
      return this.dispatch();
    }

    if (line.startsWith(':')) {
      return null;
    }

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const raw = colon === -1 ? '' : line.slice(colon + 1);
    const value = raw.startsWith(' ') ? raw.slice(1) : raw;
    if (field === 'event') {
      this.event = value;
    } else if (field === 'data') {
      this.data.push(value);
    }

    return null;
  }

  private dispatch(): StreamMessage | null {
    const message = this.data.length === 0 ? null : { event: this.event === '' ? 'message' : this.event, data: this.data.join('\n') };
    this.event = '';
    this.data = [];
    return message;
  }
}
