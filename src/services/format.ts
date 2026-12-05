/**
 * Display helpers shared by Child and Parent Mode so the same value reads
 * the same everywhere.
 */

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "lee" → "Lee", "little bro" → "Little Bro". Leaves inner capitals alone ("McKay"). */
export function displayName(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/(^|\s)(\p{Ll})/gu, (_m, space: string, ch: string) => space + ch.toUpperCase());
}

/**
 * Format an ISO timestamp or YYYY-MM-DD date string as "MMM DD"
 * (e.g. "Dec 02"). Returns "" when missing or invalid.
 */
export function formatQuestDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  return `${SHORT_MONTHS[d.getMonth()]} ${dd}`;
}

/**
 * Resolve the ISO timestamp when a verified quest was completed:
 * 1. Explicit `verified_at` recorded on verification.
 * 2. Timestamp embedded in the uploaded Supabase proof URL (`.../<questId>-<epochMs>.<ext>`),
 *    so Parent devices show the exact done date even without a extra DB column.
 * 3. Fallback to `created_at` for older records without either.
 */
export function getQuestDoneIso(quest: {
  verified_at?: string | null;
  proof_image_url?: string | null;
  created_at: string;
}): string {
  if (quest.verified_at) {
    const parsed = new Date(quest.verified_at);
    if (!Number.isNaN(parsed.getTime())) return quest.verified_at;
  }
  if (quest.proof_image_url) {
    const match = /-(\d{13})\.[a-z0-9]+(?:\?|$)/i.exec(quest.proof_image_url);
    if (match) {
      const ms = Number(match[1]);
      // Sanity range: 2020-01-01 to 2100-01-01.
      if (ms >= 1577836800000 && ms <= 4102444800000) {
        return new Date(ms).toISOString();
      }
    }
  }
  return quest.created_at;
}
