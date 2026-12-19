import type { WireFlag } from './WireFlag.js';

/** The body of a `200` from `POST /client/v1/evaluate` (`EvaluateResponse` in the API's contracts). */
export interface EvaluateBody {
  /** The environment's snapshot version. */
  version: number;
  /** Every client-side flag of the environment, judged for the context, by flag key. */
  flags: Record<string, WireFlag>;
}
