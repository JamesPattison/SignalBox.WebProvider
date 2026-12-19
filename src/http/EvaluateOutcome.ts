import type { EvaluateBody } from '../wire/EvaluateBody.js';

/** The result of one call to the evaluate endpoint. A caller's abort is not an outcome: it rejects. */
export type EvaluateOutcome =
  | { kind: 'ok'; body: EvaluateBody; etag: string | null }
  | { kind: 'notModified' }
  | { kind: 'failed'; status: number | null };
