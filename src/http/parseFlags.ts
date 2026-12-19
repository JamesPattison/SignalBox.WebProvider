import type { WireFlag } from '../wire/WireFlag.js';
import { isRecord } from './isRecord.js';

/** Checks a parsed `flags` object, from the network or from storage; null if any entry is malformed. */
export function parseFlags(json: unknown): Record<string, WireFlag> | null {
  if (!isRecord(json)) {
    return null;
  }

  return Object.values(json).every(isWireFlag) ? (json as Record<string, WireFlag>) : null;
}

function isWireFlag(entry: unknown): boolean {
  return isRecord(entry)
    && typeof entry['reason'] === 'string'
    && isOptionalString(entry['variant'])
    && isOptionalString(entry['errorCode'])
    && (entry['variationIndex'] === undefined || Number.isInteger(entry['variationIndex']));
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}
