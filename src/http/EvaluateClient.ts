import type { EvaluationContext } from '@openfeature/web-sdk';
import type { EvaluateOutcome } from './EvaluateOutcome.js';
import { parseEvaluateBody } from './parseEvaluateBody.js';
import { RequestTimeout } from './RequestTimeout.js';

/** The evaluate endpoint, relative to the API's base URL. */
const EvaluatePath = 'client/v1/evaluate';

/** One round trip to `POST /client/v1/evaluate`. */
export class EvaluateClient {
  private readonly url: string;

  constructor(
    baseUrl: string,
    private readonly clientKey: string,
    private readonly fetchFn: typeof fetch,
    private readonly timeoutMs: number,
  ) {
    this.url = `${baseUrl.replace(/\/+$/, '')}/${EvaluatePath}`;
  }

  /** Posts the context. Rejects only when `signal` aborts; every other problem is a `failed` outcome. */
  async evaluate(context: EvaluationContext, etag: string | null, signal: AbortSignal): Promise<EvaluateOutcome> {
    const timeout = new RequestTimeout(signal, this.timeoutMs);
    try {
      return await this.send(context, etag, signal, timeout.signal);
    } finally {
      timeout.dispose();
    }
  }

  private async send(context: EvaluationContext, etag: string | null, signal: AbortSignal, requestSignal: AbortSignal): Promise<EvaluateOutcome> {
    let response: Response;
    try {
      response = await this.fetchFn(this.url, this.requestInit(context, etag, requestSignal));
    } catch (error) {
      if (signal.aborted) {
        throw error;
      }

      return { kind: 'failed', status: null };
    }

    return this.read(response, signal);
  }

  private requestInit(context: EvaluationContext, etag: string | null, requestSignal: AbortSignal): RequestInit {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Client-Key': this.clientKey };
    if (etag !== null) {
      headers['If-None-Match'] = etag;
    }

    return {
      method: 'POST',
      headers,
      body: JSON.stringify({ context }),
      signal: requestSignal,
    };
  }

  private async read(response: Response, signal: AbortSignal): Promise<EvaluateOutcome> {
    if (response.status === 304) {
      return { kind: 'notModified' };
    }

    const body = response.ok ? parseEvaluateBody(await this.json(response, signal)) : null;
    return body === null
      ? { kind: 'failed', status: response.status }
      : { kind: 'ok', body, etag: response.headers.get('ETag') };
  }

  private async json(response: Response, signal: AbortSignal): Promise<unknown> {
    try {
      return await response.json();
    } catch (error) {
      if (signal.aborted) {
        throw error;
      }

      return null;
    }
  }
}
