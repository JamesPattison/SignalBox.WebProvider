import { describe, expect, it } from 'vitest';
import { contextFingerprint } from '../../src/cache/contextFingerprint.js';
import { AliceContext, BobContext } from '../fakes/Contexts.js';

/** The scope the tests hash contexts under: an API and a client key. */
const DevScope = 'http://localhost:5080\nsbk_fake_dev_key';

/** Binds the dev scope, so the existing tests read as before. */
const fingerprint = (context: Parameters<typeof contextFingerprint>[1]): Promise<string> => contextFingerprint(DevScope, context);

describe('contextFingerprint', () => {
  it('contextFingerprint_withSameContextDifferentKeyOrder_shouldMatch', async () => {
    // Arrange
    const reordered = { plan: 'pro', nested: { b: 2, a: 1 }, country: 'GB', targetingKey: 'alice' };
    const original = { targetingKey: 'alice', country: 'GB', nested: { a: 1, b: 2 }, plan: 'pro' };

    // Act
    const [first, second] = await Promise.all([fingerprint(original), fingerprint(reordered)]);

    // Assert
    expect(first).toBe(second);
  });

  it('contextFingerprint_withDifferentTargetingKey_shouldDiffer', async () => {
    // Arrange
    const contexts = [AliceContext, { ...AliceContext, targetingKey: 'bob' }];

    // Act
    const [alice, other] = await Promise.all(contexts.map(fingerprint));

    // Assert
    expect(alice).not.toBe(other);
  });

  it('contextFingerprint_withDifferentAttribute_shouldDiffer', async () => {
    // Arrange
    const contexts = [AliceContext, { ...AliceContext, country: 'DE' }];

    // Act
    const [alice, moved] = await Promise.all(contexts.map(fingerprint));

    // Assert
    expect(alice).not.toBe(moved);
  });

  it('contextFingerprint_withContext_shouldNotContainRawValues', async () => {
    // Arrange
    const context = BobContext;

    // Act
    const digest = await fingerprint(context);

    // Assert
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it('contextFingerprint_withDate_shouldMatchItsIsoString', async () => {
    // Arrange
    const signedUp = new Date('2026-12-01T10:00:00Z');

    // Act
    const [asDate, asText] = await Promise.all([
      fingerprint({ targetingKey: 'alice', signedUp }),
      fingerprint({ targetingKey: 'alice', signedUp: '2026-12-01T10:00:00.000Z' }),
    ]);

    // Assert
    expect(asDate).toBe(asText);
  });

  it('contextFingerprint_withSameContextOtherClientKey_shouldDiffer', async () => {
    // Arrange
    const prodScope = 'http://localhost:5080\nsbk_fake_prod_key';

    // Act
    const [dev, prod] = await Promise.all([contextFingerprint(DevScope, AliceContext), contextFingerprint(prodScope, AliceContext)]);

    // Assert
    expect(dev).not.toBe(prod);
  });
});
