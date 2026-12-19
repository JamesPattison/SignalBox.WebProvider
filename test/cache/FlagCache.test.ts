import { describe, expect, it } from 'vitest';
import type { CachedEntry } from '../../src/cache/CachedEntry.js';
import { FlagCache } from '../../src/cache/FlagCache.js';
import { MemoryStorage } from '../fakes/MemoryStorage.js';

/** The cache namespace the tests use. */
const Namespace = 'signalbox';

/** A stand-in fingerprint for Alice's context. */
const AliceFingerprint = 'a'.repeat(64);

/** A stand-in fingerprint for Bob's context. */
const BobFingerprint = 'b'.repeat(64);

/** A cached entry serving one flag. */
const CheckoutEntry: CachedEntry = { flags: { 'new-checkout': { value: true, variant: 'on', reason: 'RULE_MATCH' } }, etag: '"v7"' };

describe('FlagCache', () => {
  it('write_thenRead_withSameFingerprint_shouldReturnEntry', () => {
    // Arrange
    const cache = new FlagCache(new MemoryStorage(), Namespace);

    // Act
    cache.write(AliceFingerprint, CheckoutEntry);

    // Assert
    expect(cache.read(AliceFingerprint)).toEqual(CheckoutEntry);
  });

  it('read_withOtherFingerprint_shouldReturnNull', () => {
    // Arrange
    const cache = new FlagCache(new MemoryStorage(), Namespace);
    cache.write(AliceFingerprint, CheckoutEntry);

    // Act
    const entry = cache.read(BobFingerprint);

    // Assert
    expect(entry).toBeNull();
  });

  it('write_withNewFingerprint_shouldRemovePreviousEntry', () => {
    // Arrange
    const storage = new MemoryStorage();
    const cache = new FlagCache(storage, Namespace);
    cache.write(AliceFingerprint, CheckoutEntry);

    // Act
    cache.write(BobFingerprint, CheckoutEntry);

    // Assert
    expect(storage.keys().sort()).toEqual([`${Namespace}:${BobFingerprint}`, `${Namespace}:current`]);
  });

  it('write_withEntry_shouldNotStoreRawContextOrKey', () => {
    // Arrange
    const storage = new MemoryStorage();
    const cache = new FlagCache(storage, Namespace);

    // Act
    cache.write(AliceFingerprint, CheckoutEntry);

    // Assert
    expect(storage.keys()).toEqual([`${Namespace}:${AliceFingerprint}`, `${Namespace}:current`]);
  });

  it('read_withCorruptJson_shouldReturnNull', () => {
    // Arrange
    const storage = new MemoryStorage();
    storage.setItem(`${Namespace}:${AliceFingerprint}`, '{not json');
    const cache = new FlagCache(storage, Namespace);

    // Act
    const entry = cache.read(AliceFingerprint);

    // Assert
    expect(entry).toBeNull();
  });

  it('read_withWrongShape_shouldReturnNull', () => {
    // Arrange
    const storage = new MemoryStorage();
    storage.setItem(`${Namespace}:${AliceFingerprint}`, JSON.stringify({ flags: { 'new-checkout': true }, etag: null }));
    const cache = new FlagCache(storage, Namespace);

    // Act
    const entry = cache.read(AliceFingerprint);

    // Assert
    expect(entry).toBeNull();
  });

  it('read_withStorageThrowing_shouldReturnNull', () => {
    // Arrange
    const storage = new MemoryStorage();
    const cache = new FlagCache(storage, Namespace);
    cache.write(AliceFingerprint, CheckoutEntry);
    storage.failReads = true;

    // Act
    const entry = cache.read(AliceFingerprint);

    // Assert
    expect(entry).toBeNull();
  });

  it('write_withStorageThrowing_shouldNotThrow', () => {
    // Arrange
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const cache = new FlagCache(storage, Namespace);

    // Act
    const write = (): void => { cache.write(AliceFingerprint, CheckoutEntry); };

    // Assert
    expect(write).not.toThrow();
  });

  it('read_withNullStorage_shouldReturnNull', () => {
    // Arrange
    const cache = new FlagCache(null, Namespace);
    cache.write(AliceFingerprint, CheckoutEntry);

    // Act
    const entry = cache.read(AliceFingerprint);

    // Assert
    expect(entry).toBeNull();
  });
});
