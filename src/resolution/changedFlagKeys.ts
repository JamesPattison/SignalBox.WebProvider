import { canonicalJson } from '../cache/canonicalJson.js';
import type { WireFlag } from '../wire/WireFlag.js';

/** The keys of flags added, removed, or served differently between two tables, sorted. */
export function changedFlagKeys(before: Readonly<Record<string, WireFlag>>, after: Readonly<Record<string, WireFlag>>): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => canonicalJson(before[key]) !== canonicalJson(after[key])).sort();
}
