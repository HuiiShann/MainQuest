import React from 'react';
import { Text, View } from 'react-native';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelButton, PixelCard, PixelIcon, PixelSlot } from '../../components/PixelCard';
import { StudentAvatar } from '../../components/StudentAvatar';
import { openUsageAccessSettings } from '../../native/androidMonitor';
import { ParentDashboardCtx } from './useParentDashboard';
import { ParentQuestBoard } from './ParentQuestBoard';
import { displayName } from '../../services/format';

export function MonitorSection({ ctx }: { ctx: ParentDashboardCtx }) {
  const {
    dailyLimitMins,
    childName,
    coins,
    childStreak,
    childAvatarGender,
    childEquippedOutfit,
    childLevel,
    questFilter,
    setQuestFilter,
    theme,
    hudTitleText,
    hudLabelText,
    hudValueText,
    bodyText,
    captionText,
    quests,
    gameMinutes,
    gameLogs,
    needsUsagePermission,
    isSampleUsage,
    showAllQuests,
    setShowAllQuests,
    overtime,
    limitNotchPct,
    verified,
    openQuestDetail,
  } = ctx;
  return (
    <>
        {/* Child quick status overview bar */}
        <PixelCard style={{ paddingVertical: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <StudentAvatar
              skinId={childEquippedOutfit}
              variant={childAvatarGender}
              size={56}
              level={childLevel}
              showBadge={false}
            />
            <View style={{ flex: 1, marginLeft: theme.spacing.sm }}>
              <Text style={[hudTitleText, { fontSize: theme.typography.body }]} numberOfLines={1}>
                {displayName(childName)}
              </Text>
              <Text style={[captionText, { color: theme.textSecondary, marginTop: 2 }]}>
                Level {childLevel} · {verified.length}/{quests.length} quests verified
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                <PixelCoin size={13} style={{ marginRight: 4 }} />
                <Text style={[hudLabelText, { color: theme.goldText, marginRight: theme.spacing.md }]}>
                  {coins} COINS
                </Text>
                <PixelIcon name="fire" size={13} style={{ marginRight: 4 }} />
                <Text style={[hudLabelText, { color: theme.barStreak }]}>
                  {childStreak}D STREAK
                </Text>
              </View>
            </View>
          </View>
        </PixelCard>
        <PixelCard
          icon="timer"
          title="TODAY'S MONITOR"
          badge={overtime ? 'OVERTIME ALERT' : 'WITHIN LIMITS'}
          badgeColor={overtime ? theme.danger : theme.success}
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
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <PixelIcon name="controller" size={13} style={{ marginRight: 5 }} />
                  <Text style={[hudLabelText, { flexShrink: 1 }]} numberOfLines={1}>
                    {isSampleUsage ? 'GAMING (SAMPLE)' : 'GAMING TODAY'}
                  </Text>
                </View>
                <Text
                  style={[
                    hudValueText,
                    {
                      color: overtime ? theme.danger : theme.primary,
                    },
                  ]}
                >
                  {gameMinutes} min
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <PixelIcon name="hourglass" size={13} style={{ marginRight: 5 }} />
                  {/* This is the parent's daily cap, not minutes the child earned. */}
                  <Text style={hudLabelText}>DAILY LIMIT</Text>
                </View>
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
                    {gameMinutes > 0 ? <View style={{ flex: gameMinutes, backgroundColor: theme.primary }} /> : null}
                    {dailyLimitMins - gameMinutes > 0 ? (
                      <View style={{ flex: dailyLimitMins - gameMinutes, backgroundColor: theme.slotSurface }} />
                    ) : null}
                  </>
                ) : (
                  <>
                    <View
                      style={{
                        flex: dailyLimitMins,
                        backgroundColor: theme.primary,
                      }}
                    />
                    <View
                      style={{
                        flex: Math.max(gameMinutes - dailyLimitMins, 1),
                        backgroundColor: theme.danger,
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
                label="Grant usage access"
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
        </PixelCard>
        <ParentQuestBoard
          quests={quests}
          verifiedCount={verified.length}
          questFilter={questFilter}
          setQuestFilter={setQuestFilter}
          showAll={showAllQuests}
          setShowAll={setShowAllQuests}
          onOpenQuest={openQuestDetail}
        />
    </>
  );
}
