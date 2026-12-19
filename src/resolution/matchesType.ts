import type { JsonValue } from '@openfeature/web-sdk';
import type { FlagType } from './FlagType.js';

/** Whether a served value has the type the caller asked for. Arrays count as objects, as in OpenFeature. */
export function matchesType(value: JsonValue, type: FlagType): boolean {
  if (type === 'object') {
    return typeof value === 'object' && value !== null;
  }

  return typeof value === type;
}
