/**
 * Play policy — the guardian's rules for WHEN a child may play games:
 *  - lock on/off (the on-device game guard)
 *  - an optional play-hours window (e.g. 16:00–21:00; outside it games are locked,
 *    which doubles as "check-out" at night)
 *  - optionally require the daily check-in before any game opens
 *
 * Stored locally per child profile and mirrored best-effort to the Supabase
 * `play_policy` table so the child's phone can pull what the guardian's phone set.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSupabaseClient, logSupabaseError } from './storageService';
import { demoScopedKey } from './demoMode';

export interface PlayPolicy {
  lockEnabled: boolean;
  windowEnabled: boolean;
  /** Minutes after midnight the play window opens. */
  startMin: number;
  /** Minutes after midnight the play window closes. */
  endMin: number;
  requireCheckIn: boolean;
}

export const DEFAULT_PLAY_POLICY: PlayPolicy = {
  lockEnabled: true,
  windowEnabled: false,
  startMin: 16 * 60,
  endMin: 21 * 60,
  requireCheckIn: false,
};

const POLICY_KEY = 'mainquest_play_policy_v1:';

function clampMin(v: unknown, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(24 * 60 - 1, Math.max(0, n));
}

export function normalizePlayPolicy(raw: Partial<PlayPolicy> | null | undefined): PlayPolicy {
  const p = raw ?? {};
  return {
    lockEnabled: p.lockEnabled !== false,
    windowEnabled: p.windowEnabled === true,
    startMin: clampMin(p.startMin, DEFAULT_PLAY_POLICY.startMin),
    endMin: clampMin(p.endMin, DEFAULT_PLAY_POLICY.endMin),
    requireCheckIn: p.requireCheckIn === true,
  };
}

/** "16:00" style label for minutes after midnight. */
export function formatMinuteOfDay(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export async function loadPlayPolicy(profileId: string): Promise<PlayPolicy> {
  try {
    const raw = await AsyncStorage.getItem(demoScopedKey(POLICY_KEY + profileId));
    if (raw) return normalizePlayPolicy(JSON.parse(raw) as Partial<PlayPolicy>);
  } catch {
    // corrupted — fall through to defaults
  }
  return { ...DEFAULT_PLAY_POLICY };
}

async function storeLocal(profileId: string, policy: PlayPolicy): Promise<void> {
  try {
    await AsyncStorage.setItem(demoScopedKey(POLICY_KEY + profileId), JSON.stringify(policy));
  } catch {
    // storage unavailable
  }
}

/** Guardian: save locally and push to the cloud (best-effort). */
export async function savePlayPolicy(profileId: string, policy: PlayPolicy): Promise<PlayPolicy> {
  const next = normalizePlayPolicy(policy);
  await storeLocal(profileId, next);
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('play_policy').upsert({
        profile_id: profileId,
        lock_enabled: next.lockEnabled,
        window_enabled: next.windowEnabled,
        start_min: next.startMin,
        end_min: next.endMin,
        require_checkin: next.requireCheckIn,
        updated_at: new Date().toISOString(),
      });
      if (error) logSupabaseError('playPolicy:upsert', error);
    } catch (err) {
      logSupabaseError('playPolicy:upsert', err);
    }
  }
  return next;
}

/**
 * Child: pull the guardian's policy from the cloud into local storage and return
 * the effective policy (cloud wins when present, else whatever is stored locally).
 */
export async function pullPlayPolicy(profileId: string): Promise<PlayPolicy> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data: row, error } = await supabase
        .from('play_policy')
        .select('lock_enabled, window_enabled, start_min, end_min, require_checkin')
        .eq('profile_id', profileId)
        .maybeSingle();
      if (!error && row) {
        const r = row as {
          lock_enabled: boolean;
          window_enabled: boolean;
          start_min: number;
          end_min: number;
          require_checkin: boolean;
        };
        const fromCloud = normalizePlayPolicy({
          lockEnabled: r.lock_enabled,
          windowEnabled: r.window_enabled,
          startMin: r.start_min,
          endMin: r.end_min,
          requireCheckIn: r.require_checkin,
        });
        await storeLocal(profileId, fromCloud);
        return fromCloud;
      }
    } catch {
      // offline — use the local copy
    }
  }
  return loadPlayPolicy(profileId);
}
