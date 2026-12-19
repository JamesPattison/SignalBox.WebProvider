import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangeStream } from '../../src/streaming/ChangeStream.js';
import { FakeEventStream } from '../fakes/FakeEventStream.js';
import { FakeFetch } from '../fakes/FakeFetch.js';

const Url = 'http://api.test/client/v1/stream';

interface Harness {
  stream: ChangeStream;
  fake: FakeFetch;
  onChange: ReturnType<typeof vi.fn>;
  onReconnected: ReturnType<typeof vi.fn>;
}

function harness(fake: FakeFetch): Harness {
  const onChange = vi.fn();
  const onReconnected = vi.fn();
  const stream = new ChangeStream(Url, 'key-1', fake.fetch, { onChange, onReconnected });
  return { stream, fake, onChange, onReconnected };
}

describe('ChangeStream', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('start_shouldSendKeyHeaderAndAcceptEventStream', async () => {
    // Arrange
    const { stream, fake } = harness(new FakeFetch().stream(new FakeEventStream()));

    // Act
    stream.start();
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    const request = fake.requests[0];
    expect(request?.url).toBe(Url);
    const headers = new Headers(request?.init.headers);
    expect(headers.get('X-Client-Key')).toBe('key-1');
    expect(headers.get('Accept')).toBe('text/event-stream');
    expect(request?.init.method ?? 'GET').toBe('GET');
    stream.stop();
  });

  it('changed_shouldCallOnChange', async () => {
    // Arrange
    const events = new FakeEventStream();
    const { stream, onChange } = harness(new FakeFetch().stream(events));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);

    // Act
    events.event('ready', '{"version":3}');
    events.event('changed', '{"version":4}');
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(onChange).toHaveBeenCalledTimes(1);
    stream.stop();
  });

  it('firstReady_shouldNotCallOnReconnected', async () => {
    // Arrange
    const events = new FakeEventStream();
    const { stream, onReconnected } = harness(new FakeFetch().stream(events));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);

    // Act
    events.event('ready', '{"version":3}');
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(onReconnected).not.toHaveBeenCalled();
    stream.stop();
  });

  it('readyAfterReconnect_shouldCallOnReconnected', async () => {
    // Arrange
    const first = new FakeEventStream();
    const second = new FakeEventStream();
    const { stream, onReconnected } = harness(new FakeFetch().stream(first).stream(second));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);
    first.event('ready', '{"version":3}');
    first.end();
    await vi.advanceTimersByTimeAsync(1_000);

    // Act
    second.event('ready', '{"version":5}');
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(onReconnected).toHaveBeenCalledTimes(1);
    stream.stop();
  });

  it('streamEnd_shouldReconnectAfter1sThen2s', async () => {
    // Arrange
    const first = new FakeEventStream();
    const second = new FakeEventStream();
    const { stream, fake } = harness(new FakeFetch().stream(first).stream(second).stream(new FakeEventStream()));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);

    // Act
    first.end();
    await vi.advanceTimersByTimeAsync(999);
    const beforeFirstRetry = fake.requests.length;
    await vi.advanceTimersByTimeAsync(1);
    const afterFirstRetry = fake.requests.length;
    second.end();
    await vi.advanceTimersByTimeAsync(1_999);
    const beforeSecondRetry = fake.requests.length;
    await vi.advanceTimersByTimeAsync(1);

    // Assert
    expect([beforeFirstRetry, afterFirstRetry, beforeSecondRetry, fake.requests.length]).toEqual([1, 2, 2, 3]);
    stream.stop();
  });

  it('readyAfterReconnect_shouldResetBackoff', async () => {
    // Arrange
    const first = new FakeEventStream();
    const second = new FakeEventStream();
    const { stream, fake } = harness(new FakeFetch().stream(first).stream(second).stream(new FakeEventStream()));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);
    first.end();
    await vi.advanceTimersByTimeAsync(1_000);

    // Act
    second.event('ready', '{"version":5}');
    second.end();
    await vi.advanceTimersByTimeAsync(1_000);

    // Assert
    expect(fake.requests).toHaveLength(3);
    stream.stop();
  });

  it('status401_shouldNotReconnect', async () => {
    // Arrange
    const { stream, fake } = harness(new FakeFetch().streamStatus(401).stream(new FakeEventStream()));

    // Act
    stream.start();
    await vi.advanceTimersByTimeAsync(60_000);

    // Assert
    expect(fake.requests).toHaveLength(1);
    stream.stop();
  });

  it('status503_shouldReconnectWithBackoff', async () => {
    // Arrange
    const { stream, fake } = harness(new FakeFetch().streamStatus(503).stream(new FakeEventStream()));

    // Act
    stream.start();
    await vi.advanceTimersByTimeAsync(1_000);

    // Assert
    expect(fake.requests).toHaveLength(2);
    stream.stop();
  });

  it('networkError_shouldReconnectWithBackoff', async () => {
    // Arrange
    const { stream, fake } = harness(new FakeFetch().streamNetworkError().stream(new FakeEventStream()));

    // Act
    stream.start();
    await vi.advanceTimersByTimeAsync(1_000);

    // Assert
    expect(fake.requests).toHaveLength(2);
    stream.stop();
  });

  it('silenceFor45s_shouldAbortAndReconnect', async () => {
    // Arrange
    const first = new FakeEventStream();
    const { stream, fake } = harness(new FakeFetch().stream(first).stream(new FakeEventStream()));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);
    first.event('ready', '{"version":3}');
    await vi.advanceTimersByTimeAsync(44_999);
    const beforeSilence = fake.requests.length;

    // Act
    await vi.advanceTimersByTimeAsync(1 + 1_000);

    // Assert
    expect(beforeSilence).toBe(1);
    expect(first.aborted).toBe(true);
    expect(fake.requests).toHaveLength(2);
    stream.stop();
  });

  it('pingsWithinSilence_shouldKeepStreamOpen', async () => {
    // Arrange
    const first = new FakeEventStream();
    const { stream, fake } = harness(new FakeFetch().stream(first).stream(new FakeEventStream()));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);

    // Act
    for (let i = 0; i < 6; i += 1) {
      first.event('ping', '{}');
      await vi.advanceTimersByTimeAsync(15_000);
    }

    // Assert
    expect(fake.requests).toHaveLength(1);
    stream.stop();
  });

  it('stop_shouldAbortAndNeverReconnect', async () => {
    // Arrange
    const first = new FakeEventStream();
    const { stream, fake } = harness(new FakeFetch().stream(first).stream(new FakeEventStream()));
    stream.start();
    await vi.advanceTimersByTimeAsync(0);

    // Act
    stream.stop();
    stream.stop();
    await vi.advanceTimersByTimeAsync(120_000);

    // Assert
    expect(first.aborted).toBe(true);
    expect(fake.requests).toHaveLength(1);
  });
});
