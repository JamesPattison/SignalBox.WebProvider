import { ErrorCode } from '@openfeature/web-sdk';
import { describe, expect, it } from 'vitest';
import { resolveFlag } from '../../src/resolution/resolveFlag.js';
import type { WireFlag } from '../../src/wire/WireFlag.js';

/** The key of the boolean flag the tests resolve. */
const CheckoutFlagKey = 'new-checkout';

/** A served flag table holding one flag. */
function tableWith(flag: WireFlag): Record<string, WireFlag> {
  return { [CheckoutFlagKey]: flag };
}

describe('resolveFlag', () => {
  it('resolveFlag_withMatchingBoolean_shouldReturnValueVariantAndReason', () => {
    // Arrange
    const flags = tableWith({ value: true, variant: 'on', reason: 'RULE_MATCH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', false);

    // Assert
    expect(result).toEqual({ value: true, variant: 'on', reason: 'RULE_MATCH' });
  });

  it('resolveFlag_withCachedFlag_shouldReturnCachedReason', () => {
    // Arrange
    const flags = tableWith({ value: true, variant: 'on', reason: 'RULE_MATCH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', true);

    // Assert
    expect(result).toEqual({ value: true, variant: 'on', reason: 'CACHED' });
  });

  it('resolveFlag_withUnknownKey_shouldReturnDefaultWithFlagNotFound', () => {
    // Arrange
    const flags = {};

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', false);

    // Assert
    expect(result).toEqual({ value: false, reason: 'ERROR', errorCode: ErrorCode.FLAG_NOT_FOUND });
  });

  it('resolveFlag_withServerError_shouldReturnDefaultWithServerErrorCode', () => {
    // Arrange
    const flags = tableWith({ reason: 'ERROR', errorCode: 'PARSE_ERROR' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', false);

    // Assert
    expect(result).toEqual({ value: false, reason: 'ERROR', errorCode: ErrorCode.PARSE_ERROR });
  });

  it('resolveFlag_withUnknownServerErrorCode_shouldReturnDefaultWithGeneral', () => {
    // Arrange
    const flags = tableWith({ reason: 'ERROR', errorCode: 'SOMETHING_NEW' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', false);

    // Assert
    expect(result).toEqual({ value: false, reason: 'ERROR', errorCode: ErrorCode.GENERAL });
  });

  it('resolveFlag_withStringForBoolean_shouldReturnDefaultWithTypeMismatch', () => {
    // Arrange
    const flags = tableWith({ value: 'true', variant: 'on', reason: 'FALLTHROUGH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', false);

    // Assert
    expect(result).toEqual({ value: false, reason: 'ERROR', errorCode: ErrorCode.TYPE_MISMATCH });
  });

  it('resolveFlag_withNullForObject_shouldReturnDefaultWithTypeMismatch', () => {
    // Arrange
    const flags = tableWith({ value: null, variant: 'empty', reason: 'FALLTHROUGH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, { theme: 'light' }, 'object', false);

    // Assert
    expect(result).toEqual({ value: { theme: 'light' }, reason: 'ERROR', errorCode: ErrorCode.TYPE_MISMATCH });
  });

  it('resolveFlag_withArrayForObject_shouldReturnValue', () => {
    // Arrange
    const flags = tableWith({ value: ['a', 'b'], variant: 'list', reason: 'FALLTHROUGH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, [], 'object', false);

    // Assert
    expect(result).toEqual({ value: ['a', 'b'], variant: 'list', reason: 'FALLTHROUGH' });
  });

  it('resolveFlag_withNonFiniteNumber_shouldReturnDefaultWithParseError', () => {
    // Arrange
    const flags = tableWith({ value: Number.POSITIVE_INFINITY, variant: 'huge', reason: 'FALLTHROUGH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, 3, 'number', false);

    // Assert
    expect(result).toEqual({ value: 3, reason: 'ERROR', errorCode: ErrorCode.PARSE_ERROR });
  });

  it('resolveFlag_withMissingValueAndNonErrorReason_shouldReturnDefaultWithParseError', () => {
    // Arrange
    const flags = tableWith({ variant: 'on', reason: 'FALLTHROUGH' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, false, 'boolean', false);

    // Assert
    expect(result).toEqual({ value: false, reason: 'ERROR', errorCode: ErrorCode.PARSE_ERROR });
  });

  it('resolveFlag_withFlagWithoutVariant_shouldOmitVariant', () => {
    // Arrange
    const flags = tableWith({ value: 'blue', reason: 'OFF' });

    // Act
    const result = resolveFlag(flags, CheckoutFlagKey, 'red', 'string', false);

    // Assert
    expect(result).toEqual({ value: 'blue', reason: 'OFF' });
  });
});
