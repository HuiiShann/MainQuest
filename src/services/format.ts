/**
 * Display helpers shared by Child and Parent Mode so the same value reads
 * the same everywhere.
 */

/** "lee" → "Lee", "little bro" → "Little Bro". Leaves inner capitals alone ("McKay"). */
export function displayName(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/(^|\s)(\p{Ll})/gu, (_m, space: string, ch: string) => space + ch.toUpperCase());
}
