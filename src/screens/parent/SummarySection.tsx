import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { PixelBarChart } from '../../components/PixelBarChart';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelCard, PixelIcon, PixelProgressBar, PixelSlot } from '../../components/PixelCard';
import { ParentDashboardCtx } from './useParentDashboard';

export function SummarySection({ ctx }: { ctx: ParentDashboardCtx }) {
  const { dailyLimitMins, theme, hudLabelText, hudValueText, captionText, quests, coins, analyticsRange, setAnalyticsRange, analytics, verified, homeworkRate, disciplineScore } = ctx;
  return (
    <>
        <PixelCard title="WEEKLY & MONTHLY SUMMARY" badge="ANALYTICS" badgeColor={theme.diamond}>
          {/* Segmented range control: two joined segments in one outline */}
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
                    {range === 7 ? '7-DAY VIEW' : '30-DAY VIEW'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <PixelSlot>
            {/* All-time verified/total — the same tally the child's dashboard
                shows, so parents and the child always see one aligned number. */}
            <Text style={hudLabelText}>TOTAL QUEST PROGRESS (ALL TIME)</Text>
            <Text style={[hudValueText, { color: theme.successText }]}>
              {verified.length}/{quests.length} VERIFIED · {Math.round(homeworkRate * 100)}%
            </Text>
            <PixelProgressBar
              value={verified.length}
              max={Math.max(quests.length, 1)}
              color={theme.emerald}
            />
            {analytics ? (
              <Text style={captionText}>
                Child dashboard shows the same {verified.length}/{quests.length}.
              </Text>
            ) : null}
          </PixelSlot>
          <PixelSlot>
            <Text style={hudLabelText}>
              COMPLETION RATE ({analytics ? `LAST ${analyticsRange} DAYS` : 'ALL TIME'})
            </Text>
            <Text style={[hudValueText, { color: theme.successText }]}>
              {Math.round((analytics ? analytics.completion_rate : homeworkRate) * 100)}%
            </Text>
            <PixelProgressBar
              value={analytics ? analytics.quests_verified : verified.length}
              max={Math.max(analytics ? analytics.quests_total : quests.length, 1)}
              color={theme.emerald}
            />
          </PixelSlot>
          {analytics ? (
            <>
              <PixelSlot>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <View>
                    <Text style={hudLabelText}>QUESTS (LAST {analyticsRange} DAYS)</Text>
                    <Text style={[hudValueText, { color: theme.successText }]}>
                      {analytics.quests_verified}/{analytics.quests_total} VERIFIED
                    </Text>
                  </View>
                  <View>
                    <Text style={hudLabelText}>OVERTIME ALERTS</Text>
                    <Text
                      style={[
                        hudValueText,
                        {
                          color: analytics.total_overtime_alerts > 0 ? theme.redstone : theme.successText,
                        },
                      ]}
                    >
                      {analytics.total_overtime_alerts}
                    </Text>
                  </View>
                </View>
              </PixelSlot>
              <PixelSlot>
                <Text style={hudLabelText}>TOTAL GAMING ({analyticsRange} DAYS)</Text>
                <Text style={[hudValueText, { color: theme.diamond }]}>{analytics.total_playtime_mins} min</Text>
                <Text style={captionText}>
                  Avg {analytics.avg_daily_playtime_mins} min/day · limit {dailyLimitMins} min/day
                </Text>
                <PixelProgressBar
                  value={Math.min(analytics.avg_daily_playtime_mins, dailyLimitMins)}
                  max={dailyLimitMins}
                  color={analytics.avg_daily_playtime_mins > dailyLimitMins ? theme.redstone : theme.diamond}
                />
              </PixelSlot>
              <PixelSlot>
                <Text style={hudLabelText}>DAILY PLAYTIME (LAST {Math.min(analyticsRange, 14)} DAYS)</Text>
                <PixelBarChart
                  items={analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => ({
                    label: d.day.slice(5),
                    value: d.playtime_mins,
                    valueLabel: `${d.playtime_mins}m`,
                    alert: d.overtime_alerts > 0,
                  }))}
                />
                <Text style={[captionText, { marginTop: theme.spacing.xs }]}>
                  Red bars = overtime days · limit {dailyLimitMins} min/day
                </Text>
              </PixelSlot>
              <PixelSlot>
                <Text style={hudLabelText}>DAILY DETAIL</Text>
                {analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => {
                  const isOver = d.overtime_alerts > 0;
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
                        {/* textMuted (caption default) fails 4.5 on redstoneDeep — use textPrimary there. */}
                        <Text style={[captionText, isOver ? { color: theme.textPrimary } : null]}>{d.day.slice(5)}</Text>
                      </View>
                      <Text
                        style={[
                          captionText,
                          {
                            color: isOver ? theme.textPrimary : theme.textSecondary,
                          },
                        ]}
                      >
                        {d.playtime_mins}m · {d.quests_verified}/{d.quests_total} quests
                      </Text>
                    </View>
                  );
                })}
              </PixelSlot>
            </>
          ) : (
            <Text style={captionText}>Cloud analytics unavailable (offline or not configured) — showing all-time local stats.</Text>
          )}
          <PixelSlot>
            <Text style={hudLabelText}>SCREEN-TIME DISCIPLINE SCORE</Text>
            {disciplineScore === null ? (
              <Text style={[captionText, { color: theme.textMuted }]}>— (needs cloud data)</Text>
            ) : (
              <>
                <Text style={[hudValueText, { color: theme.diamond }]}>{Math.round(disciplineScore * 100)}/100</Text>
                <PixelProgressBar value={disciplineScore * 100} max={100} color={theme.diamond} />
              </>
            )}
          </PixelSlot>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[captionText, { marginRight: 5 }]}>Current coin balance:</Text>
            <PixelCoin size={16} style={{ marginRight: 4 }} />
            <Text style={[captionText, { color: theme.goldText }]}>{coins}</Text>
          </View>
        </PixelCard>
    </>
  );
}
