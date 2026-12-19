import type { VisibilitySource } from './VisibilitySource.js';

/** Calls `onVisible` whenever the tab becomes visible and `onHidden` when it is hidden; returns a function that stops watching. */
export function watchVisibility(source: VisibilitySource | null, onVisible: () => void, onHidden: () => void = () => undefined): () => void {
  if (source === null) {
    return () => undefined;
  }

  const listener = (): void => {
    if (source.visibilityState === 'visible') {
      onVisible();
    } else {
      onHidden();
    }
  };
  source.addEventListener('visibilitychange', listener);
  return () => { source.removeEventListener('visibilitychange', listener); };
}
