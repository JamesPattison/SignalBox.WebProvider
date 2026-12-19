/** JSON with object keys sorted at every level, so equal contexts give equal text whatever their key order. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => (isPlainObject(item) ? sortKeys(item) : item));
}

function isPlainObject(item: unknown): item is Record<string, unknown> {
  return typeof item === 'object' && item !== null && !Array.isArray(item);
}

function sortKeys(item: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]));
}
