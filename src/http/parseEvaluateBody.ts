import type { EvaluateBody } from '../wire/EvaluateBody.js';
import { isRecord } from './isRecord.js';
import { parseFlags } from './parseFlags.js';

/** Checks the shape of a parsed `200` body; null when it is not an evaluate response. */
export function parseEvaluateBody(json: unknown): EvaluateBody | null {
  if (!isRecord(json) || typeof json['version'] !== 'number') {
    return null;
  }

  const flags = parseFlags(json['flags']);
  return flags === null ? null : { version: json['version'], flags };
}
