import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import {
  PixelButton,
  PixelCard,
  PixelProgressBar,
  PixelSlot,
  usePixelStyles,
} from './PixelCard';
import { PixelCoin } from './PixelCoin';
import { PixelHourglassTimer } from './PixelHourglassTimer';
import { useAppTheme } from '../theme/ThemeContext';
import { useNotice } from './PixelNoticeModal';
import { Quest } from '../types/database';
import {
  MockGameUsage,
  getTodayGameLogs,
  getTodayGameMinutes,
  hasUsagePermission,
  isNativeMonitorAvailable,
  openUsageAccessSettings,
} from '../native/androidMonitor';
import { isDemoActive, profileScopedKey } from '../services/demoMode';
import { loadAppData, subscribeAppData } from '../services/storageService';
import { cleanQuestTitle, compareQuestPriority } from '../services/questRules';
import { formatGameAppName } from '../services/format';
import { normalizeSubject } from '../services/ilmuAi';
import {
  AMBIENT_SOUND_OPTIONS,
  AmbientSoundId,
  startAmbientSound,
  stopAmbientSound,
} from '../services/pomodoroAudio';
import {
  abandonPomodoroSession,
  clearCompletedPomodoro,
  clearGameTimeEndedNotice,
  hasActivePomodoroSession,
  initTimerManager,
  startGameTimeSession,
  startPomodoroSession,
  stopGameTimeSessionEarly,
  switchPomodoroSound,
  useTimerSnapshot,
} from '../services/timerManager';

type TimerScene = 'hub' | 'setup' | 'active' | 'complete' | 'gametime';
type PresetMode = '30m' | '60m' | 'custom';
const TIMER_SETUP_KEY = 'mainquest_timer_setup_v1';

interface PomodoroShieldViewProps {
  /** Seconds the child can play today (earned time capped by today's limit). */
  unlockedSeconds: number;
  /** All earned game minutes, including those over today's limit. */
  bankMins?: number;
  /** Parent's daily game limit in minutes. */
  dailyLimitMins?: number;
  activeQuests: Quest[];
  onRefreshParent: () => Promise<void>;
  onFinishGameSession?: (minutesSpent: number) => Promise<void>;
}

const KEEP_AWAKE_TAG = 'mainquest-pomodoro-shield';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60).toString().padStart(2, '0');
  const s = (safe % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function PomodoroShieldView({
  unlockedSeconds,
  bankMins,
  dailyLimitMins,
  activeQuests,
  onRefreshParent,
  onFinishGameSession: _onFinishGameSession,
}: PomodoroShieldViewProps) {
  const theme = useAppTheme();
  const { width: winWidth } = useWindowDimensions();
  const glassSize = Math.min(Math.max(Math.round(winWidth * 0.62), 168), 260);
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();

  // Persistent app-wide countdown snapshot (survives tab switches, app close, and lock screen).
  const timer = useTimerSnapshot();

  // Local setup navigation (only used when no active/completed timer overrides the view).
  const [inSetup, setInSetup] = useState(false);

  const scene: TimerScene = timer.pomodoro
    ? 'active'
    : timer.gameTime
      ? 'gametime'
      : timer.completedPomodoro
        ? 'complete'
        : inSetup
          ? 'setup'
          : 'hub';

  // Setup state
  const [preset, setPreset] = useState<PresetMode>('30m');
  const [customFocusMins, setCustomFocusMins] = useState(25);
  const [customBreakMins, setCustomBreakMins] = useState(5);
  const [customRounds, setCustomRounds] = useState(1);

  // Remember the chosen cycle (30m / 60m / custom and its numbers) across tab switches and restarts.
  const [setupLoaded, setSetupLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(profileScopedKey(TIMER_SETUP_KEY))
      .then((raw) => {
        if (cancelled || !raw) return;
        const saved = JSON.parse(raw) as {
          preset?: PresetMode;
          focus?: number;
          brk?: number;
          rounds?: number;
        };
        if (saved.preset === '30m' || saved.preset === '60m' || saved.preset === 'custom') setPreset(saved.preset);
        if (Number.isFinite(saved.focus)) setCustomFocusMins(Math.max(1, Math.round(saved.focus as number)));
        if (Number.isFinite(saved.brk)) setCustomBreakMins(Math.max(0, Math.round(saved.brk as number)));
        if (Number.isFinite(saved.rounds)) setCustomRounds(Math.max(1, Math.round(saved.rounds as number)));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSetupLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!setupLoaded) return;
    void AsyncStorage.setItem(
      profileScopedKey(TIMER_SETUP_KEY),
      JSON.stringify({ preset, focus: customFocusMins, brk: customBreakMins, rounds: customRounds }),
    ).catch(() => {});
  }, [setupLoaded, preset, customFocusMins, customBreakMins, customRounds]);
  /** Live unfinished quests loaded from storage + parent prop (always excludes verified quests). */
  const [liveQuests, setLiveQuests] = useState<Quest[] | null>(null);
  const [selectedQuestId, setSelectedQuestId] = useState<string | null>(null);
  const [soundId, setSoundId] = useState<AmbientSoundId>('rain');
  const [previewingSound, setPreviewingSound] = useState(false);
  const previewingSoundRef = useRef(false);
  const [keepScreenOn, setKeepScreenOn] = useState(false);
  /** Quest dropdown: collapsed shows the selected quest, expanded lists all. */
  const [questDropdownOpen, setQuestDropdownOpen] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  // Today's Android phone-game usage (mock on web / Expo Go).
  const [todayGameMinutes, setTodayGameMinutes] = useState<number | null>(null);
  const [todayGameLogs, setTodayGameLogs] = useState<MockGameUsage[]>([]);
  const [usagePermissionGranted, setUsagePermissionGranted] = useState(true);

  useEffect(() => {
    previewingSoundRef.current = previewingSound;
  }, [previewingSound]);

  // Ensure global timer engine is hydrated; on tab unmount ONLY stop setup preview audio
  // (never stop an active Focus Shield session when switching to Story or other tabs).
  useEffect(() => {
    void initTimerManager();
    return () => {
      if (previewingSoundRef.current && !hasActivePomodoroSession()) {
        void stopAmbientSound();
      }
    };
  }, []);

  // Refresh parent coin/playtime balance whenever a background session finishes.
  useEffect(() => {
    if (timer.completedPomodoro) {
      void onRefreshParent();
    }
  }, [timer.completedPomodoro, onRefreshParent]);

  useEffect(() => {
    if (timer.gameTimeEndedNotice) {
      clearGameTimeEndedNotice();
      void onRefreshParent();
      notice(
        "TIME'S UP",
        "You've used your game time. Finish more quests to earn more — your parent can see today's usage.",
        'info',
      );
    }
  }, [timer.gameTimeEndedNotice, onRefreshParent, notice]);

  const refreshPhoneGameUsage = useCallback(async () => {
    try {
      const [mins, logs, granted] = await Promise.all([
        getTodayGameMinutes(),
        getTodayGameLogs(),
        hasUsagePermission(),
      ]);
      setTodayGameMinutes(mins);
      setTodayGameLogs(logs);
      setUsagePermissionGranted(granted);
      return { mins, granted };
    } catch {
      return null;
    }
  }, []);

  // Keep Bind Quest synced with Dashboard's unfinished quests (pending/rejected only).
  const refreshUnfinishedQuests = useCallback(async () => {
    try {
      const data = await loadAppData();
      setLiveQuests(data.quests.filter((q) => q.status !== 'verified'));
    } catch {
      // Fall back to activeQuests prop
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshUnfinishedQuests);
    const unsub = subscribeAppData(() => {
      void refreshUnfinishedQuests();
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void refreshUnfinishedQuests();
    });
    return () => {
      unsub();
      appSub.remove();
    };
  }, [refreshUnfinishedQuests]);

  useEffect(() => {
    if (scene === 'setup') {
      void Promise.resolve().then(refreshUnfinishedQuests);
    }
  }, [scene, refreshUnfinishedQuests]);

  const unfinishedQuests = (liveQuests ?? activeQuests)
    .filter((q) => q.status !== 'verified')
    .slice()
    .sort(compareQuestPriority);
  const selectedQuest = selectedQuestId
    ? unfinishedQuests.find((q) => q.id === selectedQuestId) ?? null
    : null;
  const selectedQuestTitle = selectedQuest ? cleanQuestTitle(selectedQuest.title) : null;
  const activePomodoro = timer.pomodoro;
  const completedSummary = timer.completedPomodoro;
  const activeGame = timer.gameTime;
  const sessionBoundTitle =
    scene === 'active'
      ? activePomodoro?.boundQuestTitle ?? null
      : scene === 'complete'
        ? completedSummary?.boundQuestTitle ?? null
        : selectedQuestTitle;

  // Today's phone game time from the Android usage monitor (mock fallback
  // on web / Expo Go). Refreshed on hub/gametime entry, balance changes,
  // and when returning from Android Usage Access Settings.
  useEffect(() => {
    if (scene !== 'hub' && scene !== 'gametime') return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (!cancelled) await refreshPhoneGameUsage();
    });
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshPhoneGameUsage();
      }
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [scene, unlockedSeconds, refreshPhoneGameUsage]);

  /** Real tracking on Android; sample numbers only inside the demo. Elsewhere there is nothing to show. */
  const showPhoneUsage = isNativeMonitorAvailable() || isDemoActive();

  const handlePhoneGamesPress = async () => {
    if (isNativeMonitorAvailable()) {
      const granted = await hasUsagePermission();
      if (!granted) {
        await openUsageAccessSettings();
        return;
      }
      const res = await refreshPhoneGameUsage();
      if (res) {
        notice('SYNCED GAME TIME', `Today's tracked phone game time: ${res.mins} min.`, 'success');
      }
      return;
    }
    await refreshPhoneGameUsage();
    notice(
      'ANDROID APK TRACKING',
      'In an exported Android APK, tapping here grants Usage Access & syncs real phone game time. Expo Go / Web shows preview data.',
      'info',
    );
  };

  const effectiveConfig = (() => {
    if (preset === '30m') return { focusMins: 25, breakMins: 5, rounds: 1 };
    if (preset === '60m') return { focusMins: 25, breakMins: 5, rounds: 2 };
    return { focusMins: customFocusMins, breakMins: customBreakMins, rounds: customRounds };
  })();

  const totalConfiguredMins = effectiveConfig.rounds * (effectiveConfig.focusMins + effectiveConfig.breakMins);
  const potentialCoins = Math.floor(totalConfiguredMins / 30) * 5;

  // Keep screen awake only while in `active` scene and toggle is enabled
  useEffect(() => {
    if (scene === 'active' && keepScreenOn) {
      void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => { });
      return () => {
        void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => { });
      };
    }
    void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => { });
  }, [scene, keepScreenOn]);

  const toggleSoundPreview = async (id: AmbientSoundId) => {
    setSoundId(id);
    if (id === 'none') {
      setPreviewingSound(false);
      await stopAmbientSound();
      return;
    }
    if (previewingSound && soundId === id) {
      setPreviewingSound(false);
      await stopAmbientSound();
    } else {
      setPreviewingSound(true);
      await startAmbientSound(id);
    }
  };

  const switchLiveSound = async (id: AmbientSoundId) => {
    setSoundId(id);
    await switchPomodoroSound(id);
  };

  const startPomodoro = async () => {
    setPreviewingSound(false);
    setConfirmAbandon(false);
    setInSetup(false);
    const { focusMins, breakMins, rounds } = effectiveConfig;
    await startPomodoroSession({
      focusMins,
      breakMins,
      rounds,
      soundId,
      boundQuestTitle: selectedQuestTitle,
    });
  };

  const abandonPomodoro = async () => {
    setConfirmAbandon(false);
    setInSetup(false);
    await abandonPomodoroSession();
  };

  // In-app abandon confirm on every platform (web Alert is a no-op).
  const promptAbandon = () => {
    setConfirmAbandon(true);
  };

  const enterGameTime = () => {
    if (unlockedSeconds <= 0) {
      if ((bankMins ?? 0) > 0) {
        notice(
          "TODAY'S LIMIT REACHED",
          `You've used today's ${dailyLimitMins ?? 0}m. Your ${bankMins}m saved game time is waiting for tomorrow.`,
          'error',
        );
      } else {
        notice('NO GAME TIME', 'Complete homework quests first to unlock game minutes!', 'error');
      }
      return;
    }
    setInSetup(false);
    void startGameTimeSession(unlockedSeconds);
  };

  const stopGameTimeEarly = () => {
    void (async () => {
      await stopGameTimeSessionEarly();
      await onRefreshParent();
    })();
  };

  // ==================== SCENE 1: SHIELD HUB ====================
  if (scene === 'hub') {
    return (
      <View>
        <PixelCard icon="shield" title="FOCUS SHIELD">
          <View style={{ paddingVertical: theme.spacing.md }}>
            <PixelHourglassTimer
              size={glassSize}
              progress={1}
              color={theme.primary}
              time={formatClock(totalConfiguredMins * 60)}
              label="READY"
              caption={`${effectiveConfig.rounds}x ${effectiveConfig.focusMins}m focus + ${effectiveConfig.breakMins}m break`}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <PixelCoin size={16} style={{ marginRight: theme.spacing.xs }} />
            <Text style={[bodyText, { color: theme.goldText, flex: 1 }]}>Earn +5 coins for every 30 min of focus</Text>
          </View>
          <Text style={[captionText, { color: theme.textSecondary, marginBottom: theme.spacing.sm }]}>
            Runs in the background with light music and a soft chime.
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <PixelButton
                icon="sword"
                label={`Start ${totalConfiguredMins}m`}
                onPress={() => void startPomodoro()}
                color={theme.success}
                style={{ marginBottom: 0, flex: 1, minHeight: 48 }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <PixelButton
                icon="timer"
                label="Configure"
                onPress={() => {
                  void onRefreshParent();
                  void refreshUnfinishedQuests();
                  setQuestDropdownOpen(false);
                  setInSetup(true);
                }}
                color={theme.primary}
                style={{ marginBottom: 0, flex: 1, minHeight: 48 }}
              />
            </View>
          </View>
        </PixelCard>

        <PixelCard icon="controller" title="GAME TIME">
          {/* Two side-by-side slots: earned allowance today vs tracked phone game time */}
          <View style={{ flexDirection: 'row', gap: theme.spacing.xs, marginBottom: theme.spacing.sm }}>
            <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
              <Text style={hudLabelText}>YOU CAN PLAY TODAY</Text>
              <Text style={[hudValueText, { color: theme.goldText, fontSize: 24, lineHeight: 30, marginTop: 4 }]}>
                {formatClock(unlockedSeconds)}
              </Text>
              <View style={{ marginTop: 6 }}>
                <PixelProgressBar
                  value={Math.min(Math.round(unlockedSeconds / 60), dailyLimitMins ?? Math.max(1, Math.round(unlockedSeconds / 60)))}
                  max={Math.max(1, dailyLimitMins ?? Math.max(1, Math.round(unlockedSeconds / 60)))}
                  color={theme.gold}
                />
              </View>
              {dailyLimitMins !== undefined ? (
                <Text style={[captionText, { color: theme.textSecondary, marginTop: 4 }]} numberOfLines={2}>
                  {bankMins !== undefined ? `${bankMins}m saved (carries over) · ` : ''}daily cap {dailyLimitMins}m
                </Text>
              ) : null}
            </PixelSlot>

            <Pressable
              onPress={() => void handlePhoneGamesPress()}
              accessibilityRole="button"
              accessibilityLabel={
                isNativeMonitorAvailable()
                  ? usagePermissionGranted
                    ? 'Sync phone game time'
                    : 'Allow usage access'
                  : 'Preview phone game time'
              }
              style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.85 : 1 })}
            >
              <PixelSlot style={{ flex: 1, marginBottom: 0 }}>
                <Text style={hudLabelText}>PHONE GAMES TODAY</Text>
                <Text style={[hudValueText, { color: theme.primary, fontSize: 24, lineHeight: 30, marginTop: 4 }]}>
                  {!showPhoneUsage ? '—' : todayGameMinutes != null ? `${todayGameMinutes}m` : '…'}
                </Text>
                <Text style={[captionText, { color: theme.primary, marginTop: 4 }]} numberOfLines={2}>
                  {isNativeMonitorAvailable()
                    ? usagePermissionGranted
                      ? 'Tap to sync'
                      : 'Allow usage access'
                    : isDemoActive()
                      ? 'Sample data'
                      : 'Android app only'}
                </Text>
              </PixelSlot>
            </Pressable>
          </View>

          {showPhoneUsage && todayGameLogs.length > 0 ? (
            <PixelSlot style={{ marginBottom: theme.spacing.sm }}>
              <Text style={[hudLabelText, { marginBottom: 2 }]}>
                {isNativeMonitorAvailable() ? 'RECENT GAME APPS' : 'SAMPLE GAME APPS'}
              </Text>
              {todayGameLogs.map((log) => (
                <Text key={log.app_package} style={[captionText, { color: theme.textSecondary, marginTop: 2 }]} numberOfLines={1}>
                  {formatGameAppName(log.app_name, log.app_package)}: {log.minutes_used} min
                </Text>
              ))}
            </PixelSlot>
          ) : null}

          <PixelButton
            icon="controller"
            label={`Use game time (${formatClock(unlockedSeconds)})`}
            onPress={enterGameTime}
            color={theme.gold}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>
        {noticeElement}
      </View>
    );
  }

  // ==================== SCENE 2: QUEST & SOUND SETUP ====================
  if (scene === 'setup') {
    return (
      <View>
        <PixelCard icon="timer" title="FOCUS SETUP" badge={`${totalConfiguredMins}M TOTAL`} badgeColor={theme.primary}>
          <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>PICK A FOCUS CYCLE</Text>
          <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
            {(
              [
                { key: '30m', label: '30M\n25+5' },
                { key: '60m', label: '60M\n2×25+5' },
                { key: 'custom', label: 'CUSTOM' },
              ] as { key: PresetMode; label: string }[]
            ).map((opt, idx) => {
              const selected = preset === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setPreset(opt.key)}
                  style={{
                    flex: 1,
                    marginRight: idx < 2 ? theme.spacing.xs : 0,
                    backgroundColor: selected ? theme.primary : theme.slotSurface,
                    borderWidth: 2,
                    borderColor: selected ? theme.gold : theme.outline,
                    paddingVertical: theme.spacing.sm,
                    alignItems: 'center',
                    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                  }}
                >
                  <Text
                    style={[
                      hudLabelText,
                      {
                        textAlign: 'center',
                        color: selected ? theme.onAccent : theme.textPrimary,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {preset === 'custom' ? (
            <PixelSlot>
              <Text style={[hudLabelText, { color: theme.primary, marginBottom: theme.spacing.xs }]}>
                CUSTOM CYCLE SETTINGS
              </Text>
              {[
                {
                  label: 'FOCUS MINS',
                  value: customFocusMins,
                  onMinus: () => setCustomFocusMins((v) => clamp(v - 1, 1, 120)),
                  onPlus: () => setCustomFocusMins((v) => clamp(v + 1, 1, 120)),
                },
                {
                  label: 'BREAK MINS',
                  value: customBreakMins,
                  onMinus: () => setCustomBreakMins((v) => clamp(v - 1, 0, 30)),
                  onPlus: () => setCustomBreakMins((v) => clamp(v + 1, 0, 30)),
                },
                {
                  label: 'ROUNDS',
                  value: customRounds,
                  onMinus: () => setCustomRounds((v) => clamp(v - 1, 1, 4)),
                  onPlus: () => setCustomRounds((v) => clamp(v + 1, 1, 4)),
                },
              ].map((row) => (
                <View
                  key={row.label}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: theme.spacing.xs,
                  }}
                >
                  <Text style={captionText}>{row.label}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Pressable
                      onPress={row.onMinus}
                      style={{
                        backgroundColor: theme.cardSurface,
                        borderWidth: 2,
                        borderColor: theme.outline,
                        paddingHorizontal: theme.spacing.sm,
                        paddingVertical: 2,
                      }}
                    >
                      <Text style={hudTitleText}>-</Text>
                    </Pressable>
                    <Text style={[hudTitleText, { width: 42, textAlign: 'center', color: theme.goldText }]}>
                      {row.value}
                    </Text>
                    <Pressable
                      onPress={row.onPlus}
                      style={{
                        backgroundColor: theme.cardSurface,
                        borderWidth: 2,
                        borderColor: theme.outline,
                        paddingHorizontal: theme.spacing.sm,
                        paddingVertical: 2,
                      }}
                    >
                      <Text style={hudTitleText}>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
              <Text style={[captionText, { color: theme.textMuted }]}>
                Total: {totalConfiguredMins} min ({effectiveConfig.rounds}x {effectiveConfig.focusMins}m focus + {effectiveConfig.breakMins}m break)
              </Text>
            </PixelSlot>
          ) : null}

          <PixelSlot>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <PixelCoin size={14} style={{ marginRight: 5 }} />
              <Text style={[captionText, { color: potentialCoins > 0 ? theme.goldText : theme.textMuted }]}>
                {potentialCoins > 0
                  ? `Completion reward: +${potentialCoins} gold coins`
                  : 'Reach at least 30 min total to earn +5 coins'}
              </Text>
            </View>
          </PixelSlot>

          <View style={{ marginBottom: theme.spacing.sm }}>
            <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>
              {unfinishedQuests.length > 0
                ? `BIND QUEST (OPTIONAL) · ${unfinishedQuests.length}`
                : 'BIND QUEST (OPTIONAL)'}
            </Text>
            {unfinishedQuests.length === 0 ? (
              <PixelSlot style={{ marginBottom: 0 }}>
                <Text style={[captionText, { color: theme.textMuted }]}>
                  No unfinished quests in Dashboard yet. Create a quest in Dashboard to bind it here.
                </Text>
              </PixelSlot>
            ) : (
              <>
                <Pressable
                  onPress={() => {
                    void refreshUnfinishedQuests();
                    setQuestDropdownOpen((v) => !v);
                  }}
                  accessibilityRole="combobox"
                  accessibilityLabel="Bind homework quest"
                  accessibilityState={{ expanded: questDropdownOpen }}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: theme.slotSurface,
                    borderWidth: 2,
                    borderColor: questDropdownOpen ? theme.gold : theme.outline,
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: 8,
                    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                  }}
                >
                  <Text
                    style={[hudLabelText, { flex: 1, color: selectedQuestTitle ? theme.textPrimary : theme.textMuted }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {selectedQuestTitle ?? 'NONE'}
                  </Text>
                  <Text style={[hudLabelText, { color: theme.primary, marginLeft: theme.spacing.xs }]}>
                    {questDropdownOpen ? '▲' : '▼'}
                  </Text>
                </Pressable>
                {questDropdownOpen ? (
                  <View style={{ borderWidth: 2, borderColor: theme.outline, backgroundColor: theme.slotSurface, marginTop: -2 }}>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 180 }}>
                      <Pressable
                        onPress={() => {
                          setSelectedQuestId(null);
                          setQuestDropdownOpen(false);
                        }}
                        accessibilityRole="radio"
                        accessibilityLabel="None"
                        accessibilityState={{ selected: selectedQuest === null }}
                        style={{
                          paddingHorizontal: theme.spacing.sm,
                          paddingVertical: 8,
                          backgroundColor: selectedQuest === null ? theme.enchanted : 'transparent',
                        }}
                      >
                        <Text style={[hudLabelText, { color: selectedQuest === null ? theme.onAccent : theme.textSecondary }]}>
                          NONE
                        </Text>
                      </Pressable>
                      {unfinishedQuests.map((q) => {
                        const chosen = selectedQuest?.id === q.id;
                        const title = cleanQuestTitle(q.title);
                        const subject = normalizeSubject(q.subject, q.title);
                        return (
                          <Pressable
                            key={q.id}
                            onPress={() => {
                              setSelectedQuestId(q.id);
                              setQuestDropdownOpen(false);
                            }}
                            accessibilityRole="radio"
                            accessibilityLabel={`${title} (${subject})`}
                            accessibilityState={{ selected: chosen }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: theme.spacing.xs,
                              paddingHorizontal: theme.spacing.sm,
                              paddingVertical: 8,
                              backgroundColor: chosen ? theme.enchanted : 'transparent',
                            }}
                          >
                            <Text
                              style={[hudLabelText, { flex: 1, color: chosen ? theme.onAccent : theme.textPrimary }]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {title}
                            </Text>
                            <Text style={[captionText, { color: chosen ? theme.onAccent : theme.textMuted }]}>
                              {subject}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}
              </>
            )}
          </View>

          <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>
            LIGHT MUSIC (TAP TO PREVIEW)
          </Text>
          <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
            {AMBIENT_SOUND_OPTIONS.map((opt, idx) => {
              const active = soundId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => void toggleSoundPreview(opt.id)}
                  style={{
                    flex: 1,
                    marginRight: idx < AMBIENT_SOUND_OPTIONS.length - 1 ? theme.spacing.xs : 0,
                    backgroundColor: active ? theme.success : theme.slotSurface,
                    borderWidth: 2,
                    borderColor: active && previewingSound ? theme.gold : theme.outline,
                    paddingVertical: theme.spacing.sm,
                    alignItems: 'center',
                    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                  }}
                >
                  <Text
                    style={[
                      hudLabelText,
                      { color: active ? theme.onAccent : theme.textPrimary },
                    ]}
                  >
                    {opt.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => setKeepScreenOn((v) => !v)}
            accessibilityRole="switch"
            accessibilityLabel="Keep screen on"
            accessibilityState={{ checked: keepScreenOn }}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: theme.slotSurface,
              borderWidth: 2,
              borderColor: keepScreenOn ? theme.gold : theme.outline,
              padding: theme.spacing.sm,
              marginBottom: theme.spacing.md,
              ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
            }}
          >
            <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
              <Text style={[hudLabelText, { color: theme.textPrimary }]}>KEEP SCREEN ON</Text>
              <Text style={[captionText, { color: theme.textMuted, marginTop: 2 }]}>
                {keepScreenOn ? 'Screen stays on like a desk clock' : 'Phone can lock, timer keeps running'}
              </Text>
            </View>
            {/* Pixel toggle: 36x20 track, square knob slides right when on */}
            <View
              style={{
                width: 36,
                height: 20,
                backgroundColor: keepScreenOn ? theme.success : theme.slotSurface,
                borderWidth: 2,
                borderColor: keepScreenOn ? theme.success : theme.outline,
                justifyContent: 'center',
                paddingHorizontal: 2,
                alignItems: keepScreenOn ? 'flex-end' : 'flex-start',
              }}
            >
              <View
                style={{
                  width: 12,
                  height: 12,
                  backgroundColor: keepScreenOn ? theme.onAccent : theme.textMuted,
                }}
              />
            </View>
          </Pressable>

          <PixelButton
            icon="shield"
            label="Start focus shield"
            onPress={() => void startPomodoro()}
            color={theme.primary}
          />
          <PixelButton
            label="Back"
            onPress={() => {
              setPreviewingSound(false);
              void stopAmbientSound();
              setInSetup(false);
            }}
            color={theme.slotSurface}
            textStyle={{ color: theme.textSecondary }}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>
      </View>
    );
  }

  // ==================== SCENE 3: ACTIVE FOCUS / BREAK STAGE ====================
  if (scene === 'active' && activePomodoro) {
    const isFocus = activePomodoro.phase === 'focus';
    const round = activePomodoro.round;
    const totalRounds = activePomodoro.totalRounds;
    const phaseTotalSeconds = activePomodoro.phaseTotalSeconds;
    const remainingSeconds = timer.pomodoroRemainingSeconds;
    const activeSoundId = activePomodoro.soundId;
    const accent = isFocus ? theme.primary : theme.success;

    return (
      <View>
        <PixelCard
          icon={isFocus ? 'shield' : 'hourglass'}
          title={isFocus ? `FOCUS ROUND ${round}/${totalRounds}` : `BREAK TIME (${round}/${totalRounds})`}
          badge={isFocus ? 'DND ON' : 'REST EYES'}
          badgeColor={accent}
        >
          {sessionBoundTitle ? (
            <PixelSlot>
              <Text style={[hudLabelText, { color: theme.enchanted }]}>NOW QUESTING</Text>
              <Text style={[bodyText, { color: theme.textPrimary }]} numberOfLines={2}>
                {sessionBoundTitle}
              </Text>
            </PixelSlot>
          ) : null}

          <View style={{ alignItems: 'center', paddingVertical: theme.spacing.lg }}>
            <PixelHourglassTimer
              size={glassSize}
              progress={remainingSeconds / Math.max(1, phaseTotalSeconds)}
              color={accent}
              time={formatClock(remainingSeconds)}
              label={isFocus ? 'FOCUS' : 'BREAK'}
              caption={`ROUND ${round}/${totalRounds}`}
            />
            <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
              {isFocus
                ? 'Stay focused, hero. Timer & soft chime keep running across tabs, app close, or lock screen.'
                : 'Stretch, drink water, and rest your eyes before the next round.'}
            </Text>
          </View>

          {/* Round progress indicators */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: theme.spacing.sm, marginBottom: theme.spacing.md }}>
            {Array.from({ length: totalRounds }, (_, i) => {
              const rNum = i + 1;
              const done = rNum < round || (rNum === round && !isFocus);
              const current = rNum === round && isFocus;
              return (
                <View
                  key={rNum}
                  style={{
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: 2,
                    marginHorizontal: 3,
                    borderWidth: 2,
                    borderColor: current ? theme.gold : done ? theme.success : theme.outline,
                    backgroundColor: done ? theme.successEdge : theme.slotSurface,
                  }}
                >
                  <Text style={[hudLabelText, { color: done ? theme.successText : current ? theme.goldText : theme.textMuted }]}>
                    R{rNum}
                  </Text>
                </View>
              );
            })}
          </View>

          {/* Live ambient music switcher */}
          <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>AMBIENT SOUND</Text>
          <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
            {AMBIENT_SOUND_OPTIONS.map((opt, idx) => {
              const active = activeSoundId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => void switchLiveSound(opt.id)}
                  style={{
                    flex: 1,
                    marginRight: idx < AMBIENT_SOUND_OPTIONS.length - 1 ? theme.spacing.xs : 0,
                    backgroundColor: active ? theme.enchanted : theme.slotSurface,
                    borderWidth: 2,
                    borderColor: theme.outline,
                    paddingVertical: theme.spacing.xs,
                    alignItems: 'center',
                    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                  }}
                >
                  <Text style={[hudLabelText, { color: active ? theme.onAccent : theme.textPrimary }]}>
                    {opt.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => setKeepScreenOn((v) => !v)}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: theme.slotSurface,
              borderWidth: 2,
              borderColor: theme.outline,
              padding: theme.spacing.xs,
              marginBottom: theme.spacing.md,
              ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
            }}
          >
            <Text style={captionText}>SCREEN AWAKE</Text>
            <Text style={[hudLabelText, { color: keepScreenOn ? theme.goldText : theme.textMuted }]}>
              {keepScreenOn ? 'ON' : 'OFF (SAFE TO LOCK)'}
            </Text>
          </Pressable>

          {confirmAbandon ? (
            <PixelSlot>
              <Text style={[captionText, { color: theme.danger, marginBottom: theme.spacing.xs }]}>
                Abandoning now forfeits your +5 coin reward. Confirm?
              </Text>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                  <PixelButton label="Keep going" onPress={() => setConfirmAbandon(false)} color={theme.success} style={{ marginBottom: 0 }} />
                </View>
                <View style={{ flex: 1 }}>
                  <PixelButton label="Yes, quit" onPress={() => void abandonPomodoro()} color={theme.danger} style={{ marginBottom: 0 }} />
                </View>
              </View>
            </PixelSlot>
          ) : (
            <PixelButton label="Abandon shield" onPress={promptAbandon} color={theme.danger} style={{ marginBottom: 0 }} />
          )}
        </PixelCard>
        {noticeElement}
      </View>
    );
  }

  // ==================== SCENE 4: VICTORY CELEBRATION ====================
  if (scene === 'complete' && completedSummary) {
    return (
      <View>
        <PixelCard icon="check" title="SHIELD COMPLETE!" badge="VICTORY" badgeColor={theme.success}>
          <PixelSlot>
            <View style={{ alignItems: 'center', paddingVertical: theme.spacing.md }}>
              <PixelCoin size={36} style={{ marginBottom: theme.spacing.sm }} />
              <Text style={[hudValueText, { color: theme.goldText, textAlign: 'center' }]}>
                {completedSummary.coins > 0 ? `+${completedSummary.coins} GOLD COINS EARNED!` : 'SESSION COMPLETE!'}
              </Text>
              <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
                {completedSummary.rounds} Pomodoro {completedSummary.rounds === 1 ? 'round' : 'rounds'} · {completedSummary.totalMins} total minutes completed.
              </Text>
              {sessionBoundTitle ? (
                <Text style={[captionText, { color: theme.primary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
                  Focused on: {sessionBoundTitle}
                </Text>
              ) : null}
            </View>
          </PixelSlot>
          <PixelButton
            icon="timer"
            label="Start another session"
            onPress={() => {
              clearCompletedPomodoro();
              void onRefreshParent();
              void refreshUnfinishedQuests();
              setQuestDropdownOpen(false);
              setInSetup(true);
            }}
            color={theme.primary}
          />
          <PixelButton
            label="Back to Focus Shield"
            onPress={() => {
              clearCompletedPomodoro();
              setInSetup(false);
            }}
            color={theme.slotSurface}
            textStyle={{ color: theme.textPrimary }}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>
        {noticeElement}
      </View>
    );
  }

  // ==================== SCENE 5: GAME TIME SPENDING ====================
  const gameTotalSeconds = activeGame?.startSeconds ?? unlockedSeconds;
  const gameRemainingSeconds = timer.gameRemainingSeconds;
  return (
    <View>
      <PixelCard icon="controller" title="GAME TIME ACTIVE" badge="PLAYING" badgeColor={theme.gold}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[hudLabelText, { color: theme.textMuted }]}>TODAY&apos;S PHONE GAME TIME</Text>
            <Text style={[hudLabelText, { color: theme.primary }]}>
              {!showPhoneUsage ? '—' : todayGameMinutes != null ? `${todayGameMinutes} MIN` : '…'}
            </Text>
          </View>
        </PixelSlot>
        <View style={{ alignItems: 'center', paddingVertical: theme.spacing.lg }}>
          <PixelHourglassTimer
            size={glassSize}
            progress={gameRemainingSeconds / Math.max(1, gameTotalSeconds)}
            color={theme.gold}
            time={formatClock(gameRemainingSeconds)}
            label="GAME TIME"
            caption="LEFT TO PLAY"
          />
          <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
            Earned minutes drain in real time — even across tabs, app close, or lock screen.
          </Text>
        </View>
        <PixelButton
          label="Stop playing"
          onPress={stopGameTimeEarly}
          color={theme.success}
          style={{ marginTop: theme.spacing.md, marginBottom: 0 }}
        />
      </PixelCard>
      {noticeElement}
    </View>
  );
}
