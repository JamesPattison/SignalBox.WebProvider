import { describe, expect, it } from 'vitest';
import { parseEvaluateBody } from '../../src/http/parseEvaluateBody.js';

describe('parseEvaluateBody', () => {
  it('parseEvaluateBody_withValidBody_shouldReturnBody', () => {
    // Arrange
    const json = { version: 3, flags: { 'banner-text': { value: 'Hello', variant: 'hello', reason: 'FALLTHROUGH' }, broken: { reason: 'ERROR', errorCode: 'GENERAL' } } };

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toEqual(json);
  });

  it('parseEvaluateBody_withFlagsMissing_shouldReturnNull', () => {
    // Arrange
    const json = { version: 3 };

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toBeNull();
  });

  it('parseEvaluateBody_withFlagEntryNotObject_shouldReturnNull', () => {
    // Arrange
    const json = { version: 3, flags: { 'banner-text': 'Hello' } };

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toBeNull();
  });

  it('parseEvaluateBody_withReasonNotString_shouldReturnNull', () => {
    // Arrange
    const json = { version: 3, flags: { 'banner-text': { value: 'Hello', reason: 4 } } };

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toBeNull();
  });

  it('parseEvaluateBody_withVariantNotString_shouldReturnNull', () => {
    // Arrange
    const json = { version: 3, flags: { 'banner-text': { value: 'Hello', variant: 1, reason: 'OFF' } } };

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toBeNull();
  });

  it('parseEvaluateBody_withNull_shouldReturnNull', () => {
    // Arrange
    const json = null;

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toBeNull();
  });

  it('parseEvaluateBody_withFlagsArray_shouldReturnNull', () => {
    // Arrange
    const json = { version: 3, flags: [] };

    // Act
    const body = parseEvaluateBody(json);

    // Assert
    expect(body).toBeNull();
  });
});
