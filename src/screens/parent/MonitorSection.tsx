import React from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import { PixelCoin } from '../../components/PixelCoin';
import { AnimatedPixelFire } from '../../components/PixelStatIcons';
import { PixelButton, PixelCard, PixelIcon, PixelSlot } from '../../components/PixelCard';
import { HudButton, withAlpha } from '../../components/hud';
import { IconQrScan } from '../../components/IconQrScan';
import { StudentAvatar } from '../../components/StudentAvatar';
import { openUsageAccessSettings } from '../../native/androidMonitor';
import { ParentDashboardCtx } from './useParentDashboard';
import { ParentQuestBoard } from './ParentQuestBoard';
import { displayName, formatGameAppName } from '../../services/format';

export function MonitorSection({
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
    usageFromCloud,
    reportAgeMins,
    showAllQuests,
    setShowAllQuests,
    overtime,
    limitNotchPct,
    verified,
    openQuestDetail,
    questBoardYRef,
  } = ctx;

  // No child paired yet (or all unpaired): one clean prompt instead of
  // sample status cards, usage bars or quests.
  if (!isChildPaired) {
    return (
      <PixelCard title="NO HERO PAIRED" badge="PAIRING" badgeColor={theme.gold} style={{ paddingVertical: theme.spacing.sm }}>
        <PixelSlot style={{ alignItems: 'center' }}>
          <PixelIcon name="pixel_monster" size={26} style={{ opacity: 0.85, marginBottom: 6 }} />
          <Text style={[hudLabelText, { textAlign: 'center' }]}>PAIR WITH A CHILD FIRST</Text>
          <Text style={[captionText, { color: theme.textSecondary, textAlign: 'center', marginTop: 4 }]}>
            Scan your child&apos;s MainQuest QR code to start monitoring their quests, game time and rewards.
          </Text>
        </PixelSlot>
        <HudButton
          label="SCAN CHILD QR"
          variant="primary"
          onPress={onScanChildQr}
          icon={<IconQrScan size={18} color={theme.primaryInk} />}
          style={{ marginBottom: 0 }}
        />
      </PixelCard>
    );
  }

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
                {/* Same flickering flame sprite as the Child resource bar. */}
                <AnimatedPixelFire size={13} style={{ marginRight: 4 }} />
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
          {overtime && !isSampleUsage ? (
            <PixelSlot style={{ borderColor: theme.dangerEdge }}>
              <Text style={[hudLabelText, { color: theme.danger }]}>OVER TODAY&apos;S LIMIT</Text>
              <Text style={[captionText, { color: theme.textPrimary, marginTop: 2 }]}>
                {displayName(childName)} has played {gameMinutes} min today — {gameMinutes - dailyLimitMins} min past the {dailyLimitMins} min limit.
              </Text>
            </PixelSlot>
          ) : null}
          {usageFromCloud && !isSampleUsage && (reportAgeMins === null || reportAgeMins > 20) ? (
            <PixelSlot
              style={{
                // Full yellow frame + soft yellow fill (like Summary's "On track").
                borderColor: theme.goldBorder,
                borderBottomColor: theme.goldBorder,
                borderBottomWidth: 2,
                backgroundColor: withAlpha(theme.gold, 0.14),
              }}
            >
              <Text style={[hudLabelText, { color: theme.goldText }]}>
                {reportAgeMins === null ? 'NO REPORT FROM CHILD PHONE TODAY' : `NO REPORT FOR ${reportAgeMins} MIN`}
              </Text>
              <Text style={[captionText, { color: theme.textPrimary, marginTop: 2 }]}>
                Game time below may be out of date. Usage Access may be off, the app was stopped, or the phone is offline —
                ask {displayName(childName)} to open MainQuest once.
              </Text>
            </PixelSlot>
          ) : null}
          {isSampleUsage ? (
            <PixelSlot
              style={{
                borderColor: theme.goldBorder,
                borderBottomColor: theme.goldBorder,
                borderBottomWidth: 2,
                backgroundColor: withAlpha(theme.gold, 0.14),
              }}
            >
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
                  <PixelIcon name="controller" size={13} style={{ marginRight: 8 }} />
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
                  <PixelIcon name="hourglass" size={13} style={{ marginRight: 8 }} />
                  {/* This is the guardian's daily cap, not minutes the child earned. */}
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
                <PixelIcon name="shield" size={16} style={{ marginRight: theme.spacing.sm }} />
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: theme.spacing.xs }}>
                    <PixelIcon name="controller" size={14} style={{ marginRight: theme.spacing.sm }} />
                    <Text style={[bodyText, { flex: 1 }]} numberOfLines={1}>
                      {formatGameAppName(log.app_name)}
                    </Text>
                  </View>
                  <Text style={[bodyText, { color: theme.goldText }]}>{log.minutes_used}m</Text>
                </View>
              ))}
            </PixelSlot>
          ) : null}
        </PixelCard>
        <View
          onLayout={(e: LayoutChangeEvent) => {
            // Record the quest board's page offset (valid inside the
            // ScrollView) so "View quests" can scroll straight to it.
            questBoardYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <ParentQuestBoard
            quests={quests}
            verifiedCount={verified.length}
            questFilter={questFilter}
            setQuestFilter={setQuestFilter}
            showAll={showAllQuests}
            setShowAll={setShowAllQuests}
            onOpenQuest={openQuestDetail}
          />
        </View>
    </>
  );
}
