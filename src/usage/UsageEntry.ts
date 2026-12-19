/** How often one flag served one variation (`null`: the caller's default) since the last report. */
export interface UsageEntry {
  /** The flag key. */
  key: string;
  /** The served variation's index, or null when the caller's default was served. */
  variation: number | null;
  /** How many reads. */
  count: number;
}
