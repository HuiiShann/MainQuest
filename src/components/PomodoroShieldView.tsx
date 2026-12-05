import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scopedKey } from '../config/appVariant';
import {
  PixelButton,
  PixelCard,
  PixelProgressBar,
  PixelSlot,
  usePixelStyles,
} from './PixelCard';
import { PixelCoin } from './PixelCoin';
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
  setFocusDoNotDisturb,
  startLiveCountdownNotification,
  stopLiveCountdownNotification,
} from '../native/androidMonitor';
import { isDemoActive } from '../services/demoMode';
import { awardCoinsAndMinutes } from '../services/storageService';
import { cleanQuestTitle } from '../services/questRules';
import {
  AMBIENT_SOUND_OPTIONS,
  AmbientSoundId,
  PersistedPomodoroState,
  cancelPhaseAlarmNotification,
  initPomodoroNotifications,
  loadActivePomodoro,
  playSoftAlarmChime,
  saveActivePomodoro,
  schedulePhaseAlarmNotification,
  startAmbientSound,
  stopAmbientSound,
} from '../services/pomodoroAudio';

type TimerScene = 'hub' | 'setup' | 'active' | 'complete' | 'gametime';
type PresetMode = '30m' | '60m' | 'custom';

interface PomodoroShieldViewProps {
  /** Seconds the child can play today (earned time capped by today's limit). */
  unlockedSeconds: number;
  /** All earned game minutes, including those over today's limit. */
  bankMins?: number;
  /** Parent's daily game limit in minutes. */
  dailyLimitMins?: number;
  activeQuests: Quest[];
  onRefreshParent: () => Promise<void>;
  onFinishGameSession: (minutesSpent: number) => Promise<void>;
}

const KEEP_AWAKE_TAG = 'mainquest-pomodoro-shield';
const ACTIVE_GAME_TIME_KEY = scopedKey('mainquest_active_gametime_v1');

interface PersistedGameTimeState {
  startSeconds: number;
  endTimeMs: number;
}

async function saveActiveGameTime(state: PersistedGameTimeState | null): Promise<void> {
  try {
    if (!state) {
      await AsyncStorage.removeItem(ACTIVE_GAME_TIME_KEY);
    } else {
      await AsyncStorage.setItem(ACTIVE_GAME_TIME_KEY, JSON.stringify(state));
    }
  } catch {
    // storage unavailable — non-fatal
  }
}

async function loadActiveGameTime(): Promise<PersistedGameTimeState | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_GAME_TIME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedGameTimeState>;
    if (typeof parsed.startSeconds === 'number' && typeof parsed.endTimeMs === 'number') {
      return { startSeconds: parsed.startSeconds, endTimeMs: parsed.endTimeMs };
    }
  } catch {
    // ignore corrupted data
  }
  return null;
}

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
  onFinishGameSession,
}: PomodoroShieldViewProps) {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();

  // Multi-scene navigation
  const [scene, setScene] = useState<TimerScene>('hub');

  // Setup state
  const [preset, setPreset] = useState<PresetMode>('30m');
  const [customFocusMins, setCustomFocusMins] = useState(25);
  const [customBreakMins, setCustomBreakMins] = useState(5);
  const [customRounds, setCustomRounds] = useState(1);
  const [selectedQuestTitle, setSelectedQuestTitle] = useState<string | null>(null);
  const [soundId, setSoundId] = useState<AmbientSoundId>('rain');
  const [previewingSound, setPreviewingSound] = useState(false);
  const [keepScreenOn, setKeepScreenOn] = useState(false);
  /** Quest dropdown: collapsed shows the selected quest, expanded lists all. */
  const [questDropdownOpen, setQuestDropdownOpen] = useState(false);

  // Today's Android phone-game usage (mock on web / Expo Go).
  const [todayGameMinutes, setTodayGameMinutes] = useState<number | null>(null);
  const [todayGameLogs, setTodayGameLogs] = useState<MockGameUsage[]>([]);
  const [usagePermissionGranted, setUsagePermissionGranted] = useState(true);

  // Active Pomodoro state (timestamp-driven so lock screen never breaks timer)
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [round, setRound] = useState(1);
  const [totalRounds, setTotalRounds] = useState(1);
  const [activeFocusMins, setActiveFocusMins] = useState(25);
  const [activeBreakMins, setActiveBreakMins] = useState(5);
  const [phaseTotalSeconds, setPhaseTotalSeconds] = useState(25 * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  // Completion reward summary
  const [completedCoins, setCompletedCoins] = useState(0);
  const [completedTotalMins, setCompletedTotalMins] = useState(0);
  const [completedRounds, setCompletedRounds] = useState(0);

  // Game-time spending state (timestamp-driven)
  const [gameTotalSeconds, setGameTotalSeconds] = useState(unlockedSeconds);
  const [gameRemainingSeconds, setGameRemainingSeconds] = useState(unlockedSeconds);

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

  const phaseEndTimeRef = useRef<number>(0);
  const notificationIdRef = useRef<string | null>(null);
  const gameEndTimeRef = useRef<number>(0);
  const gameStartSecondsRef = useRef<number>(0);
  const transitioningRef = useRef(false);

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

  // Restore any in-progress Pomodoro or Game Time session if the app/tab remounts
  useEffect(() => {
    initPomodoroNotifications();
    let cancelled = false;
    (async () => {
      const saved = await loadActivePomodoro();
      if (cancelled) return;
      if (saved) {
        const secsLeft = Math.max(0, Math.ceil((saved.phaseEndTimeMs - Date.now()) / 1000));
        phaseEndTimeRef.current = saved.phaseEndTimeMs;
        notificationIdRef.current = saved.notificationId;
        setPhase(saved.phase);
        setRound(saved.round);
        setTotalRounds(saved.totalRounds);
        setActiveFocusMins(saved.focusMins);
        setActiveBreakMins(saved.breakMins);
        setPhaseTotalSeconds(saved.phaseTotalSeconds);
        setRemainingSeconds(secsLeft);
        setSoundId(saved.soundId);
        setSelectedQuestTitle(saved.boundQuestTitle);
        setScene('active');
        void startAmbientSound(saved.soundId);
        void startLiveCountdownNotification(
          saved.phase === 'focus'
            ? `Focus Shield · Round ${saved.round}/${saved.totalRounds}`
            : `Break Time · Round ${saved.round}/${saved.totalRounds}`,
          saved.boundQuestTitle ? `Quest: ${saved.boundQuestTitle}` : 'Counting down in background',
          saved.phaseEndTimeMs,
        );
        return;
      }

      const savedGame = await loadActiveGameTime();
      if (cancelled || !savedGame) return;
      const gameSecsLeft = Math.max(0, Math.ceil((savedGame.endTimeMs - Date.now()) / 1000));
      if (gameSecsLeft > 0) {
        gameStartSecondsRef.current = savedGame.startSeconds;
        gameEndTimeRef.current = savedGame.endTimeMs;
        setGameTotalSeconds(savedGame.startSeconds);
        setGameRemainingSeconds(gameSecsLeft);
        setScene('gametime');
        void startLiveCountdownNotification(
          'Game Time Active',
          'Earned playtime counting down',
          savedGame.endTimeMs,
        );
      } else {
        await saveActiveGameTime(null);
        void stopLiveCountdownNotification();
        const spentMins = Math.max(1, Math.ceil(savedGame.startSeconds / 60));
        void onFinishGameSession(spentMins);
      }
    })();
    return () => {
      cancelled = true;
      void stopAmbientSound();
    };
  }, [onFinishGameSession]);

  const scheduleNotificationForPhase = useCallback(
    async (nextPhase: 'focus' | 'break', r: number, maxRounds: number, endTimeMs: number) => {
      await cancelPhaseAlarmNotification(notificationIdRef.current);
      const title =
        nextPhase === 'focus'
          ? `Focus Round ${r}/${maxRounds} Complete!`
          : r >= maxRounds
            ? 'Focus Shield Victory!'
            : 'Break Complete — Back to Focus!';
      const body =
        nextPhase === 'focus'
          ? 'Great focus, hero! Time for your soft break.'
          : r >= maxRounds
            ? 'You completed your Pomodoro Focus Shield!'
            : `Round ${r + 1} is ready to begin.`;
      notificationIdRef.current = await schedulePhaseAlarmNotification(title, body, endTimeMs);
    },
    [],
  );

  const completePomodoroSession = useCallback(
    async (fMins: number, bMins: number, roundsDone: number) => {
      await cancelPhaseAlarmNotification(notificationIdRef.current);
      notificationIdRef.current = null;
      await saveActivePomodoro(null);
      await stopAmbientSound();
      void stopLiveCountdownNotification();
      setFocusDoNotDisturb(false);
      await playSoftAlarmChime();

      const totalMins = roundsDone * (fMins + bMins);
      const earnedCoins = Math.floor(totalMins / 30) * 5;
      if (earnedCoins > 0) {
        await awardCoinsAndMinutes(earnedCoins, 0);
        await onRefreshParent();
      }
      setCompletedCoins(earnedCoins);
      setCompletedTotalMins(totalMins);
      setCompletedRounds(roundsDone);
      setConfirmAbandon(false);
      setScene('complete');
    },
    [onRefreshParent],
  );

  const advancePhaseOrFinish = useCallback(async () => {
    if (transitioningRef.current) return;
    transitioningRef.current = true;
    try {
      if (phase === 'focus') {
        if (activeBreakMins > 0) {
          await playSoftAlarmChime();
          const breakSecs = activeBreakMins * 60;
          const endMs = Date.now() + breakSecs * 1000;
          phaseEndTimeRef.current = endMs;
          setPhase('break');
          setPhaseTotalSeconds(breakSecs);
          setRemainingSeconds(breakSecs);
          await scheduleNotificationForPhase('break', round, totalRounds, endMs);
          void startLiveCountdownNotification(
            `Break Time · Round ${round}/${totalRounds}`,
            'Rest your eyes!',
            endMs,
          );
          const nextState: PersistedPomodoroState = {
            phase: 'break',
            round,
            totalRounds,
            focusMins: activeFocusMins,
            breakMins: activeBreakMins,
            phaseEndTimeMs: endMs,
            phaseTotalSeconds: breakSecs,
            soundId,
            boundQuestTitle: selectedQuestTitle,
            notificationId: notificationIdRef.current,
          };
          await saveActivePomodoro(nextState);
          return;
        }
      }

      // Break finished (or 0-min break): start next round or finish session
      if (round < totalRounds) {
        await playSoftAlarmChime();
        const nextRound = round + 1;
        const focusSecs = activeFocusMins * 60;
        const endMs = Date.now() + focusSecs * 1000;
        phaseEndTimeRef.current = endMs;
        setPhase('focus');
        setRound(nextRound);
        setPhaseTotalSeconds(focusSecs);
        setRemainingSeconds(focusSecs);
        await scheduleNotificationForPhase('focus', nextRound, totalRounds, endMs);
        void startLiveCountdownNotification(
          `Focus Shield · Round ${nextRound}/${totalRounds}`,
          selectedQuestTitle ? `Quest: ${selectedQuestTitle}` : 'Stay focused!',
          endMs,
        );
        const nextState: PersistedPomodoroState = {
          phase: 'focus',
          round: nextRound,
          totalRounds,
          focusMins: activeFocusMins,
          breakMins: activeBreakMins,
          phaseEndTimeMs: endMs,
          phaseTotalSeconds: focusSecs,
          soundId,
          boundQuestTitle: selectedQuestTitle,
          notificationId: notificationIdRef.current,
        };
        await saveActivePomodoro(nextState);
      } else {
        await completePomodoroSession(activeFocusMins, activeBreakMins, totalRounds);
      }
    } finally {
      transitioningRef.current = false;
    }
  }, [
    phase,
    round,
    totalRounds,
    activeFocusMins,
    activeBreakMins,
    soundId,
    selectedQuestTitle,
    scheduleNotificationForPhase,
    completePomodoroSession,
  ]);

  // Active Pomodoro ticker + AppState foreground sync
  useEffect(() => {
    if (scene !== 'active') return;
    const syncClock = () => {
      const secs = Math.max(0, Math.ceil((phaseEndTimeRef.current - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0) {
        void advancePhaseOrFinish();
      }
    };
    const timer = setInterval(syncClock, 500);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') syncClock();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [scene, advancePhaseOrFinish]);

  // Active Game-time ticker + AppState foreground sync
  useEffect(() => {
    if (scene !== 'gametime') return;
    const syncGameClock = () => {
      const secs = Math.max(0, Math.ceil((gameEndTimeRef.current - Date.now()) / 1000));
      setGameRemainingSeconds(secs);
      if (secs <= 0) {
        const spentMins = Math.max(1, Math.ceil(gameStartSecondsRef.current / 60));
        void saveActiveGameTime(null);
        void stopLiveCountdownNotification();
        void playSoftAlarmChime();
        setScene('hub');
        void onFinishGameSession(spentMins);
      }
    };
    const timer = setInterval(syncGameClock, 500);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') syncGameClock();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [scene, onFinishGameSession]);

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
    await startAmbientSound(id);
    const saved = await loadActivePomodoro();
    if (saved) {
      await saveActivePomodoro({ ...saved, soundId: id });
    }
  };

  const startPomodoro = async () => {
    setPreviewingSound(false);
    const { focusMins, breakMins, rounds } = effectiveConfig;
    const focusSecs = focusMins * 60;
    const endMs = Date.now() + focusSecs * 1000;
    phaseEndTimeRef.current = endMs;

    setPhase('focus');
    setRound(1);
    setTotalRounds(rounds);
    setActiveFocusMins(focusMins);
    setActiveBreakMins(breakMins);
    setPhaseTotalSeconds(focusSecs);
    setRemainingSeconds(focusSecs);
    setConfirmAbandon(false);
    setScene('active');

    setFocusDoNotDisturb(true);
    await startAmbientSound(soundId);
    await scheduleNotificationForPhase('focus', 1, rounds, endMs);
    void startLiveCountdownNotification(
      `Focus Shield · Round 1/${rounds}`,
      selectedQuestTitle ? `Quest: ${selectedQuestTitle}` : 'Stay focused!',
      endMs,
    );
    await saveActivePomodoro({
      phase: 'focus',
      round: 1,
      totalRounds: rounds,
      focusMins,
      breakMins,
      phaseEndTimeMs: endMs,
      phaseTotalSeconds: focusSecs,
      soundId,
      boundQuestTitle: selectedQuestTitle,
      notificationId: notificationIdRef.current,
    });
  };

  const abandonPomodoro = async () => {
    await cancelPhaseAlarmNotification(notificationIdRef.current);
    notificationIdRef.current = null;
    await saveActivePomodoro(null);
    await stopAmbientSound();
    void stopLiveCountdownNotification();
    setFocusDoNotDisturb(false);
    setConfirmAbandon(false);
    setScene('hub');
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
    const endMs = Date.now() + unlockedSeconds * 1000;
    gameStartSecondsRef.current = unlockedSeconds;
    gameEndTimeRef.current = endMs;
    setGameTotalSeconds(unlockedSeconds);
    setGameRemainingSeconds(unlockedSeconds);
    setScene('gametime');
    void saveActiveGameTime({ startSeconds: unlockedSeconds, endTimeMs: endMs });
    void startLiveCountdownNotification(
      'Game Time Active',
      'Earned playtime counting down',
      endMs,
    );
  };

  const stopGameTimeEarly = () => {
    const elapsedSecs = Math.max(0, gameStartSecondsRef.current - gameRemainingSeconds);
    const spentMins = Math.max(1, Math.round(elapsedSecs / 60));
    void saveActiveGameTime(null);
    void stopLiveCountdownNotification();
    setScene('hub');
    void onFinishGameSession(spentMins);
  };

  // ==================== SCENE 1: SHIELD HUB ====================
  if (scene === 'hub') {
    return (
      <View>
        <PixelCard icon="shield" title="FOCUS SHIELD">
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
                label={`Start ${effectiveConfig.focusMins}m`}
                onPress={() => void startPomodoro()}
                color={theme.success}
                style={{ marginBottom: 0, flex: 1, minHeight: 48 }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <PixelButton
                icon="timer"
                label="Configure"
                onPress={() => setScene('setup')}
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
                  {bankMins !== undefined ? `${bankMins}m earned · ` : ''}limit {dailyLimitMins}m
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
                  {log.app_name}: {log.minutes_used} min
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

          {activeQuests.length > 0 ? (
            <View style={{ marginBottom: theme.spacing.sm }}>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>BIND QUEST (OPTIONAL)</Text>
              <Pressable
                onPress={() => setQuestDropdownOpen((v) => !v)}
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
                <Text style={[hudLabelText, { color: selectedQuestTitle ? theme.textPrimary : theme.textMuted }]} numberOfLines={1} ellipsizeMode="tail">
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
                        setSelectedQuestTitle(null);
                        setQuestDropdownOpen(false);
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel="None"
                      accessibilityState={{ selected: selectedQuestTitle === null }}
                      style={{
                        paddingHorizontal: theme.spacing.sm,
                        paddingVertical: 8,
                        backgroundColor: selectedQuestTitle === null ? theme.enchanted : 'transparent',
                      }}
                    >
                      <Text style={[hudLabelText, { color: selectedQuestTitle === null ? theme.onAccent : theme.textSecondary }]}>
                        NONE
                      </Text>
                    </Pressable>
                    {activeQuests.map((q) => {
                      const chosen = selectedQuestTitle === cleanQuestTitle(q.title);
                      return (
                        <Pressable
                          key={q.id}
                          onPress={() => {
                            setSelectedQuestTitle(cleanQuestTitle(q.title));
                            setQuestDropdownOpen(false);
                          }}
                          accessibilityRole="radio"
                          accessibilityLabel={cleanQuestTitle(q.title)}
                          accessibilityState={{ selected: chosen }}
                          style={{
                            paddingHorizontal: theme.spacing.sm,
                            paddingVertical: 8,
                            backgroundColor: chosen ? theme.enchanted : 'transparent',
                          }}
                        >
                          <Text style={[hudLabelText, { color: chosen ? theme.onAccent : theme.textPrimary }]} numberOfLines={1} ellipsizeMode="tail">
                            {cleanQuestTitle(q.title)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}
            </View>
          ) : null}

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
              setScene('hub');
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
  if (scene === 'active') {
    const isFocus = phase === 'focus';
    const accent = isFocus ? theme.primary : theme.success;
    const elapsed = Math.max(0, phaseTotalSeconds - remainingSeconds);

    return (
      <View>
        <PixelCard
          icon={isFocus ? 'shield' : 'hourglass'}
          title={isFocus ? `FOCUS ROUND ${round}/${totalRounds}` : `BREAK TIME (${round}/${totalRounds})`}
          badge={isFocus ? 'DND ON' : 'REST EYES'}
          badgeColor={accent}
        >
          {selectedQuestTitle ? (
            <PixelSlot>
              <Text style={[hudLabelText, { color: theme.enchanted }]}>NOW QUESTING</Text>
              <Text style={[bodyText, { color: theme.textPrimary }]} numberOfLines={2}>
                {selectedQuestTitle}
              </Text>
            </PixelSlot>
          ) : null}

          <View style={{ alignItems: 'center', paddingVertical: theme.spacing.lg }}>
            <Text style={{ fontFamily: theme.typography.mono, fontSize: 54, fontWeight: '700', color: accent }}>
              {formatClock(remainingSeconds)}
            </Text>
            <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
              {isFocus
                ? 'Stay focused, hero. You can lock your phone — timer & soft chime stay active.'
                : 'Stretch, drink water, and rest your eyes before the next round.'}
            </Text>
          </View>

          <PixelProgressBar value={elapsed} max={Math.max(1, phaseTotalSeconds)} color={accent} />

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
              const active = soundId === opt.id;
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
      </View>
    );
  }

  // ==================== SCENE 4: VICTORY CELEBRATION ====================
  if (scene === 'complete') {
    return (
      <View>
        <PixelCard icon="check" title="SHIELD COMPLETE!" badge="VICTORY" badgeColor={theme.success}>
          <PixelSlot>
            <View style={{ alignItems: 'center', paddingVertical: theme.spacing.md }}>
              <PixelCoin size={36} style={{ marginBottom: theme.spacing.sm }} />
              <Text style={[hudValueText, { color: theme.goldText, textAlign: 'center' }]}>
                {completedCoins > 0 ? `+${completedCoins} GOLD COINS EARNED!` : 'SESSION COMPLETE!'}
              </Text>
              <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
                {completedRounds} Pomodoro {completedRounds === 1 ? 'round' : 'rounds'} · {completedTotalMins} total minutes completed.
              </Text>
              {selectedQuestTitle ? (
                <Text style={[captionText, { color: theme.primary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
                  Focused on: {selectedQuestTitle}
                </Text>
              ) : null}
            </View>
          </PixelSlot>
          <PixelButton icon="timer" label="Start another session" onPress={() => setScene('setup')} color={theme.primary} />
          <PixelButton
            label="Back to Focus Shield"
            onPress={() => setScene('hub')}
            color={theme.slotSurface}
            textStyle={{ color: theme.textPrimary }}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>
      </View>
    );
  }

  // ==================== SCENE 5: GAME TIME SPENDING ====================
  return (
    <View>
      <PixelCard icon="controller" title="GAME TIME ACTIVE" badge="PLAYING" badgeColor={theme.gold}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[hudLabelText, { color: theme.textMuted }]}>TODAY&apos;S PHONE GAME TIME</Text>
            <Text style={[hudLabelText, { color: theme.primary }]}>
              {todayGameMinutes != null ? `${todayGameMinutes} MIN` : '…'}
            </Text>
          </View>
        </PixelSlot>
        <View style={{ alignItems: 'center', paddingVertical: theme.spacing.lg }}>
          <Text style={{ fontFamily: theme.typography.mono, fontSize: 54, fontWeight: '700', color: theme.goldText }}>
            {formatClock(gameRemainingSeconds)}
          </Text>
          <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' }]}>
            Earned minutes drain in real time. At 00:00 you get a time&apos;s-up reminder.
          </Text>
        </View>
        <PixelProgressBar
          value={gameRemainingSeconds}
          max={Math.max(1, gameTotalSeconds)}
          color={theme.gold}
        />
        <PixelButton
          label="Stop playing"
          onPress={stopGameTimeEarly}
          color={theme.success}
          style={{ marginTop: theme.spacing.md, marginBottom: 0 }}
        />
      </PixelCard>
    </View>
  );
}
