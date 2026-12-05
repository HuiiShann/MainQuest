/**
 * App variant configuration (`demo` vs `clean`) driven by EXPO_PUBLIC_APP_VARIANT.
 *
 * - `demo`: Isolated local sandbox pre-populated with >= 3 samples per feature,
 *   auto-authenticated so reviewers can test every screen immediately.
 * - `clean`: Authentic Day-1 new-user experience backed by real Supabase Auth & DB.
 */

export type AppVariant = 'demo' | 'clean';

export const APP_VARIANT: AppVariant =
  process.env.EXPO_PUBLIC_APP_VARIANT === 'demo' ? 'demo' : 'clean';

export const IS_DEMO_MODE = APP_VARIANT === 'demo';

/** Prefix every persisted storage key so `demo` and `clean` never collide in Expo Go. */
export function scopedKey(key: string): string {
  return `${APP_VARIANT}_${key}`;
}
