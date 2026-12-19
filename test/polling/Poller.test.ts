import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Poller } from '../../src/polling/Poller.js';

/** The poll interval the tests use, in milliseconds. */
const IntervalMs = 5_000;

describe('Poller', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('start_afterEachInterval_shouldRun', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    const run = vi.fn(() => Promise.resolve());

    // Act
    poller.start(run);
    await vi.advanceTimersByTimeAsync(IntervalMs * 3);

    // Assert
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('Poller_whenRunIsSlow_shouldNotOverlap', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    const run = vi.fn(() => new Promise<void>(() => undefined));

    // Act
    poller.start(run);
    await vi.advanceTimersByTimeAsync(IntervalMs * 4);
    poller.triggerNow();

    // Assert
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('triggerNow_whenIdle_shouldRunAtOnceAndRestartInterval', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    const run = vi.fn(() => Promise.resolve());
    poller.start(run);
    await vi.advanceTimersByTimeAsync(IntervalMs - 1);

    // Act
    poller.triggerNow();
    await vi.advanceTimersByTimeAsync(IntervalMs - 1);

    // Assert
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('triggerNow_beforeStart_shouldDoNothing', () => {
    // Arrange
    const poller = new Poller(IntervalMs);

    // Act
    poller.triggerNow();

    // Assert
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stop_afterStart_shouldNotRunAgain', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    const run = vi.fn(() => Promise.resolve());
    poller.start(run);

    // Act
    poller.stop();
    await vi.advanceTimersByTimeAsync(IntervalMs * 3);

    // Assert
    expect(run).not.toHaveBeenCalled();
  });

  it('stop_whileRunInFlight_shouldNotScheduleAnother', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    let finish: () => void = () => undefined;
    const run = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    poller.start(run);
    await vi.advanceTimersByTimeAsync(IntervalMs);

    // Act
    poller.stop();
    finish();
    await vi.advanceTimersByTimeAsync(IntervalMs * 3);

    // Assert
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('start_whileRunInFlight_shouldScheduleNewRunAfterInterval', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    const slow = vi.fn(() => new Promise<void>(() => undefined));
    const fresh = vi.fn(() => Promise.resolve());
    poller.start(slow);
    await vi.advanceTimersByTimeAsync(IntervalMs);

    // Act
    poller.start(fresh);
    await vi.advanceTimersByTimeAsync(IntervalMs);

    // Assert
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it('start_withRunRejecting_shouldKeepPolling', async () => {
    // Arrange
    const poller = new Poller(IntervalMs);
    const run = vi.fn(() => Promise.reject(new Error('boom')));

    // Act
    poller.start(run);
    await vi.advanceTimersByTimeAsync(IntervalMs * 2);

    // Assert
    expect(run).toHaveBeenCalledTimes(2);
  });
});
