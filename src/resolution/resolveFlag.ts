import { ErrorCode, StandardResolutionReasons } from '@openfeature/web-sdk';
import type { JsonValue, ResolutionDetails } from '@openfeature/web-sdk';
import type { WireFlag } from '../wire/WireFlag.js';
import type { FlagType } from './FlagType.js';
import { matchesType } from './matchesType.js';
import { serverErrorCode } from './serverErrorCode.js';

/**
 * Resolves one flag from the served table. Never throws: anything unusable returns the caller's default
 * with an OpenFeature error code. Reasons are passed through as the server sent them, or CACHED.
 */
export function resolveFlag<T extends JsonValue>(
  flags: Readonly<Record<string, WireFlag>>,
  flagKey: string,
  defaultValue: T,
  type: FlagType,
  cached: boolean,
): ResolutionDetails<T> {
  const flag = Object.hasOwn(flags, flagKey) ? flags[flagKey] : undefined;
  if (flag === undefined) {
    return failed(defaultValue, ErrorCode.FLAG_NOT_FOUND);
  }

  if (flag.reason === StandardResolutionReasons.ERROR) {
    return failed(defaultValue, serverErrorCode(flag.errorCode));
  }

  return served(flag, defaultValue, type, cached);
}

function served<T extends JsonValue>(flag: WireFlag, defaultValue: T, type: FlagType, cached: boolean): ResolutionDetails<T> {
  const value = flag.value;
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
    return failed(defaultValue, ErrorCode.PARSE_ERROR);
  }

  if (!matchesType(value, type)) {
    return failed(defaultValue, ErrorCode.TYPE_MISMATCH);
  }

  const reason = cached ? StandardResolutionReasons.CACHED : flag.reason;
  return flag.variant === undefined ? { value: value as T, reason } : { value: value as T, variant: flag.variant, reason };
}

function failed<T>(defaultValue: T, errorCode: ErrorCode): ResolutionDetails<T> {
  return { value: defaultValue, reason: StandardResolutionReasons.ERROR, errorCode };
}
