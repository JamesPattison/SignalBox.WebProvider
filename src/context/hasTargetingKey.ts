import type { EvaluationContext } from '@openfeature/web-sdk';

/** Whether the context has the non-empty string `targetingKey` the API requires. */
export function hasTargetingKey(context: EvaluationContext): boolean {
  return typeof context.targetingKey === 'string' && context.targetingKey.length > 0;
}
