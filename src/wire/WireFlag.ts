import type { JsonValue } from '@openfeature/web-sdk';

/** One flag as the evaluate endpoint serves it (`EvaluatedFlagResponse` in the API's contracts). */
export interface WireFlag {
  /** The served value; absent when the flag errored on the server. */
  value?: JsonValue;
  /** The variation's name, else its index; absent when the flag errored. */
  variant?: string;
  /** OFF, PREREQUISITE_FAILED, TARGET_MATCH, RULE_MATCH, FALLTHROUGH or ERROR. */
  reason: string;
  /** For ERROR only: PARSE_ERROR, FLAG_NOT_FOUND or GENERAL. */
  errorCode?: string;
  /** The served variation's index (API 0.8.0 and later); absent on error and in values cached by older providers. */
  variationIndex?: number;
}
