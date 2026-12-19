import type { VisibilitySource } from './VisibilitySource.js';

/** Calls `onVisible` whenever the tab becomes visible; returns a function that stops watching. */
export function watchVisibility(source: VisibilitySource | null, onVisible: () => void): () => void {
  if (source === null) {
    return () => undefined;
  }

  const listener = (): void => {
    if (source.visibilityState === 'visible') {
      onVisible();
    }
  };
  source.addEventListener('visibilitychange', listener);
  return () => { source.removeEventListener('visibilitychange', listener); };
}
