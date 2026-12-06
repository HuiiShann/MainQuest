import { useSafeInsets } from './AppSafeArea';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scopedKey } from '../config/appVariant';
import { PixelButton, PixelCard, PixelProgressBar, usePixelStyles } from './PixelCard';
import { PixelChest, ChestTier } from './PixelChest';
import { useAppTheme } from '../theme/ThemeContext';
import { readableInk } from '../theme/hudTheme';
import {
  awardCheckInXp,
  awardCoinsAndMinutes,
  fetchDailyCheckInsFromCloud,
  syncDailyCheckInToCloud,
  updateProfile,
} from '../services/storageService';
import { LEVEL_UP_COIN_REWARD } from '../services/questRules';
import { profileScopedKey } from '../services/demoMode';

export const CHECKIN_KEY_PREFIX = scopedKey('mainquest_checkin_');

/** Monthly milestone chest: check-in day threshold → coin reward. */
interface Milestone {
  day: number;
  coins: number;
  tier: ChestTier;
}

interface CheckInMonth {
  /** ISO day strings ('YYYY-MM-DD') the child checked in. */
  days: string[];
  /** Milestone ids ('d5' | 'd10' | 'd15' | 'full') already claimed. */
  claimed: string[];
}

const EMPTY_MONTH: CheckInMonth = { days: [], claimed: [] };

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function loadMonth(key: string): Promise<CheckInMonth> {
  try {
    const raw = await AsyncStorage.getItem(profileScopedKey(CHECKIN_KEY_PREFIX + key));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CheckInMonth>;
      return {
        days: Array.isArray(parsed.days) ? parsed.days.filter((d) => typeof d === 'string') : [],
        claimed: Array.isArray(parsed.claimed) ? parsed.claimed.filter((c) => typeof c === 'string') : [],
      };
    }
  } catch {
    // corrupted value — treat as empty
  }
  return EMPTY_MONTH;
}

async function saveMonth(key: string, data: CheckInMonth): Promise<void> {
  try {
    await AsyncStorage.setItem(profileScopedKey(CHECKIN_KEY_PREFIX + key), JSON.stringify(data));
  } catch {
    // storage unavailable — check-ins just won't persist
  }
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface DailyCheckInModalProps {
  visible: boolean;
  onClose: () => void;
  /** Fired after a check-in or chest claim so the dashboard can refresh coins/streak. */
  onChanged?: () => void | Promise<void>;
  /** Retro level-up banner ("LEVEL UP! +50 COINS") after a check-in levels the hero. */
  onLevelUp?: (coinsAwarded: number) => void;
}

/**
 * Daily check-in calendar + monthly milestone chest rewards (pixel RPG
 * styling). Check-ins are persisted in AsyncStorage keyed by 'YYYY-MM';
 * checking in updates the profile streak, and claiming a milestone chest
 * awards its coin bonus once per month.
 */
export function DailyCheckInModal({ visible, onClose, onChanged, onLevelUp }: DailyCheckInModalProps) {
  const theme = useAppTheme();
  const safe = useSafeInsets();
  const { hudTitleText, hudLabelText, captionText } = usePixelStyles();
  // Snapshot of "now" taken once per mount so derived date constants stay
  // referentially stable for memoization.
  const now = useMemo(() => new Date(), []);
  const key = useMemo(() => monthKey(now), [now]);
  const today = useMemo(() => isoDay(now), [now]);
  const daysInMonth = useMemo(() => new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), [now]);
  const firstWeekday = useMemo(() => new Date(now.getFullYear(), now.getMonth(), 1).getDay(), [now]);

  const milestones: Milestone[] = useMemo(
    () => [
      { day: 5, coins: 10, tier: 'small' },
      { day: 10, coins: 20, tier: 'medium' },
      { day: 15, coins: 35, tier: 'large' },
      { day: daysInMonth, coins: 60, tier: 'grand' },
    ],
    [daysInMonth],
  );

  const [month, setMonth] = useState<CheckInMonth>(EMPTY_MONTH);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void Promise.all([loadMonth(key), fetchDailyCheckInsFromCloud()]).then(([localData, cloudDays]) => {
      if (cancelled) return;
      const monthCloudDays = cloudDays.filter((d) => d.startsWith(`${key}-`));
      if (monthCloudDays.length > 0) {
        const merged = Array.from(new Set([...localData.days, ...monthCloudDays]));
        if (merged.length !== localData.days.length) {
          const updated: CheckInMonth = { ...localData, days: merged };
          void saveMonth(key, updated);
          setMonth(updated);
          return;
        }
      }
      setMonth(localData);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, key]);

  const checkedCount = month.days.length;
  const checkedToday = month.days.includes(today);

  /** Longest run of consecutive days ending today (this month + previous). */
  const computeStreak = useCallback(async (): Promise<number> => {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const [cur, prevData] = await Promise.all([loadMonth(key), loadMonth(monthKey(prev))]);
    const set = new Set([...prevData.days, ...cur.days]);
    let streak = 0;
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Walk backwards from today while each day is checked in.
    while (set.has(isoDay(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [now, key]);

  const checkInToday = async () => {
    if (checkedToday || busy) return;
    setBusy(true);
    try {
      const next: CheckInMonth = { ...month, days: [...month.days, today] };
      setMonth(next);
      await saveMonth(key, next);
      void syncDailyCheckInToCloud(today, 1);
      const streak = await computeStreak();
      // +1 XP per check-in; every level gained pays LEVEL_UP_COIN_REWARD coins.
      const { levelsGained, coinsAwarded } = await awardCheckInXp();
      await updateProfile({ streak_days: streak });
      if (levelsGained > 0) onLevelUp?.(coinsAwarded || LEVEL_UP_COIN_REWARD);
      await onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const claimChest = async (milestone: Milestone) => {
    const id = milestone.day === daysInMonth ? 'full' : `d${milestone.day}`;
    const unlocked = checkedCount >= milestone.day;
    if (busy || !unlocked || month.claimed.includes(id)) return;
    setBusy(true);
    try {
      const next: CheckInMonth = { ...month, claimed: [...month.claimed, id] };
      setMonth(next);
      await saveMonth(key, next);
      await awardCoinsAndMinutes(milestone.coins, 0);
      await onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  // Calendar cells: leading blanks before day 1, then 1..daysInMonth, then
  // trailing blanks so the final week always holds exactly 7 cells — days
  // 27–31 can never stretch wider than the rest of the grid.
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ...Array.from({ length: totalCells - firstWeekday - daysInMonth }, () => null),
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.md, paddingTop: theme.spacing.md + safe.top, paddingBottom: theme.spacing.md + safe.bottom }}>
        <PixelCard
          title="DAILY CHECK-IN"
          badge={`${checkedCount}/${daysInMonth}`}
          badgeColor={theme.gold}
          style={{ marginBottom: 0, maxHeight: '90%' }}
        >
          <ScrollView nestedScrollEnabled>
            {/* Month header */}
            <Text style={[hudTitleText, { color: theme.goldText, textAlign: 'center', marginBottom: theme.spacing.xs }]}>
              {MONTH_NAMES[now.getMonth()].toUpperCase()} {now.getFullYear()}
            </Text>
            <Text style={[captionText, { textAlign: 'center', marginBottom: theme.spacing.sm }]}>
              Check in every day to build your streak and open the milestone chests.
            </Text>

            {/* Milestone progress + chests */}
            <PixelProgressBar value={checkedCount} max={daysInMonth} color={theme.gold} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
              {milestones.map((m) => {
                const id = m.day === daysInMonth ? 'full' : `d${m.day}`;
                const status = month.claimed.includes(id)
                  ? 'claimed'
                  : checkedCount >= m.day
                    ? 'ready'
                    : 'locked';
                const chest = (
                  <View key={id} style={{ alignItems: 'center', flex: 1 }}>
                    <Pressable
                      onPress={() => void claimChest(m)}
                      disabled={status !== 'ready'}
                      style={{ alignItems: 'center', opacity: status === 'locked' ? 0.75 : 1 }}
                    >
                      <PixelChest tier={m.tier} status={status} size={m.tier === 'grand' ? 34 : 22 + milestones.indexOf(m) * 4} />
                      <Text style={[hudLabelText, { color: theme.goldText, marginTop: 2 }]}>+{m.coins}</Text>
                      <Text style={[hudLabelText, { color: theme.textMuted }]}>{m.day}d</Text>
                    </Pressable>
                  </View>
                );
                return chest;
              })}
            </View>

            {/* Calendar grid */}
            <View style={{ flexDirection: 'row', marginTop: theme.spacing.md }}>
              {WEEKDAY_LABELS.map((label, i) => (
                <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={[hudLabelText, { color: theme.textSecondary }]}>{label}</Text>
                </View>
              ))}
            </View>
            {Array.from({ length: cells.length / 7 }, (_, week) => (
              <View key={week} style={{ flexDirection: 'row' }}>
                {cells.slice(week * 7, week * 7 + 7).map((day, i) => {
                  if (day === null) {
                    // Invisible spacer cell — reserves the column width.
                    return <View key={i} style={{ flex: 1, height: 36 }} />;
                  }
                  const iso = `${key}-${String(day).padStart(2, '0')}`;
                  const isChecked = month.days.includes(iso);
                  const isToday = iso === today;
                  return (
                    <View key={i} style={{ flex: 1, height: 36, padding: 1 }}>
                      <View
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          paddingVertical: 4,
                          // Checked days: solid gold with contrast-picked ink
                          // (goldDeep equals goldText, which hid the number).
                          backgroundColor: isChecked ? theme.gold : theme.slotSurface,
                          // Today gets a bright ring whether or not it's checked.
                          borderWidth: isToday ? 2 : 1,
                          borderColor: isToday ? theme.textPrimary : isChecked ? theme.gold : theme.outline,
                        }}
                        accessibilityLabel={`${day}${isToday ? ', today' : ''}${isChecked ? ', checked in' : ''}`}
                      >
                        <Text
                          style={[
                            hudLabelText,
                            {
                              color: isChecked ? readableInk(theme.gold) : isToday ? theme.textPrimary : theme.textSecondary,
                            },
                          ]}
                        >
                          {day}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ))}

            {/* Check-in button */}
            <View style={{ marginTop: theme.spacing.sm }}>
              <PixelButton
                icon="check"
                label={checkedToday ? 'Checked in today' : 'Check in today'}
                onPress={() => void checkInToday()}
                color={checkedToday ? theme.slotSurface : theme.gold}
                // The 'gold' variant is a tinted panel with its own gold label colour;
                // forcing onAccent here made the label vanish (dark-on-dark / white-on-white).
                textStyle={checkedToday ? { color: theme.textMuted } : undefined}
                disabled={checkedToday || busy}
              />
            </View>
          </ScrollView>

          <PixelButton
            icon="cross"
            label="Close"
            onPress={onClose}
            color={theme.slotSurface}
            textStyle={{ color: theme.textPrimary }}
            style={{ marginTop: theme.spacing.sm, marginBottom: 0 }}
          />
        </PixelCard>
      </View>
    </Modal>
  );
}
