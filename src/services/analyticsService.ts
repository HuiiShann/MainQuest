/**
 * analyticsService — DB-backed weekly (7-day) and monthly (30-day) summaries
 * for the Parent Dashboard, served by the get_parent_analytics Postgres RPC.
 * Returns null when Supabase is not configured or the call fails, so the UI
 * can fall back to its local all-time computation.
 */

import { Quest, Redemption } from '../types/database';
import { IS_DEMO_MODE } from '../config/appVariant';
import { buildDemoAnalyticsDays } from '../data/demoSeedData';
import { DEMO_PROFILE_ID, fetchGameUsageHistory, getSupabaseClient, logSupabaseError } from './storageService';
import { demoPlaytimeFor } from './demoData';
import { isDemoActive } from './demoMode';

export interface DailyAnalytics {
  day: string;
  quests_total: number;
  quests_verified: number;
  completion_rate: number;
  playtime_mins: number;
  overtime_alerts: number;
}

export interface AnalyticsSummary {
  days: DailyAnalytics[];
  quests_total: number;
  quests_verified: number;
  completion_rate: number;
  total_playtime_mins: number;
  avg_daily_playtime_mins: number;
  total_overtime_alerts: number;
  worst_day: DailyAnalytics | null;
  best_day: DailyAnalytics | null;
}

function toDaily(row: Record<string, unknown>): DailyAnalytics {
  return {
    day: String(row.day).slice(0, 10),
    quests_total: Number(row.quests_total ?? 0),
    quests_verified: Number(row.quests_verified ?? 0),
    completion_rate: Number(row.completion_rate ?? 0),
    playtime_mins: Number(row.playtime_mins ?? 0),
    overtime_alerts: Number(row.overtime_alerts ?? 0),
  };
}

function summarize(days: DailyAnalytics[]): AnalyticsSummary {
  const questsTotal = days.reduce((sum, d) => sum + d.quests_total, 0);
  const questsVerified = days.reduce((sum, d) => sum + d.quests_verified, 0);
  const playtime = days.reduce((sum, d) => sum + d.playtime_mins, 0);
  const overtime = days.reduce((sum, d) => sum + d.overtime_alerts, 0);
  const active = days.filter((d) => d.quests_total > 0);
  return {
    days,
    quests_total: questsTotal,
    quests_verified: questsVerified,
    completion_rate: questsTotal ? questsVerified / questsTotal : 0,
    total_playtime_mins: playtime,
    avg_daily_playtime_mins: days.length ? Math.round(playtime / days.length) : 0,
    total_overtime_alerts: overtime,
    worst_day: active.length
      ? active.reduce((worst, d) => (d.completion_rate < worst.completion_rate ? d : worst), active[0])
      : null,
    best_day: active.length
      ? active.reduce((best, d) => (d.completion_rate > best.completion_rate ? d : best), active[0])
      : null,
  };
}

/**
 * Fetch the daily analytics series for the last 7 (weekly) or 30 (monthly)
 * days. p_days is clamped server-side to 1..90.
 */
export async function fetchParentAnalytics(
  profileId: string = DEMO_PROFILE_ID,
  days: 7 | 30 = 7,
): Promise<AnalyticsSummary | null> {
  if (IS_DEMO_MODE) {
    return summarize(buildDemoAnalyticsDays(days, 60));
  }
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('get_parent_analytics', {
      p_profile_id: profileId,
      p_days: days,
    });
    if (error) {
      logSupabaseError('analytics', error);
      return null;
    }
    const rows = (Array.isArray(data) ? data : [data]) as Record<string, unknown>[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return summarize(rows.map(toDaily));
  } catch (err) {
    logSupabaseError('analytics', err);
    return null;
  }
}

/**
 * Local fallback summary for the last `days` days built straight from the
 * child's quest and redemption lists — used when the cloud RPC is unavailable
 * (offline mode) or for non-primary paired children who have no cloud rows.
 * Quest totals are grouped by due/created date; playtime comes from the coins
 * spent on playtime redemptions (10 coins = 1 minute by app convention is NOT
 * used — we simply report 0 when there are no logs, so no fake numbers).
 */
export function buildLocalAnalytics(
  quests: Quest[],
  redemptions: Redemption[],
  days: 7 | 30 = 7,
): AnalyticsSummary {
  const dayKeys: string[] = [];
  const daysBackByKey = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dayKeys.push(key);
    daysBackByKey.set(key, i);
  }
  const demo = isDemoActive();
  const questCountByDay = new Map<string, { total: number; verified: number }>();
  for (const q of quests) {
    const day = (q.due_date ?? q.created_at ?? '').slice(0, 10);
    if (!day || !questCountByDay.has(day)) {
      if (day) questCountByDay.set(day, { total: 0, verified: 0 });
    }
    const entry = day ? questCountByDay.get(day) : undefined;
    if (entry) {
      entry.total += 1;
      if (q.status === 'verified') entry.verified += 1;
    }
  }
  const rows = dayKeys.map((day) => {
    const counts = questCountByDay.get(day) ?? { total: 0, verified: 0 };
    // Real analytics report 0 without logs; the demo shows sample playtime instead.
    const sample = demo ? demoPlaytimeFor(daysBackByKey.get(day) ?? 0) : null;
    return {
      day,
      quests_total: counts.total,
      quests_verified: counts.verified,
      completion_rate: counts.total ? counts.verified / counts.total : 0,
      playtime_mins: sample?.mins ?? 0,
      overtime_alerts: sample?.overtime ? 1 : 0,
    };
  });
  const summary = summarize(rows);
  // Redemptions are all-time context, not per-day buckets — expose nothing
  // day-specific from them (keeps the chart honest with zeros).
  void redemptions;
  return summary;
}

/**
 * The playtime_logs behind the weekly/monthly RPC only record in-app "Use game
 * time" sessions. Real phone game usage is uploaded daily to game_usage_daily,
 * so overlay it: a day with a real report uses that number for gaming time.
 */
export async function withRealGameUsage(
  summary: AnalyticsSummary,
  profileId: string,
  days: number,
): Promise<AnalyticsSummary> {
  if (isDemoActive() || IS_DEMO_MODE) return summary;
  const usage = await fetchGameUsageHistory(profileId, days);
  if (usage.length === 0) return summary;
  const byDay = new Map(usage.map((u) => [u.day, u.minutes]));
  return summarize(
    summary.days.map((d) => (byDay.has(d.day) ? { ...d, playtime_mins: byDay.get(d.day) ?? d.playtime_mins } : d)),
  );
}

/** Verify a parent PIN against the profile row via the verify_parent_pin RPC. */
export async function verifyParentPinRemote(
  profileId: string,
  pin: string,
): Promise<boolean | null> {
  if (IS_DEMO_MODE) return null;
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('verify_parent_pin', {
      p_profile_id: profileId,
      p_pin: pin,
    });
    if (error) {
      logSupabaseError('pin', error);
      return null;
    }
    return Boolean(Array.isArray(data) ? data[0] : data);
  } catch (err) {
    logSupabaseError('pin', err);
    return null;
  }
}
