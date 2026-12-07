import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { HudBar, HudButton } from '../../components/hud';
import {
  Card,
  KpiCard,
  LimitChart,
  RangeToggle,
  Severity,
  StatusBanner,
  SummarySkeleton,
} from '../../components/summaryParts';
import { useAppTheme } from '../../theme/ThemeContext';
import { fonts, makeType } from '../../theme/hudTheme';
import { openUsageAccessSettings } from '../../native/androidMonitor';
import { formatGameAppName } from '../../services/format';
import { ParentDashboardCtx } from './useParentDashboard';

/** Timestamp captured once at module load — used for period-split deltas. */
const TODAY_MS = Date.now();

/** One plain-sentence verdict computed from the range's numbers. */
function buildVerdict(
  severity: Severity,
  avg: number,
  limit: number,
  overtimeDays: number,
  questRate: number,
): { title: string; body: string } {
  const pct = Math.round(questRate * 100);
  if (severity === 'bad') {
    return {
      title: 'Over the limit',
      body: `Gaming averaged ${avg}m/day against a ${limit}m limit, with ${overtimeDays} overtime day${overtimeDays === 1 ? '' : 's'}. ${pct}% of quests are done.`,
    };
  }
  if (severity === 'warn') {
    const questIssue = questRate < 0.6;
    const body = questIssue
      ? `Only ${pct}% of quests are done — below the 60% pace.`
      : `Gaming has been over the ${limit}m limit on ${overtimeDays} day${overtimeDays === 1 ? '' : 's'} this period.`;
    return { title: 'Keep an eye on this', body };
  }
  return {
    title: 'On track',
    body: `${pct}% of quests done and gaming within the ${limit}m limit.`,
  };
}

export function SummarySection({
  ctx,
  onScanChildQr,
  onOpenSettings,
  onOpenQuests,
}: {
  ctx: ParentDashboardCtx;
  /** Opens the QR pairing modal directly on the SCAN tab (empty state). */
  onScanChildQr: () => void;
  /** Jumps to Parent Settings (StatusBanner "Adjust limit" action). */
  onOpenSettings: () => void;
  /** Jumps to the Parent Dash quest board (StatusBanner "View quests" action). */
  onOpenQuests: () => void;
}) {
  const {
    isChildPaired,
    dailyLimitMins,
    captionText,
    quests,
    analyticsRange,
    setAnalyticsRange,
    analytics,
    verified,
    homeworkRate,
    disciplineScore,
    rangeGameLogs,
    needsUsagePermission,
    isSampleUsage,
  } = ctx;
  const [showDailyDetail, setShowDailyDetail] = useState(false);
  const t = useAppTheme();
  const type = makeType(t);

  const hasData = isChildPaired;
  const loading = hasData && analytics === null;

  const doneCount = hasData ? (analytics ? analytics.quests_verified : verified.length) : 0;
  const totalCount = hasData ? (analytics ? analytics.quests_total : quests.length) : 0;
  const completionPct = hasData ? Math.round((analytics ? analytics.completion_rate : homeworkRate) * 100) : 0;
  const questRate = totalCount > 0 ? doneCount / totalCount : 0;
  const avgGaming = hasData && analytics ? analytics.avg_daily_playtime_mins : null;
  const isDayOvertime = (d: { playtime_mins: number; overtime_alerts: number }) =>
    d.playtime_mins > dailyLimitMins || d.overtime_alerts > 0;
  const overtimeAlerts = hasData && analytics ? analytics.days.filter(isDayOvertime).length : 0;
  const disciplinePct = hasData && disciplineScore !== null ? Math.round(disciplineScore * 100) : null;

  // ---- Severity per the spec rules ----
  const severity: Severity = !hasData
    ? 'warn'
    : avgGaming !== null && (avgGaming > dailyLimitMins || overtimeAlerts >= 3)
      ? 'bad'
      : questRate < 0.6 || overtimeAlerts >= 1
        ? 'warn'
        : 'good';

  const verdict = buildVerdict(severity, avgGaming ?? 0, dailyLimitMins, overtimeAlerts, questRate);
  const rangeLabel = analyticsRange === 7 ? 'week' : '30 days';

  // ---- Deltas vs the previous period of the same length ----
  // The analytics summary only covers the selected range, so deltas compare
  // against the local quest history split at the range boundary; playtime
  // deltas are hidden (no previous-period logs exist locally). TODAY_MS is
  // captured once at module load (impure call outside the component).
  const deltas = useMemo(() => {
    if (!hasData) return {};
    const rangeMs = analyticsRange * 24 * 60 * 60 * 1000;
    const inRange = (iso: string) => {
      const ts = new Date(iso).getTime();
      return Number.isFinite(ts) && ts >= TODAY_MS - rangeMs && ts <= TODAY_MS;
    };
    const inPrev = (iso: string) => {
      const ts = new Date(iso).getTime();
      return Number.isFinite(ts) && ts >= TODAY_MS - 2 * rangeMs && ts < TODAY_MS - rangeMs;
    };
    const cur = quests.filter((q) => inRange(q.due_date ?? q.created_at));
    const prev = quests.filter((q) => inPrev(q.due_date ?? q.created_at));
    const rate = (list: typeof quests) => (list.length ? list.filter((q) => q.status === 'verified').length / list.length : null);
    const curRate = rate(cur);
    const prevRate = rate(prev);
    const questDelta =
      curRate !== null && prevRate !== null
        ? Math.round((curRate - prevRate) * 100)
        : undefined;
    return {
      questDelta,
      hasPrev: prev.length > 0,
    };
  }, [analyticsRange, hasData, quests]);

  // ---- Chart data: bars follow the 7/30 toggle, title always matches ----
  const chartData = useMemo(() => {
    if (!analytics) return [];
    return analytics.days.slice(-analyticsRange).map((d) => ({ date: d.day, minutes: d.playtime_mins }));
  }, [analytics, analyticsRange]);

  // ---- Optional sections (hidden when the data is missing) ----
  const topGames = rangeGameLogs.slice(0, 3);
  const showTopGames = hasData && topGames.length > 0;
  const showUsagePermission = hasData && needsUsagePermission;

  // Quest completion by subject — easy to compute from the quest list.
  const subjectStats = useMemo(() => {
    if (!hasData || quests.length === 0) return [] as { subject: string; done: number; total: number }[];
    const wanted: readonly string[] = ['Math', 'Science', 'English'];
    return wanted
      .map((subject) => {
        const list = quests.filter((q) => q.subject.toLowerCase() === subject.toLowerCase());
        if (list.length === 0) return null;
        const done = list.filter((q) => q.status === 'verified').length;
        return { subject, done, total: list.length };
      })
      .filter((s): s is { subject: string; done: number; total: number } => s !== null);
  }, [hasData, quests]);
  const showSubjectStats = subjectStats.length > 0;

  // ---- Empty state: no child paired ----
  if (!isChildPaired) {
    return (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={type.sectionTitle}>Summary</Text>
          <RangeToggle value={analyticsRange} onChange={setAnalyticsRange} />
        </View>
        <StatusBanner
          severity="warn"
          title="No child paired"
          body="Pair with a child via QR to see their quest completion and playtime trends here."
          actions={[{ label: 'Scan child QR', onPress: onScanChildQr }]}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {/* Header row: Summary + compact range toggle. No avatar/status card
          here — that overview lives on Guardian Dash only; the child switcher
          sits in the app header bar above. */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={type.sectionTitle}>Summary</Text>
        <RangeToggle value={analyticsRange} onChange={setAnalyticsRange} />
      </View>

      {loading ? (
        <SummarySkeleton />
      ) : (
        <>
          {/* 1. Verdict first */}
          <StatusBanner
            severity={severity}
            title={verdict.title}
            body={verdict.body}
            actions={
              severity === 'bad'
                ? [
                    { label: 'Adjust limit', onPress: onOpenSettings },
                    { label: 'View quests', onPress: onOpenQuests },
                  ]
                : severity === 'warn'
                  ? [{ label: 'View quests', onPress: onOpenQuests }]
                  : []
            }
          />

          {/* 2. KPI grid, 2 columns */}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <KpiCard
              label="Quests done"
              value={`${doneCount}/${totalCount}`}
              sub={hasData ? `${completionPct}% completed` : 'No data yet'}
              bar={questRate}
              barMax={1}
              barColor={t.barQuests}
              delta={deltas.hasPrev ? deltas.questDelta : undefined}
              deltaUnit="pt"
              deltaSuffix={`vs last ${rangeLabel}`}
              goodWhen="up"
            />
            <KpiCard
              label="Avg gaming"
              value={avgGaming !== null ? `${avgGaming}m/d` : '—'}
              sub={
                avgGaming !== null
                  ? `${Math.round((avgGaming / Math.max(dailyLimitMins, 1)) * 100)}% of limit (limit ${dailyLimitMins}m/d)`
                  : 'No playtime data'
              }
              bar={avgGaming !== null ? Math.min(avgGaming / Math.max(dailyLimitMins, 1), 1.5) / 1.5 : 0}
              barMax={1}
              barColor={avgGaming !== null && avgGaming > dailyLimitMins ? t.danger : t.success}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <KpiCard
              label="Overtime"
              value={analytics ? `${overtimeAlerts}` : '—'}
              sub={overtimeAlerts > 0 ? 'days over limit' : 'All clear'}
            />
            <KpiCard
              label="Discipline"
              value={disciplinePct !== null ? `${disciplinePct}/100` : '—'}
              sub={disciplinePct !== null ? 'habits & balance score' : 'No data yet'}
            />
          </View>

          {/* 3. Limit chart — bars follow the toggle, title matches */}
          {chartData.length > 0 ? (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={type.sectionTitle}>Daily playtime</Text>
                <Text style={[type.muted, { color: t.textHeading }]}>Last {analyticsRange} days</Text>
              </View>
              <LimitChart data={chartData} limit={dailyLimitMins} avg={avgGaming ?? 0} />
              {isSampleUsage ? (
                <Text style={[type.muted, { color: t.warn, marginTop: 8 }]}>
                  Sample data — install the Android app for real usage tracking.
                </Text>
              ) : null}
            </Card>
          ) : null}

          {/* 4. Usage permission (real Android builds only) */}
          {showUsagePermission ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="alert-triangle" size={16} color={t.warn} />
                <Text style={[type.sectionTitle, { color: t.warn, flex: 1 }]}>Usage access not granted</Text>
              </View>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: t.text, marginTop: 6, marginBottom: 10 }}>
                Real game-time tracking is off until MainQuest is granted Usage Access, so playtime here is a preview.
              </Text>
              <HudButton
                label="Open permission settings"
                variant="primary"
                onPress={() => void openUsageAccessSettings()}
                style={{ marginBottom: 0 }}
              />
            </Card>
          ) : null}

          {/* 5. Top games over the selected 7d / 30d range, top 3 */}
          {showTopGames ? (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={type.sectionTitle}>Top games</Text>
                <Text style={[type.muted, { color: t.textHeading }]}>Last {analyticsRange} days</Text>
              </View>
              {topGames.map((game) => {
                const maxMins = Math.max(...topGames.map((g) => g.minutes_used), 1);
                return (
                  <View key={game.app_name} style={{ marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: t.text, flex: 1 }} numberOfLines={1}>
                        {formatGameAppName(game.app_name)}
                      </Text>
                      <Text style={[type.muted, { color: t.textHeading }]}>{game.minutes_used}m</Text>
                    </View>
                    <HudBar value={game.minutes_used} max={maxMins} color={t.barTime} />
                  </View>
                );
              })}
            </Card>
          ) : null}

          {/* 6. Quest completion by subject */}
          {showSubjectStats ? (
            <Card>
              <Text style={[type.sectionTitle, { marginBottom: 10 }]}>Quests by subject</Text>
              {subjectStats.map((s) => (
                <View key={s.subject} style={{ marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: t.text }}>{s.subject}</Text>
                    <Text style={[type.muted, { color: t.textHeading }]}>
                      {s.done}/{s.total}
                    </Text>
                  </View>
                  <HudBar value={s.done} max={Math.max(s.total, 1)} color={t.barQuests} />
                </View>
              ))}
            </Card>
          ) : null}

          {/* 7. Daily log — always visible, expandable */}
          <Card>
            <Pressable
              onPress={() => setShowDailyDetail((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={showDailyDetail ? 'Hide daily log' : 'Show daily log'}
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}
            >
              <Text style={type.sectionTitle}>Daily log</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[type.muted, { color: t.textHeading }]}>Last {analyticsRange} days</Text>
                <Feather name={showDailyDetail ? 'chevron-up' : 'chevron-down'} size={16} color={t.textMuted} />
              </View>
            </Pressable>
            {showDailyDetail ? (
              <View style={{ marginTop: 4 }}>
                {/* Column header, aligned with the rows below */}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    paddingVertical: 6,
                    borderBottomWidth: 1,
                    borderBottomColor: t.borderSoft,
                  }}
                >
                  <Text style={[captionText, { color: t.textMuted }]}>Date</Text>
                  <Text style={[captionText, { color: t.textMuted }]}>Game time · Homework quests done</Text>
                </View>
                {(analytics?.days ?? []).slice(-analyticsRange).map((d) => {
                  const isOver = isDayOvertime(d);
                  return (
                    <View
                      key={d.day}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingVertical: 6,
                        borderBottomWidth: 1,
                        borderBottomColor: t.borderSoft,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {isOver ? <Feather name="alert-circle" size={12} color={t.danger} /> : null}
                        <Text style={[captionText, { color: t.text }]}>{d.day.slice(5)}</Text>
                      </View>
                      <Text style={[captionText, { color: isOver ? t.danger : t.textSecondary }]}>
                        {d.playtime_mins}m played · {d.quests_verified}/{d.quests_total} quests done
                      </Text>
                    </View>
                  );
                })}
                {(analytics?.days ?? []).length === 0 ? (
                  <Text style={[type.muted, { paddingVertical: 6 }]}>No daily data yet.</Text>
                ) : null}
              </View>
            ) : null}
          </Card>
        </>
      )}
    </View>
  );
}
