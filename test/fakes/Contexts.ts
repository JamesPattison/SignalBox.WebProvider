import type { EvaluationContext } from '@openfeature/web-sdk';

/** Alice: a GB user on the pro plan. */
export const AliceContext: EvaluationContext = { targetingKey: 'alice', country: 'GB', plan: 'pro' };

/** Bob: a US user on the free plan. */
export const BobContext: EvaluationContext = { targetingKey: 'bob', country: 'US', plan: 'free' };

/** The local API's base URL, with a trailing slash to check joining. */
export const LocalApiUrl = 'http://localhost:5080/';

/** A fake client key; never a real one. */
export const DemoClientKey = 'sbk_fake_demo_key';
