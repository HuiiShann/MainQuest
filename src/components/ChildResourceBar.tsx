import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { AnimatedPixelCoin, AnimatedPixelFire, AnimatedPixelHourglass } from './PixelStatIcons';
import { DailyCheckInModal, isoDay, loadMonth, monthKey } from './DailyCheckInModal';
import { useAppTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/hudTheme';
import { fetchDailyCheckInsFromCloud, loadAppData, subscribeAppData } from '../services/storageService';
import { PixelNoticeModal } from './PixelNoticeModal';

interface Props {
  onOpenTimer: () => void;
  onOpenReward: () => void;
}

interface Resources {
  streakDays: number;
  coins: number;
  /** All game minutes the child has earned and not used yet. */
  gameMins: number;
  checkedInToday: boolean;
}

let lastCloudCheckAt = 0;
const EMPTY: Resources = { streakDays: 0, coins: 0, gameMins: 0, checkedInToday: true };

/** Live streak / coins / game-time numbers; re-reads after every data write.
 *  Also exposes `load` for manual refreshes (e.g. after a check-in). */
function useChildResources(): Resources & { load: () => Promise<void> } {
  const [res, setRes] = useState<Resources>(EMPTY);

  const load = useCallback(async () => {
    const now = new Date();
    const [data, month] = await Promise.all([loadAppData(), loadMonth(monthKey(now))]);
    setRes({
      streakDays: data.profile.streak_days,
      coins: data.profile.coins,
      gameMins: Math.max(0, Math.floor(data.profile.unlocked_playtime_mins)),
      checkedInToday: month.days.includes(isoDay(now)),
    });
    // A new device has no local check-ins: also ask the cloud so the dot clears.
    // Asked at most once a minute: this runs after every data write.
    if (!month.days.includes(isoDay(now)) && Date.now() - lastCloudCheckAt > 60_000) {
      lastCloudCheckAt = Date.now();
      void fetchDailyCheckInsFromCloud().then((days) => {
        if (days.includes(isoDay(now))) setRes((r) => ({ ...r, checkedInToday: true }));
      });
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
    return subscribeAppData(() => void load());
  }, [load]);

  return { ...res, load };
}

interface ChipProps {
  icon: React.ReactNode;
  value: string;
  a11y: string;
  onPress: () => void;
  /** Small dot on the icon — something is waiting (e.g. today's check-in). */
  badge?: boolean;
}

function ResourceChip({ icon, value, a11y, onPress, badge }: ChipProps) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 36,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.slot,
        transform: [{ translateY: pressed ? 1 : 0 }],
        ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
      })}
    >
      <View>
        {icon}
        {badge ? (
          <View
            style={{
              position: 'absolute',
              top: -3,
              right: -4,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: theme.danger,
              borderWidth: 1,
              borderColor: theme.navBg,
            }}
          />
        ) : null}
      </View>
      <Text style={{ fontFamily: fonts.pxBold, fontSize: 14, color: theme.textPrimary }} numberOfLines={1}>
        {value}
      </Text>
    </Pressable>
  );
}

/**
 * Slim always-visible resource bar under the Child Mode header: streak,
 * coins and all earned game minutes. Each chip jumps to where that resource is
 * used; the streak chip opens the daily check-in and shows a dot until
 * today's check-in is done.
 */
export function ChildResourceBar({ onOpenTimer, onOpenReward }: Props) {
  const { streakDays, coins, gameMins, checkedInToday, load } = useChildResources();
  const [checkInVisible, setCheckInVisible] = useState(false);
  const [levelUpCoins, setLevelUpCoins] = useState<number | null>(null);

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <ResourceChip
          icon={<AnimatedPixelFire size={16} />}
          value={`${streakDays} ${streakDays === 1 ? 'day' : 'days'}`}
          a11y={`${streakDays} day streak.${checkedInToday ? '' : ' Check-in available.'} Open daily check-in`}
          onPress={() => setCheckInVisible(true)}
          badge={!checkedInToday}
        />
        <ResourceChip
          icon={<AnimatedPixelCoin size={16} />}
          value={`${coins}`}
          a11y={`${coins} coins. Open reward store`}
          onPress={onOpenReward}
        />
        <ResourceChip
          icon={<AnimatedPixelHourglass size={16} />}
          value={`${gameMins}m`}
          a11y={`${gameMins} game minutes saved up. They carry over to the next day. Open timer`}
          onPress={onOpenTimer}
        />
      </View>
      <DailyCheckInModal
        visible={checkInVisible}
        onClose={() => setCheckInVisible(false)}
        onChanged={() => void load()}
        onLevelUp={(coinsAwarded) => setLevelUpCoins(coinsAwarded)}
      />
      <PixelNoticeModal
        visible={levelUpCoins !== null}
        title="LEVEL UP!"
        message={`Your hero leveled up from checking in every day! +${levelUpCoins ?? 0} coins added to your purse.`}
        tone="success"
        onClose={() => setLevelUpCoins(null)}
      />
    </>
  );
}
