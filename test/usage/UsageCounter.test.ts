import { describe, expect, it } from 'vitest';
import { UsageCounter } from '../../src/usage/UsageCounter.js';

describe('UsageCounter', () => {
  it('counts reads by flag and variation', () => {
    // Arrange
    const counter = new UsageCounter();

    // Act
    counter.count('new-checkout', 0);
    counter.count('new-checkout', 0);
    counter.count('new-checkout', 1);
    counter.count('banner-text', null);

    // Assert
    expect(counter.take()).toEqual([
      { key: 'new-checkout', variation: 0, count: 2 },
      { key: 'new-checkout', variation: 1, count: 1 },
      { key: 'banner-text', variation: null, count: 1 },
    ]);
  });

  it('caps a count at the API limit of 1,000,000', () => {
    // Arrange
    const counter = new UsageCounter();
    counter.count('busy-flag', 0, 2_500_000);

    // Act
    const taken = counter.take();

    // Assert
    expect(taken).toEqual([{ key: 'busy-flag', variation: 0, count: 1_000_000 }]);
  });

  it('take empties the counter', () => {
    // Arrange
    const counter = new UsageCounter();
    counter.count('new-checkout', 0);

    // Act
    counter.take();

    // Assert
    expect(counter.take()).toEqual([]);
  });

  it('caps distinct entries at 1,000', () => {
    // Arrange
    const counter = new UsageCounter();
    for (let index = 0; index < 1_000; index += 1) {
      counter.count(`flag-${String(index)}`, 0);
    }

    // Act
    counter.count('one-too-many', 0);
    counter.count('flag-0', 0);

    // Assert
    const entries = counter.take();
    expect(entries).toHaveLength(1_000);
    expect(entries.find((entry) => entry.key === 'one-too-many')).toBeUndefined();
    expect(entries.find((entry) => entry.key === 'flag-0')?.count).toBe(2);
  });

  it('restore adds counts back to what was counted since', () => {
    // Arrange
    const counter = new UsageCounter();
    counter.count('new-checkout', 0);
    const taken = counter.take();
    counter.count('new-checkout', 0);

    // Act
    counter.restore(taken);

    // Assert
    expect(counter.take()).toEqual([{ key: 'new-checkout', variation: 0, count: 2 }]);
  });
});
