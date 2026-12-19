import type { VisibilitySource } from '../polling/VisibilitySource.js';

/** The page's `localStorage`, or null where it is missing or blocked (reading it can throw). */
export function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The global `fetch`, looked up on each call and called unbound-safe. */
export function defaultFetch(): typeof fetch {
  return (input, init) => globalThis.fetch(input, init);
}

/** The page's `document`, or null outside a browser. */
export function defaultDocument(): VisibilitySource | null {
  return typeof document === 'undefined' ? null : document;
}
