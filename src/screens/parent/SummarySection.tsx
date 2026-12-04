import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PixelBarChart } from '../../components/PixelBarChart';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelCard, PixelIcon, PixelProgressBar, PixelSlot } from '../../components/PixelCard';
import { readableInk } from '../../theme/hudTheme';
import { ParentDashboardCtx } from './useParentDashboard';

export function SummarySection({ ctx }: { ctx: ParentDashboardCtx }) {
  const {
    dailyLimitMins,
    theme,
    hudLabelText,
    hudValueText,
    captionText,
    quests,
    coins,
    analyticsRange,
    setAnalyticsRange,
    analytics,
    verified,
    homeworkRate,
    disciplineScore,
  } = ctx;
  const [showDailyDetail, setShowDailyDetail] = useState(false);

  const doneCount = analytics ? analytics.quests_verified : verified.length;
  const totalCount = analytics ? analytics.quests_total : quests.length;
  const completionPct = Math.round((analytics ? analytics.completion_rate : homeworkRate) * 100);
  const avgGaming = analytics ? analytics.avg_daily_playtime_mins : null;
  const isDayOvertime = (d: { playtime_mins: number; overtime_alerts: number }) =>
    d.playtime_mins > dailyLimitMins || d.overtime_alerts > 0;
  const overtimeAlerts = analytics ? analytics.days.filter(isDayOvertime).length : 0;
  const disciplinePct = disciplineScore !== null ? Math.round(disciplineScore * 100) : null;

  const insightText = analytics
    ? overtimeAlerts > 0
      ? `Last ${analyticsRange} days: ${completionPct}% quests done, avg ${avgGaming}m/day gaming with ${overtimeAlerts} overtime alert${overtimeAlerts === 1 ? '' : 's'}.`
      : `Last ${analyticsRange} days: ${completionPct}% quests done, avg ${avgGaming}m/day gaming (within ${dailyLimitMins}m limit) — great balance!`
    : `All-time local progress: ${verified.length}/${quests.length} quests verified (${completionPct}%). Connect cloud for daily playtime trends.`;

  return (
    <PixelCard icon="abacus" title="PARENT SUMMARY" badge={`${analyticsRange}D`} badgeColor={theme.diamond}>
      {/* Range switcher */}
      <View
        style={{
          flexDirection: 'row',
          borderWidth: 2,
          borderColor: theme.outline,
          marginBottom: theme.spacing.sm,
        }}
      >
        {([7, 30] as const).map((range, i) => {
          const active = analyticsRange === range;
          return (
            <Pressable
              key={range}
              onPress={() => setAnalyticsRange(range)}
              accessibilityRole="tab"
              accessibilityLabel={range === 7 ? '7-day view' : '30-day view'}
              accessibilityState={{ selected: active }}
              style={{
                flex: 1,
                paddingVertical: theme.spacing.sm,
                alignItems: 'center',
                backgroundColor: active ? theme.diamond : theme.slotSurface,
                borderLeftWidth: i > 0 ? 2 : 0,
                borderLeftColor: theme.outline,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.typography.mono,
                  fontSize: theme.typography.body,
                  fontWeight: '700',
                  color: active ? theme.onAccent : theme.textSecondary,
                }}
              >
                {range === 7 ? '7 DAYS' : '30 DAYS'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 1. One-sentence takeaway */}
      <PixelSlot style={{ borderColor: overtimeAlerts > 0 ? theme.redstone : theme.emerald }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PixelIcon name={overtimeAlerts > 0 ? 'cross' : 'check'} size={13} style={{ marginRight: 5 }} />
          <Text style={[hudLabelText, { color: overtimeAlerts > 0 ? theme.redstone : theme.successText }]}>
            {overtimeAlerts > 0 ? 'NEEDS ATTENTION' : 'ON TRACK'}
          </Text>
        </View>
        <Text style={[captionText, { color: theme.textPrimary, marginTop: 4 }]}>{insightText}</Text>
      </PixelSlot>

      {/* 2. 2x2 core KPIs */}
      <View style={{ flexDirection: 'row', gap: theme.spacing.xs, marginBottom: theme.spacing.xs }}>
        <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="old_script" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>QUESTS DONE</Text>
          </View>
          <Text style={[hudValueText, { color: theme.successText, marginTop: 2 }]}>
            {doneCount}/{totalCount}
          </Text>
          <Text style={captionText}>{completionPct}% completed</Text>
        </PixelSlot>
        <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="controller" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>AVG GAMING</Text>
          </View>
          <Text
            style={[
              hudValueText,
              {
                color:
                  avgGaming !== null && avgGaming > dailyLimitMins ? theme.redstone : theme.diamond,
                marginTop: 2,
              },
            ]}
          >
            {avgGaming !== null ? `${avgGaming}m/d` : '—'}
          </Text>
          <Text style={captionText}>Limit {dailyLimitMins}m/d</Text>
        </PixelSlot>
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing.xs, marginBottom: theme.spacing.sm }}>
        <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="hourglass" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>OVERTIME</Text>
          </View>
          <Text
            style={[
              hudValueText,
              { color: overtimeAlerts > 0 ? theme.redstone : theme.successText, marginTop: 2 },
            ]}
          >
            {analytics ? overtimeAlerts : '—'}
          </Text>
          <Text style={captionText}>{overtimeAlerts > 0 ? 'Days over limit' : 'All clear'}</Text>
        </PixelSlot>
        <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="shield" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>DISCIPLINE</Text>
          </View>
          <Text style={[hudValueText, { color: theme.diamond, marginTop: 2 }]}>
            {disciplinePct !== null ? `${disciplinePct}/100` : '—'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            <PixelCoin size={13} style={{ marginRight: 4 }} />
            <Text style={[captionText, { color: theme.goldText }]}>{coins} coins</Text>
          </View>
        </PixelSlot>
      </View>

      {/* Overall progress bar */}
      <PixelSlot>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text style={hudLabelText}>HOMEWORK COMPLETION</Text>
          <Text style={[hudLabelText, { color: theme.successText }]}>{completionPct}%</Text>
        </View>
        <PixelProgressBar value={doneCount} max={Math.max(totalCount, 1)} color={theme.emerald} />
      </PixelSlot>

      {/* 3. Daily playtime chart + collapsible daily breakdown */}
      {analytics ? (
        <PixelSlot style={{ marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="timer" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>DAILY PLAYTIME (LAST {Math.min(analyticsRange, 14)} DAYS)</Text>
          </View>
          <PixelBarChart
            items={analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => ({
              label: d.day.slice(5),
              value: d.playtime_mins,
              valueLabel: `${d.playtime_mins}m`,
              alert: isDayOvertime(d),
            }))}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.spacing.xs }}>
            <Text style={captionText}>Red bars = overtime days</Text>
            <Pressable
              onPress={() => setShowDailyDetail((v) => !v)}
              accessibilityRole="button"
              style={{ paddingVertical: 4, paddingHorizontal: 6 }}
            >
              <Text style={[hudLabelText, { color: theme.diamond }]}>
                {showDailyDetail ? '▴ HIDE LOG' : '▾ DAILY LOG'}
              </Text>
            </Pressable>
          </View>
          {showDailyDetail ? (
            <View style={{ marginTop: theme.spacing.xs }}>
              {analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => {
                const isOver = isDayOvertime(d);
                return (
                  <View
                    key={d.day}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: isOver ? theme.redstoneDeep : undefined,
                      paddingHorizontal: isOver ? theme.spacing.xs : 0,
                      paddingVertical: isOver ? 3 : 2,
                      marginTop: 2,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      {isOver ? <PixelIcon name="cross" size={11} style={{ marginRight: theme.spacing.xs }} /> : null}
                      <Text style={[captionText, isOver ? { color: readableInk(theme.redstoneDeep) } : null]}>{d.day.slice(5)}</Text>
                    </View>
                    <Text style={[captionText, { color: isOver ? readableInk(theme.redstoneDeep) : theme.textSecondary }]}>
                      {d.playtime_mins}m · {d.quests_verified}/{d.quests_total} quests
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </PixelSlot>
      ) : null}
    </PixelCard>
  );
}
