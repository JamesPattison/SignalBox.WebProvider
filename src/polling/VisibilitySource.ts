/** The part of `document` the provider uses to refresh when the tab becomes visible. */
export interface VisibilitySource {
  /** Whether the tab is visible. */
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}
