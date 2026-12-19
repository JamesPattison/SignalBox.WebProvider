import { describe, expect, it } from 'vitest';
import { Backoff } from '../../src/streaming/Backoff.js';

describe('Backoff', () => {
  it('next_shouldDoubleTo30sCap', () => {
    // Arrange
    const backoff = new Backoff();

    // Act
    const delays = Array.from({ length: 7 }, () => backoff.next());

    // Assert
    expect(delays).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]);
  });

  it('reset_shouldStartAgainAt1s', () => {
    // Arrange
    const backoff = new Backoff();
    backoff.next();
    backoff.next();

    // Act
    backoff.reset();

    // Assert
    expect(backoff.next()).toBe(1_000);
  });
});
