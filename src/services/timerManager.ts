/**
 * timerManager — app-wide persistent countdown engine for Focus Shield (Pomodoro)
 * and Game Time.
 *
 * Lives outside any screen/tab component so the countdown, ambient audio,
 * phase transitions, and notifications keep running uninterrupted when the
 * user switches to other tabs (e.g. Story, Dashboard, Logs), closes/backgrounds
 * the app, or locks the phone.
 */

import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scopedKey } from '../config/appVariant';
import {
  isNativeMonitorAvailable,
  startLiveCountdownNotification,
  stopLiveCountdownNotification,
  triggerOvertimeLockOverlay,
} from '../native/androidMonitor';
import { awardCoinsAndMinutes, syncPlaytimeToBackend } from './storageService';
import {
  AmbientSoundId,
  PersistedPomodoroState,
  cancelPhaseAlarmNotification,
  cancelPhaseAlarmNotifications,
  initPomodoroNotifications,
  loadActivePomodoro,
  playSoftAlarmChime,
  saveActivePomodoro,
  schedulePhaseAlarmNotification,
  startAmbientSound,
  stopAmbientSound,
} from './pomodoroAudio';

const ACTIVE_GAME_TIME_KEY = scopedKey('mainquest_active_gametime_v1');

export interface PersistedGameTimeState {
  startSeconds: number;
  endTimeMs: number;
  notificationId?: string | null;
}

export interface CompletedPomodoroSummary {
  coins: number;
  totalMins: number;
  rounds: number;
  boundQuestTitle: string | null;
}

export interface TimerSnapshot {
  hydrated: boolean;
  pomodoro: PersistedPomodoroState | null;
  pomodoroRemainingSeconds: number;
  completedPomodoro: CompletedPomodoroSummary | null;
  gameTime: PersistedGameTimeState | null;
  gameRemainingSeconds: number;
  gameTimeEndedNotice: boolean;
}

let hydrated = false;
let activePomodoro: PersistedPomodoroState | null = null;
let activeGameTime: PersistedGameTimeState | null = null;
let completedPomodoro: CompletedPomodoroSummary | null = null;
let gameTimeEndedNotice = false;

let initialized = false;
let hydratingPromise: Promise<void> | null = null;
let tickInterval: ReturnType<typeof setInterval> | null = null;
let transitioningPomodoro = false;
let finishingGameTime = false;

const listeners = new Set<() => void>();

function computeRemaining(endTimeMs: number, nowMs = Date.now()): number {
  return Math.max(0, Math.ceil((endTimeMs - nowMs) / 1000));
}

function makeSnapshot(nowMs = Date.now()): TimerSnapshot {
  return {
    hydrated,
    pomodoro: activePomodoro,
    pomodoroRemainingSeconds: activePomodoro ? computeRemaining(activePomodoro.phaseEndTimeMs, nowMs) : 0,
    completedPomodoro,
    gameTime: activeGameTime,
    gameRemainingSeconds: activeGameTime ? computeRemaining(activeGameTime.endTimeMs, nowMs) : 0,
    gameTimeEndedNotice,
  };
}

let cachedSnapshot: TimerSnapshot = makeSnapshot();

function emitChange(): void {
  cachedSnapshot = makeSnapshot();
  for (const listener of listeners) {
    try {
      listener();
    } catch (err) {
      console.warn('[timerManager] listener error', err);
    }
  }
}

export function subscribeTimer(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTimerSnapshot(): TimerSnapshot {
  return cachedSnapshot;
}

export function useTimerSnapshot(): TimerSnapshot {
  return useSyncExternalStore(subscribeTimer, getTimerSnapshot, getTimerSnapshot);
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
      return {
        startSeconds: parsed.startSeconds,
        endTimeMs: parsed.endTimeMs,
        notificationId: typeof parsed.notificationId === 'string' ? parsed.notificationId : null,
      };
    }
  } catch {
    // ignore corrupted data
  }
  return null;
}

/**
 * Pure wall-clock fast-forward across any Focus/Break phases that elapsed
 * while the user was in another tab, the app was closed, or the phone was locked.
 */
function resolveElapsedPomodoro(
  initial: PersistedPomodoroState,
  nowMs: number,
): { finished: true } | { finished: false; state: PersistedPomodoroState; advanced: boolean } {
  let cur: PersistedPomodoroState = { ...initial };
  let advanced = false;

  // Guard against malformed 0-minute configs to prevent infinite loops.
  const safeFocusMins = Math.max(1, cur.focusMins);
  const safeBreakMins = Math.max(0, cur.breakMins);
  let guard = 0;

  while (nowMs >= cur.phaseEndTimeMs && guard < 32) {
    guard += 1;
    advanced = true;
    if (cur.phase === 'focus' && safeBreakMins > 0) {
      const breakSecs = safeBreakMins * 60;
      cur = {
        ...cur,
        phase: 'break',
        phaseTotalSeconds: breakSecs,
        phaseEndTimeMs: cur.phaseEndTimeMs + breakSecs * 1000,
      };
    } else if (cur.round < cur.totalRounds) {
      const focusSecs = safeFocusMins * 60;
      cur = {
        ...cur,
        phase: 'focus',
        round: cur.round + 1,
        phaseTotalSeconds: focusSecs,
        phaseEndTimeMs: cur.phaseEndTimeMs + focusSecs * 1000,
      };
    } else {
      return { finished: true };
    }
  }

  return { finished: false, state: cur, advanced };
}

/**
 * Schedule OS-level alarms for ALL remaining phase boundaries so the child is
 * notified even if the app is completely closed or the phone is locked.
 */
async function scheduleAllRemainingPomodoroAlarms(state: PersistedPomodoroState): Promise<string[]> {
  const ids: string[] = [];
  let phase = state.phase;
  let round = state.round;
  let endMs = state.phaseEndTimeMs;
  const safeFocusMins = Math.max(1, state.focusMins);
  const safeBreakMins = Math.max(0, state.breakMins);
  let guard = 0;

  while (guard < 24) {
    guard += 1;
    const isFinalPhase =
      (phase === 'break' && round >= state.totalRounds) ||
      (phase === 'focus' && safeBreakMins === 0 && round >= state.totalRounds);

    const title = isFinalPhase
      ? 'Focus Shield Victory!'
      : phase === 'focus'
        ? `Focus Round ${round}/${state.totalRounds} Complete!`
        : 'Break Complete — Back to Focus!';
    const body = isFinalPhase
      ? 'You completed your Pomodoro Focus Shield!'
      : phase === 'focus'
        ? 'Great focus, hero! Time for your soft break.'
        : `Round ${round + 1} is ready to begin.`;

    const id = await schedulePhaseAlarmNotification(title, body, endMs);
    if (id) ids.push(id);

    if (isFinalPhase) break;
    if (phase === 'focus' && safeBreakMins > 0) {
      phase = 'break';
      endMs += safeBreakMins * 60 * 1000;
    } else {
      phase = 'focus';
      round += 1;
      endMs += safeFocusMins * 60 * 1000;
    }
  }

  return ids;
}

function updateLivePomodoroNotification(state: PersistedPomodoroState): void {
  const title =
    state.phase === 'focus'
      ? `Focus Shield · Round ${state.round}/${state.totalRounds}`
      : `Break Time · Round ${state.round}/${state.totalRounds}`;
  const body =
    state.phase === 'focus'
      ? state.boundQuestTitle
        ? `Quest: ${state.boundQuestTitle}`
        : 'Counting down in background'
      : 'Rest your eyes!';
  void startLiveCountdownNotification(title, body, state.phaseEndTimeMs);
}

async function completeActivePomodoro(state: PersistedPomodoroState, playChime: boolean): Promise<void> {
  const allIds = [state.notificationId, ...(state.notificationIds ?? [])];
  activePomodoro = null;
  await saveActivePomodoro(null);
  await cancelPhaseAlarmNotifications(allIds);
  await stopAmbientSound();
  void stopLiveCountdownNotification();
  if (playChime) {
    await playSoftAlarmChime();
  }

  const totalMins = state.totalRounds * (state.focusMins + state.breakMins);
  const earnedCoins = Math.floor(totalMins / 30) * 5;
  if (earnedCoins > 0) {
    await awardCoinsAndMinutes(earnedCoins, 0);
  }
  completedPomodoro = {
    coins: earnedCoins,
    totalMins,
    rounds: state.totalRounds,
    boundQuestTitle: state.boundQuestTitle,
  };
  ensureTicker();
  emitChange();
}

async function finishActiveGameTime(spentMins: number, playChime: boolean): Promise<void> {
  if (finishingGameTime) return;
  finishingGameTime = true;
  try {
    const prevNotifId = activeGameTime?.notificationId ?? null;
    activeGameTime = null;
    await saveActiveGameTime(null);
    await cancelPhaseAlarmNotification(prevNotifId);
    void stopLiveCountdownNotification();
    if (playChime) {
      await playSoftAlarmChime();
    }
    const result = await syncPlaytimeToBackend('com.mainquest.playtime', 'MainQuest Game Time', Math.max(1, spentMins));
    if (result?.should_lock) {
      gameTimeEndedNotice = true;
      if (isNativeMonitorAvailable()) {
        void triggerOvertimeLockOverlay();
      }
    }
    ensureTicker();
    emitChange();
  } finally {
    finishingGameTime = false;
  }
}

async function syncTimersNow(isFromRehydrate = false): Promise<void> {
  const nowMs = Date.now();
  let changed = false;

  if (activePomodoro && !transitioningPomodoro) {
    if (nowMs >= activePomodoro.phaseEndTimeMs) {
      transitioningPomodoro = true;
      try {
        const snapshot = activePomodoro;
        const resolved = resolveElapsedPomodoro(snapshot, nowMs);
        if (resolved.finished) {
          await completeActivePomodoro(snapshot, !isFromRehydrate);
        } else if (resolved.advanced) {
          activePomodoro = resolved.state;
          await saveActivePomodoro(resolved.state);
          updateLivePomodoroNotification(resolved.state);
          if (!isFromRehydrate) {
            await playSoftAlarmChime();
          }
          emitChange();
        }
      } finally {
        transitioningPomodoro = false;
      }
      changed = true;
    } else {
      const nextRem = computeRemaining(activePomodoro.phaseEndTimeMs, nowMs);
      if (nextRem !== cachedSnapshot.pomodoroRemainingSeconds) {
        changed = true;
      }
    }
  }

  if (activeGameTime && !finishingGameTime) {
    if (nowMs >= activeGameTime.endTimeMs) {
      const spentMins = Math.max(1, Math.ceil(activeGameTime.startSeconds / 60));
      await finishActiveGameTime(spentMins, !isFromRehydrate);
      changed = true;
    } else {
      const nextRem = computeRemaining(activeGameTime.endTimeMs, nowMs);
      if (nextRem !== cachedSnapshot.gameRemainingSeconds) {
        changed = true;
      }
    }
  }

  if (changed) {
    emitChange();
  }
}

function ensureTicker(): void {
  const needsTick = activePomodoro !== null || activeGameTime !== null;
  if (needsTick && tickInterval === null) {
    tickInterval = setInterval(() => {
      void syncTimersNow(false);
    }, 500);
  } else if (!needsTick && tickInterval !== null) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
}

/**
 * Boot the global timer engine once (safe to call multiple times).
 * Restores any active Focus Shield or Game Time session from AsyncStorage and
 * attaches foreground listeners so locking the phone or closing the app never
 * pauses or loses the countdown.
 */
export function initTimerManager(): Promise<void> {
  if (hydratingPromise) return hydratingPromise;
  initPomodoroNotifications();

  if (!initialized) {
    initialized = true;
    AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncTimersNow(false);
        if (activePomodoro && activePomodoro.soundId !== 'none') {
          void startAmbientSound(activePomodoro.soundId);
        }
      }
    });
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void syncTimersNow(false);
        }
      });
    }
  }

  hydratingPromise = (async () => {
    try {
      const [savedPomodoro, savedGame] = await Promise.all([
        loadActivePomodoro(),
        loadActiveGameTime(),
      ]);
      const nowMs = Date.now();

      if (savedPomodoro) {
        const resolved = resolveElapsedPomodoro(savedPomodoro, nowMs);
        if (resolved.finished) {
          await completeActivePomodoro(savedPomodoro, false);
        } else {
          activePomodoro = resolved.state;
          if (resolved.advanced) {
            await saveActivePomodoro(resolved.state);
          }
          if (resolved.state.soundId !== 'none') {
            void startAmbientSound(resolved.state.soundId);
          }
          updateLivePomodoroNotification(resolved.state);
        }
      }

      if (savedGame) {
        if (nowMs >= savedGame.endTimeMs) {
          activeGameTime = savedGame;
          const spentMins = Math.max(1, Math.ceil(savedGame.startSeconds / 60));
          await finishActiveGameTime(spentMins, false);
        } else {
          activeGameTime = savedGame;
          void startLiveCountdownNotification(
            'Game Time Active',
            'Earned playtime counting down',
            savedGame.endTimeMs,
          );
        }
      }
    } finally {
      hydrated = true;
      ensureTicker();
      emitChange();
    }
  })();

  return hydratingPromise;
}

export async function startPomodoroSession(params: {
  focusMins: number;
  breakMins: number;
  rounds: number;
  soundId: AmbientSoundId;
  boundQuestTitle: string | null;
}): Promise<void> {
  await initTimerManager();
  if (activePomodoro) {
    await cancelPhaseAlarmNotifications([activePomodoro.notificationId, ...(activePomodoro.notificationIds ?? [])]);
  }
  completedPomodoro = null;

  const focusSecs = Math.max(1, params.focusMins) * 60;
  const endMs = Date.now() + focusSecs * 1000;
  const initialState: PersistedPomodoroState = {
    phase: 'focus',
    round: 1,
    totalRounds: Math.max(1, params.rounds),
    focusMins: Math.max(1, params.focusMins),
    breakMins: Math.max(0, params.breakMins),
    phaseEndTimeMs: endMs,
    phaseTotalSeconds: focusSecs,
    soundId: params.soundId,
    boundQuestTitle: params.boundQuestTitle,
    notificationId: null,
    notificationIds: [],
  };

  activePomodoro = initialState;
  ensureTicker();
  emitChange();

  await saveActivePomodoro(initialState);
  // No automatic Do Not Disturb: with DND on, the phase-end alerts (break /
  // back to focus) were silenced while the app was in the background.
  await startAmbientSound(params.soundId);
  updateLivePomodoroNotification(initialState);
  const notificationIds = await scheduleAllRemainingPomodoroAlarms(initialState);
  const persisted: PersistedPomodoroState = {
    ...initialState,
    notificationId: notificationIds[0] ?? null,
    notificationIds,
  };
  // Only overwrite if user didn't abandon while alarms were scheduling.
  if (activePomodoro === initialState) {
    activePomodoro = persisted;
    await saveActivePomodoro(persisted);
    emitChange();
  } else {
    await cancelPhaseAlarmNotifications(notificationIds);
  }
}

export async function switchPomodoroSound(soundId: AmbientSoundId): Promise<void> {
  await startAmbientSound(soundId);
  if (activePomodoro) {
    activePomodoro = { ...activePomodoro, soundId };
    await saveActivePomodoro(activePomodoro);
    emitChange();
  }
}

export async function abandonPomodoroSession(): Promise<void> {
  const prev = activePomodoro;
  activePomodoro = null;
  completedPomodoro = null;
  await saveActivePomodoro(null);
  if (prev) {
    await cancelPhaseAlarmNotifications([prev.notificationId, ...(prev.notificationIds ?? [])]);
  }
  await stopAmbientSound();
  void stopLiveCountdownNotification();
  ensureTicker();
  emitChange();
}

export function clearCompletedPomodoro(): void {
  if (!completedPomodoro) return;
  completedPomodoro = null;
  emitChange();
}

export async function startGameTimeSession(durationSeconds: number): Promise<void> {
  await initTimerManager();
  if (activeGameTime?.notificationId) {
    await cancelPhaseAlarmNotification(activeGameTime.notificationId);
  }
  gameTimeEndedNotice = false;

  const safeSecs = Math.max(1, Math.floor(durationSeconds));
  const endMs = Date.now() + safeSecs * 1000;
  const initial: PersistedGameTimeState = {
    startSeconds: safeSecs,
    endTimeMs: endMs,
    notificationId: null,
  };
  activeGameTime = initial;
  ensureTicker();
  emitChange();

  await saveActiveGameTime(initial);
  void startLiveCountdownNotification('Game Time Active', 'Earned playtime counting down', endMs);
  const notifId = await schedulePhaseAlarmNotification(
    "Time's Up!",
    'Your earned game time has finished. Back to MainQuest, hero!',
    endMs,
  );
  const persisted: PersistedGameTimeState = { ...initial, notificationId: notifId };
  if (activeGameTime === initial) {
    activeGameTime = persisted;
    await saveActiveGameTime(persisted);
    emitChange();
  } else {
    await cancelPhaseAlarmNotification(notifId);
  }
}

export async function stopGameTimeSessionEarly(): Promise<void> {
  if (!activeGameTime) return;
  const remaining = computeRemaining(activeGameTime.endTimeMs);
  const elapsedSecs = Math.max(0, activeGameTime.startSeconds - remaining);
  const spentMins = Math.max(1, Math.round(elapsedSecs / 60));
  await finishActiveGameTime(spentMins, false);
}

export function clearGameTimeEndedNotice(): void {
  if (!gameTimeEndedNotice) return;
  gameTimeEndedNotice = false;
  emitChange();
}

export function hasActivePomodoroSession(): boolean {
  return activePomodoro !== null;
}
