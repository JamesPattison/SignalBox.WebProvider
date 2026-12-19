import { ErrorCode } from '@openfeature/web-sdk';
import type { JsonValue } from '@openfeature/web-sdk';
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/evaluate-response.json' with { type: 'json' };
import { parseEvaluateBody } from '../../src/http/parseEvaluateBody.js';
import type { FlagType } from '../../src/resolution/FlagType.js';
import { resolveFlag } from '../../src/resolution/resolveFlag.js';

/**
 * A `200` body captured from the local API (`POST /client/v1/evaluate`, Demo `dev`, Alice in GB on pro).
 * Recapture it when the API's `Signalbox.Contracts/Client` types change.
 */
const Fixture: unknown = fixture;

function typeOf(value: JsonValue | undefined): FlagType {
  switch (typeof value) {
    case 'boolean': return 'boolean';
    case 'string': return 'string';
    case 'number': return 'number';
    default: return 'object';
  }
}

describe('the evaluate response contract', () => {
  it('evaluateResponse_fixture_shouldParseAndResolveEveryFlag', () => {
    // Arrange
    const body = parseEvaluateBody(Fixture);

    // Act
    const results = Object.entries(body?.flags ?? {}).map(([key, flag]) => resolveFlag(body?.flags ?? {}, key, flag.value ?? null, typeOf(flag.value), false));

    // Assert
    expect(body).not.toBeNull();
    expect(results.length).toBeGreaterThan(0);
    expect(results.map((result) => result.errorCode)).not.toContain(ErrorCode.PARSE_ERROR);
    expect(results.map((result) => result.errorCode)).not.toContain(ErrorCode.TYPE_MISMATCH);
  });
});
