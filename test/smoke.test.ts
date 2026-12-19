import { describe, expect, it } from 'vitest';

describe('index', () => {
  it('index_whenImported_shouldLoad', async () => {
    // Arrange
    const path = '../src/index.js';

    // Act
    const module: unknown = await import(path);

    // Assert
    expect(module).toBeDefined();
  });
});
