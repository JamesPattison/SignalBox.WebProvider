import { describe, expect, it } from 'vitest';
import { EvaluateClient } from '../../src/http/EvaluateClient.js';
import { AliceContext, DemoClientKey, LocalApiUrl } from '../fakes/Contexts.js';
import { FakeFetch } from '../fakes/FakeFetch.js';

/** A valid evaluate body serving one flag. */
const CheckoutBody = { version: 7, flags: { 'new-checkout': { value: true, variant: 'on', reason: 'RULE_MATCH' } } };

/** The request timeout the tests use, in milliseconds. */
const TimeoutMs = 1_000;

function clientFor(fake: FakeFetch, timeoutMs = TimeoutMs): EvaluateClient {
  return new EvaluateClient(LocalApiUrl, DemoClientKey, fake.fetch, timeoutMs);
}

describe('EvaluateClient', () => {
  it('evaluate_withContext_shouldPostToEvaluateWithClientKeyHeader', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, CheckoutBody);

    // Act
    await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    const request = fake.requests[0];
    expect(request?.url).toBe('http://localhost:5080/client/v1/evaluate');
    expect(request?.init.method).toBe('POST');
    expect(request?.init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Client-Key': DemoClientKey });
    expect(JSON.parse(request?.init.body as string)).toEqual({ context: AliceContext });
  });

  it('evaluate_withEtag_shouldSendIfNoneMatch', async () => {
    // Arrange
    const fake = new FakeFetch().empty(304, { ETag: '"abc"' });

    // Act
    await clientFor(fake).evaluate(AliceContext, '"abc"', new AbortController().signal);

    // Assert
    expect(fake.requests[0]?.init.headers).toMatchObject({ 'If-None-Match': '"abc"' });
  });

  it('evaluate_withoutEtag_shouldNotSendIfNoneMatch', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, CheckoutBody);

    // Act
    await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(fake.requests[0]?.init.headers).not.toHaveProperty('If-None-Match');
  });

  it('evaluate_with200_shouldReturnOkWithBodyAndEtag', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, CheckoutBody, { ETag: '"v7"' });

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'ok', body: CheckoutBody, etag: '"v7"' });
  });

  it('evaluate_with304_shouldReturnNotModified', async () => {
    // Arrange
    const fake = new FakeFetch().empty(304, { ETag: '"v7"' });

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, '"v7"', new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'notModified' });
  });

  it('evaluate_with401_shouldReturnFailedWithStatus', async () => {
    // Arrange
    const fake = new FakeFetch().json(401, { title: 'Unauthorized' });

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: 401 });
  });

  it('evaluate_with503_shouldReturnFailedWithStatus', async () => {
    // Arrange
    const fake = new FakeFetch().json(503, { title: 'Service Unavailable' });

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: 503 });
  });

  it('evaluate_withNetworkError_shouldReturnFailedWithNullStatus', async () => {
    // Arrange
    const fake = new FakeFetch().networkError();

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: null });
  });

  it('evaluate_withTimeoutElapsed_shouldReturnFailed', async () => {
    // Arrange
    const fake = new FakeFetch();
    fake.held();

    // Act
    const outcome = await clientFor(fake, 10).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: null });
  });

  it('evaluate_withGarbageCollectionDuringRequest_shouldStillTimeOut', async () => {
    // Arrange
    const fake = new FakeFetch();
    fake.held();
    const collect = (globalThis as { gc?: () => void }).gc;
    expect(collect, 'run with --expose-gc').toBeTypeOf('function');

    // Act
    const pending = clientFor(fake, 50).evaluate(AliceContext, null, new AbortController().signal);
    await new Promise((resolve) => setTimeout(resolve, 5));
    collect?.();
    const outcome = await pending;

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: null });
  }, 1_000);

  it('evaluate_withCallerAbort_shouldRejectWithAbortError', async () => {
    // Arrange
    const fake = new FakeFetch();
    fake.held();
    const caller = new AbortController();

    // Act
    const pending = clientFor(fake).evaluate(AliceContext, null, caller.signal);
    caller.abort();

    // Assert
    await expect(pending).rejects.toHaveProperty('name', 'AbortError');
  });

  it('evaluate_withNonJson200_shouldReturnFailed', async () => {
    // Arrange
    const fake = new FakeFetch().empty(200, { 'Content-Type': 'text/html' }, '<html>proxy error</html>');

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: 200 });
  });

  it('evaluate_withMalformedBody200_shouldReturnFailed', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, { version: 7 });

    // Act
    const outcome = await clientFor(fake).evaluate(AliceContext, null, new AbortController().signal);

    // Assert
    expect(outcome).toEqual({ kind: 'failed', status: 200 });
  });
});
