import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UsageCounter } from '../../src/usage/UsageCounter.js';
import { UsageSender } from '../../src/usage/UsageSender.js';
import { DemoClientKey, LocalApiUrl } from '../fakes/Contexts.js';
import { FakeFetch } from '../fakes/FakeFetch.js';

/** The send interval the tests use, in milliseconds. */
const IntervalMs = 10_000;

function sender(fake: FakeFetch, counter: UsageCounter): UsageSender {
  return new UsageSender(LocalApiUrl, DemoClientKey, fake.fetch, counter, IntervalMs, 5_000);
}

describe('UsageSender', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('sends counts on the interval to /client/v1/usage with the client key', async () => {
    // Arrange
    const fake = new FakeFetch();
    const counter = new UsageCounter();
    const sut = sender(fake, counter);
    sut.start();
    counter.count('new-checkout', 0);

    // Act
    await vi.advanceTimersByTimeAsync(IntervalMs);

    // Assert
    expect(fake.usageRequests).toHaveLength(1);
    expect(fake.usageRequests[0]?.url).toBe(`${LocalApiUrl.replace(/\/+$/, '')}/client/v1/usage`);
    expect(fake.usageRequests[0]?.init.headers).toMatchObject({ 'X-Client-Key': DemoClientKey, 'Content-Type': 'application/json' });
    expect(fake.usageBodies[0]).toEqual({ flags: [{ key: 'new-checkout', variation: 0, count: 1 }] });
    sut.stop();
  });

  it('sends nothing when nothing was counted', async () => {
    // Arrange
    const fake = new FakeFetch();
    const sut = sender(fake, new UsageCounter());
    sut.start();

    // Act
    await vi.advanceTimersByTimeAsync(IntervalMs * 3);

    // Assert
    expect(fake.usageRequests).toHaveLength(0);
    sut.stop();
  });

  it('keeps counts after a network error and sends the sum next time', async () => {
    // Arrange
    const fake = new FakeFetch().usageNetworkError();
    const counter = new UsageCounter();
    const sut = sender(fake, counter);
    counter.count('new-checkout', 0);
    await sut.sendNow();
    counter.count('new-checkout', 0);

    // Act
    await sut.sendNow();

    // Assert
    expect(fake.usageBodies[1]).toEqual({ flags: [{ key: 'new-checkout', variation: 0, count: 2 }] });
  });

  it('keeps counts after a 503', async () => {
    // Arrange
    const fake = new FakeFetch().usageStatus(503);
    const counter = new UsageCounter();
    const sut = sender(fake, counter);
    counter.count('new-checkout', 1);
    await sut.sendNow();

    // Act
    await sut.sendNow();

    // Assert
    expect(fake.usageBodies[1]).toEqual({ flags: [{ key: 'new-checkout', variation: 1, count: 1 }] });
  });

  it('drops counts after a 400', async () => {
    // Arrange
    const fake = new FakeFetch().usageStatus(400);
    const counter = new UsageCounter();
    const sut = sender(fake, counter);
    counter.count('new-checkout', 0);
    await sut.sendNow();

    // Act
    await sut.sendNow();

    // Assert
    expect(fake.usageRequests).toHaveLength(1);
  });

  it('splits more than 500 entries into several reports', async () => {
    // Arrange
    const fake = new FakeFetch();
    const counter = new UsageCounter();
    for (let index = 0; index < 700; index += 1) {
      counter.count(`flag-${String(index)}`, 0);
    }
    const sut = sender(fake, counter);

    // Act
    await sut.sendNow();

    // Assert
    expect(fake.usageBodies.map((body) => body.flags.length)).toEqual([500, 200]);
  });

  it('sends with keepalive when asked', async () => {
    // Arrange
    const fake = new FakeFetch();
    const counter = new UsageCounter();
    const sut = sender(fake, counter);
    counter.count('new-checkout', 0);

    // Act
    await sut.sendNow({ keepalive: true });

    // Assert
    expect(fake.usageRequests[0]?.init.keepalive).toBe(true);
  });

  it('stop ends the interval', async () => {
    // Arrange
    const fake = new FakeFetch();
    const counter = new UsageCounter();
    const sut = sender(fake, counter);
    sut.start();
    sut.stop();
    counter.count('new-checkout', 0);

    // Act
    await vi.advanceTimersByTimeAsync(IntervalMs * 2);

    // Assert
    expect(fake.usageRequests).toHaveLength(0);
  });
});
