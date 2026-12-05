import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PixelBarChart } from '../../components/PixelBarChart';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelIcon, PixelProgressBar, PixelSlot } from '../../components/PixelCard';
import { HudButton, Panel } from '../../components/hud';
import { IconQrScan } from '../../components/IconQrScan';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType, readableInk } from '../../theme/hudTheme';
import { ParentDashboardCtx } from './useParentDashboard';

export function SummarySection({
  ctx,
  onScanChildQr,
}: {
  ctx: ParentDashboardCtx;
  /** Opens the QR pairing modal directly on the SCAN tab (empty state). */
  onScanChildQr: () => void;
}) {
  const {
    isChildPaired,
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
  const type = makeType(useAppTheme());

  const doneCount = isChildPaired ? (analytics ? analytics.quests_verified : verified.length) : 0;
  const totalCount = isChildPaired ? (analytics ? analytics.quests_total : quests.length) : 0;
  const completionPct = isChildPaired ? Math.round((analytics ? analytics.completion_rate : homeworkRate) * 100) : 0;
  const avgGaming = isChildPaired && analytics ? analytics.avg_daily_playtime_mins : null;
  const isDayOvertime = (d: { playtime_mins: number; overtime_alerts: number }) =>
    d.playtime_mins > dailyLimitMins || d.overtime_alerts > 0;
  const overtimeAlerts = isChildPaired && analytics ? analytics.days.filter(isDayOvertime).length : 0;
  const disciplinePct = isChildPaired && disciplineScore !== null ? Math.round(disciplineScore * 100) : null;

  const insightText = !isChildPaired
    ? 'Pair with a child via QR to see their quest completion and playtime trends here.'
    : analytics
    ? overtimeAlerts > 0
      ? `Last ${analyticsRange} days: ${completionPct}% quests done, avg ${avgGaming}m/day gaming with ${overtimeAlerts} overtime alert${overtimeAlerts === 1 ? '' : 's'}.`
      : `Last ${analyticsRange} days: ${completionPct}% quests done, avg ${avgGaming}m/day gaming (within ${dailyLimitMins}m limit) — great balance!`
    : `All-time local progress: ${verified.length}/${quests.length} quests verified (${completionPct}%). Connect cloud for daily playtime trends.`;

  return (
    <Panel style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PixelIcon name="abacus" size={16} />
          <Text style={type.sectionTitle}>Summary</Text>
        </View>
        <Text style={type.muted}>Last {analyticsRange} days</Text>
      </View>
      {/* Range switcher — same pill tabs as the Quests filter */}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: theme.spacing.sm }} accessibilityRole="tablist">
        {([7, 30] as const).map((range) => {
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
                minHeight: 40,
                justifyContent: 'center',
                alignItems: 'center',
                borderRadius: 8,
                borderWidth: 2,
                borderColor: active ? theme.primary : theme.border,
                backgroundColor: active ? theme.primary : 'transparent',
              }}
            >
              <Text style={[type.button, { fontSize: 13, color: active ? readableInk(theme.primary) : theme.textSecondary }]}>
                {range === 7 ? '7 days' : '30 days'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 1. One-sentence takeaway */}
      <PixelSlot style={{ borderColor: isChildPaired && overtimeAlerts > 0 ? theme.danger : theme.success }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PixelIcon name={!isChildPaired ? 'pixel_monster' : overtimeAlerts > 0 ? 'cross' : 'check'} size={13} style={{ marginRight: 5 }} />
          <Text style={[hudLabelText, { color: !isChildPaired ? theme.textMuted : overtimeAlerts > 0 ? theme.danger : theme.successText }]}>
            {!isChildPaired ? 'NO CHILD PAIRED' : overtimeAlerts > 0 ? 'NEEDS ATTENTION' : 'ON TRACK'}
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
            {isChildPaired ? `${doneCount}/${totalCount}` : '—'}
          </Text>
          <Text style={captionText}>{isChildPaired ? `${completionPct}% completed` : 'No data yet'}</Text>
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
                  avgGaming !== null && avgGaming > dailyLimitMins ? theme.danger : theme.primary,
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
              { color: overtimeAlerts > 0 ? theme.danger : theme.successText, marginTop: 2 },
            ]}
          >
            {isChildPaired ? (analytics ? overtimeAlerts : '—') : '—'}
          </Text>
          <Text style={captionText}>{!isChildPaired ? 'No data yet' : overtimeAlerts > 0 ? 'Days over limit' : 'All clear'}</Text>
        </PixelSlot>
        <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="shield" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>DISCIPLINE</Text>
          </View>
          <Text style={[hudValueText, { color: theme.primary, marginTop: 2 }]}>
            {disciplinePct !== null ? `${disciplinePct}/100` : '—'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            <PixelCoin size={13} style={{ marginRight: 4 }} />
            <Text style={[captionText, { color: theme.goldText }]}>{isChildPaired ? `${coins} coins` : '— coins'}</Text>
          </View>
        </PixelSlot>
      </View>

      {/* Overall progress bar */}
      <PixelSlot>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text style={hudLabelText}>HOMEWORK COMPLETION</Text>
          <Text style={[hudLabelText, { color: theme.successText }]}>{isChildPaired ? `${completionPct}%` : '—'}</Text>
        </View>
        <PixelProgressBar value={doneCount} max={Math.max(totalCount, 1)} color={theme.success} />
      </PixelSlot>

      {/* Pair prompt — no child means no chart, no sample numbers. */}
      {!isChildPaired ? (
        <PixelSlot style={{ marginBottom: 0, alignItems: 'center' }}>
          <IconQrScan size={22} color={theme.primary} />
          <Text style={[hudLabelText, { marginTop: 6 }]}>PAIR A CHILD TO UNLOCK TRENDS</Text>
          <Text style={[captionText, { color: theme.textSecondary, textAlign: 'center', marginTop: 4, marginBottom: theme.spacing.xs }]}>
            Daily playtime charts and quest trends appear once your child is paired via QR.
          </Text>
          <HudButton
            label="SCAN CHILD QR"
            variant="primary"
            onPress={onScanChildQr}
            icon={<IconQrScan size={18} color={theme.primaryInk} />}
            style={{ marginBottom: 0 }}
          />
        </PixelSlot>
      ) : analytics ? (
        <PixelSlot style={{ marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="timer" size={12} style={{ marginRight: 4 }} />
            <Text style={hudLabelText}>DAILY PLAYTIME, MIN (LAST {Math.min(analyticsRange, 14)} DAYS)</Text>
          </View>
          <PixelBarChart
            color={theme.primary}
            alertColor={theme.danger}
            items={analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => ({
              label: d.day.slice(5),
              value: d.playtime_mins,
              // Unit lives in the title so narrow columns never truncate.
              valueLabel: `${d.playtime_mins}`,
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
              <Text style={[hudLabelText, { color: theme.primary }]}>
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
                      backgroundColor: isOver ? theme.dangerEdge : undefined,
                      paddingHorizontal: isOver ? theme.spacing.xs : 0,
                      paddingVertical: isOver ? 3 : 2,
                      marginTop: 2,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      {isOver ? <PixelIcon name="cross" size={11} style={{ marginRight: theme.spacing.xs }} /> : null}
                      <Text style={[captionText, isOver ? { color: readableInk(theme.dangerEdge) } : null]}>{d.day.slice(5)}</Text>
                    </View>
                    <Text style={[captionText, { color: isOver ? readableInk(theme.dangerEdge) : theme.textSecondary }]}>
                      {d.playtime_mins}m · {d.quests_verified}/{d.quests_total} quests
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </PixelSlot>
      ) : null}
    </Panel>
  );
}
