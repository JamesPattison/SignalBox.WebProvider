import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestTimeout } from '../../src/http/RequestTimeout.js';

/** The timeout the tests use, in milliseconds. */
const TimeoutMs = 1_000;

describe('RequestTimeout', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('signal_afterTimeoutElapses_shouldAbortWithTimeoutError', () => {
    // Arrange
    const timeout = new RequestTimeout(new AbortController().signal, TimeoutMs);

    // Act
    vi.advanceTimersByTime(TimeoutMs);

    // Assert
    expect(timeout.signal.aborted).toBe(true);
    expect(timeout.signal.reason).toHaveProperty('name', 'TimeoutError');
  });

  it('signal_whenCallerAborts_shouldAbortWithCallersReason', () => {
    // Arrange
    const caller = new AbortController();
    const timeout = new RequestTimeout(caller.signal, TimeoutMs);

    // Act
    caller.abort();

    // Assert
    expect(timeout.signal.aborted).toBe(true);
    expect(timeout.signal.reason).toHaveProperty('name', 'AbortError');
  });

  it('signal_withCallerAlreadyAborted_shouldStartAborted', () => {
    // Arrange
    const caller = new AbortController();
    caller.abort();

    // Act
    const timeout = new RequestTimeout(caller.signal, TimeoutMs);

    // Assert
    expect(timeout.signal.aborted).toBe(true);
  });

  it('dispose_beforeTimeout_shouldClearTimer', () => {
    // Arrange
    const timeout = new RequestTimeout(new AbortController().signal, TimeoutMs);

    // Act
    timeout.dispose();
    vi.advanceTimersByTime(TimeoutMs);

    // Assert
    expect(timeout.signal.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
