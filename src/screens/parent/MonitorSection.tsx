import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelButton, PixelCard, PixelIcon, PixelSlot } from '../../components/PixelCard';
import { Quest } from '../../types/database';
import { openUsageAccessSettings } from '../../native/androidMonitor';
import { ParentDashboardCtx } from './useParentDashboard';
import { cleanQuestTitle, isOverdue } from '../../services/questRules';
import { normalizeSubject } from '../../services/ilmuAi';

export function MonitorSection({ ctx }: { ctx: ParentDashboardCtx }) {
  const { dailyLimitMins, theme, hudLabelText, hudValueText, bodyText, captionText, quests, gameMinutes, gameLogs, needsUsagePermission, isSampleUsage, showAllQuests, setShowAllQuests, overtime, limitNotchPct, verified, openQuestDetail } = ctx;
  const overdueCount = quests.filter((q) => q.status !== 'verified' && isOverdue(q.due_date, q.created_at)).length;
  return (
    <>
        <PixelCard
          title="TODAY'S MONITOR"
          badge={overtime ? 'OVERTIME ALERT' : 'WITHIN LIMITS'}
          badgeColor={overtime ? theme.redstone : theme.emerald}
        >
          {isSampleUsage ? (
            <PixelSlot style={{ borderColor: theme.goldBorder }}>
              <Text style={[hudLabelText, { color: theme.goldText }]}>SAMPLE DATA</Text>
              <Text style={[captionText, { color: theme.textPrimary, marginTop: 2 }]}>
                Game usage below is example data. Install the Android app and allow Usage Access to see your child&apos;s real usage.
              </Text>
            </PixelSlot>
          ) : null}
          <PixelSlot>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View>
                <Text style={hudLabelText}>{isSampleUsage ? 'GAMING TODAY (SAMPLE)' : 'TRACKED GAMING TODAY'}</Text>
                <Text
                  style={[
                    hudValueText,
                    {
                      color: overtime ? theme.redstone : theme.diamond,
                    },
                  ]}
                >
                  {gameMinutes} min
                </Text>
              </View>
              <View>
                <Text style={hudLabelText}>EARNED ALLOWANCE</Text>
                <Text style={[hudValueText, { color: theme.goldText }]}>{dailyLimitMins} min</Text>
              </View>
            </View>
            {/* Single usage bar: used part fills diamond, remaining shows as the
              empty slot; overtime extends redstone past a gold limit notch. */}
            <View style={{ position: 'relative', marginVertical: theme.spacing.xs }}>
              <View
                style={{
                  flexDirection: 'row',
                  height: 12,
                  borderWidth: 1,
                  borderColor: theme.outline,
                }}
              >
                {!overtime ? (
                  <>
                    {/* Segments render only when non-empty: 0 min shows no
                        diamond sliver, exactly-at-limit shows no empty sliver. */}
                    {gameMinutes > 0 ? <View style={{ flex: gameMinutes, backgroundColor: theme.diamond }} /> : null}
                    {dailyLimitMins - gameMinutes > 0 ? (
                      <View style={{ flex: dailyLimitMins - gameMinutes, backgroundColor: theme.slotSurface }} />
                    ) : null}
                  </>
                ) : (
                  <>
                    <View
                      style={{
                        flex: dailyLimitMins,
                        backgroundColor: theme.diamond,
                      }}
                    />
                    <View
                      style={{
                        flex: Math.max(gameMinutes - dailyLimitMins, 1),
                        backgroundColor: theme.redstone,
                      }}
                    />
                  </>
                )}
              </View>
              {/* Limit notch: the bar spans max(used, limit), so the limit sits
                  at limit/total. At 100% (within limits) it is pinned to the
                  right edge instead, so it can't spill past the border. */}
              <View
                style={{
                  position: 'absolute',
                  top: -3,
                  bottom: -3,
                  width: 2,
                  backgroundColor: theme.gold,
                  ...(limitNotchPct >= 100 ? { right: 0 } : { left: `${limitNotchPct}%`, marginLeft: -1 }),
                }}
              />
            </View>
            <Text style={captionText}>
              {gameMinutes} / {dailyLimitMins} min
            </Text>
          </PixelSlot>
          {/* Real Android builds: Usage Access missing -> tracking is disabled.
              One tap jumps to the system grant screen. Mocks never show this. */}
          {needsUsagePermission ? (
            <PixelSlot>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PixelIcon name="shield" size={16} style={{ marginRight: theme.spacing.xs }} />
                <Text style={[hudLabelText, { color: theme.goldText, flex: 1 }]}>
                  USAGE ACCESS NEEDED
                </Text>
              </View>
              <Text style={[captionText, { marginVertical: theme.spacing.xs }]}>
                Real game-time tracking is off until MainQuest is granted Usage Access. Data shown below is a preview.
              </Text>
              <PixelButton
                label="GRANT USAGE ACCESS"
                onPress={() => {
                  void openUsageAccessSettings();
                }}
                color={theme.gold}
                style={{ marginBottom: 0 }}
              />
            </PixelSlot>
          ) : null}
          {gameLogs.length > 0 ? (
            <PixelSlot>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>{isSampleUsage ? 'GAME APPS TODAY (SAMPLE)' : 'GAME APPS TODAY'}</Text>
              {gameLogs.map((log, idx) => (
                <View
                  key={log.app_name}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingVertical: theme.spacing.xs,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: theme.outline,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <PixelIcon name="controller" size={14} style={{ marginRight: theme.spacing.xs }} />
                    <Text style={bodyText}>{log.app_name}</Text>
                  </View>
                  <Text style={[bodyText, { color: theme.goldText }]}>{log.minutes_used}m</Text>
                </View>
              ))}
            </PixelSlot>
          ) : null}
          <PixelSlot>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: theme.spacing.xs,
              }}
            >
              <Text style={hudLabelText}>QUESTS</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {overdueCount > 0 ? (
                  <Text style={[hudLabelText, { color: theme.redstone, marginRight: 8 }]}>
                    {overdueCount} OVERDUE
                  </Text>
                ) : null}
                <Text style={[hudLabelText, { color: theme.successText }]}>
                  {verified.length}/{quests.length}
                </Text>
                <PixelIcon name="check" size={12} style={{ marginLeft: 4 }} />
              </View>
            </View>
            {quests.length === 0 ? (
              <Text style={captionText}>No quests logged today yet.</Text>
            ) : (
              [...quests]
                .sort((a, b) => {
                  // Photo-bearing unreviewed first, then pending, then the rest.
                  // Sorting happens for both collapsed and expanded views so
                  // SHOW ALL never reorders the list.
                  const rank = (x: Quest) => (x.proof_image_url && x.status !== 'verified' ? 0 : x.status === 'pending' ? 1 : 2);
                  return rank(a) - rank(b);
                })
                .slice(0, showAllQuests ? quests.length : 8)
                .map((q) => {
                  const statusIcon = q.status === 'verified' ? 'check' : q.status === 'rejected' ? 'cross' : 'question_mark';
                  const hasProof = Boolean(q.proof_image_url);
                  const overdue = q.status !== 'verified' && isOverdue(q.due_date, q.created_at);
                  return (
                    <Pressable
                      key={q.id}
                      onPress={() => openQuestDetail(q)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: pressed ? theme.cardSurface : theme.canvas,
                        borderWidth: 1,
                        borderColor: hasProof ? theme.diamondDeep : theme.outline,
                        paddingHorizontal: theme.spacing.sm,
                        paddingVertical: theme.spacing.xs,
                        marginTop: theme.spacing.xs,
                        ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                      })}
                    >
                      <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <PixelIcon name={statusIcon} size={12} style={{ marginRight: theme.spacing.xs }} />
                          <Text
                            style={[
                              captionText,
                              {
                                flex: 1,
                                color:
                                  q.status === 'verified'
                                    ? theme.successText
                                    : q.status === 'rejected'
                                      ? theme.redstone
                                      : theme.goldText,
                              },
                            ]}
                            numberOfLines={2}
                          >
                            {cleanQuestTitle(q.title)}
                          </Text>
                        </View>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            marginTop: 3,
                          }}
                        >
                          <Text style={[hudLabelText, { color: theme.textMuted, marginRight: 5 }]}>{normalizeSubject(q.subject, q.title)} ·</Text>
                          <PixelCoin size={11} style={{ marginRight: 3 }} />
                          <Text style={[hudLabelText, { color: theme.textMuted }]}>
                            {q.xp_coins} · +{q.reward_mins}m
                          </Text>
                          {overdue ? (
                            <Text style={[hudLabelText, { color: theme.redstone, marginLeft: 6 }]}>
                              OVERDUE
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      {hasProof ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: theme.diamondDeep,
                            borderWidth: 1,
                            borderColor: theme.diamond,
                            paddingHorizontal: theme.spacing.xs,
                            paddingVertical: 2,
                          }}
                        >
                          <PixelIcon name="photo" size={11} style={{ marginRight: 4 }} />
                          <Text style={[hudLabelText, { color: theme.diamond }]}>VIEW</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })
            )}
            {quests.length > 8 ? (
              <PixelButton
                label={showAllQuests ? 'SHOW LESS' : `SHOW ALL (${quests.length})`}
                onPress={() => setShowAllQuests((v) => !v)}
                color={theme.slotSurface}
                textStyle={{ color: theme.textPrimary }}
                style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
              />
            ) : null}
            <Text style={[captionText, { color: theme.textMuted, marginTop: theme.spacing.xs }]}>
              Tap a quest to view its proof and AI feedback.
            </Text>
          </PixelSlot>
        </PixelCard>
    </>
  );
}
