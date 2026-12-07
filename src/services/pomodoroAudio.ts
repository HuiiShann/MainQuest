import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scopedKey } from '../config/appVariant';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import {
  AndroidImportance,
  AndroidNotificationVisibility,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  deleteNotificationChannelAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';

export type AmbientSoundId = 'none' | 'rain' | 'piano' | 'classical';

export interface AmbientSoundOption {
  id: AmbientSoundId;
  label: string;
  shortLabel: string;
}

export const AMBIENT_SOUND_OPTIONS: AmbientSoundOption[] = [
  { id: 'none', label: 'QUIET', shortLabel: 'QUIET' },
  { id: 'rain', label: 'RAIN', shortLabel: 'RAIN' },
  { id: 'piano', label: 'PIANO', shortLabel: 'PIANO' },
  { id: 'classical', label: 'CLASSICAL', shortLabel: 'CLASSICAL' },
];

const SOUND_SOURCES: Record<Exclude<AmbientSoundId, 'none'>, number> = {
  rain: require('../../assets/sounds/rain.wav'),
  piano: require('../../assets/sounds/piano.wav'),
  classical: require('../../assets/sounds/classical.wav'),
};

const CHIME_SOURCE = require('../../assets/sounds/chime.wav');
const ACTIVE_POMODORO_KEY = scopedKey('mainquest_active_pomodoro_v1');
// v2: Android channels can't be changed once created, and this one must be
// allowed through Do Not Disturb (Focus Shield turns DND on during focus).
const POMODORO_CHANNEL_ID = 'pomodoro-chime-v2';

let notificationHandlerReady = false;
let ambientPlayer: AudioPlayer | null = null;
let chimePlayer: AudioPlayer | null = null;
let currentAmbientId: AmbientSoundId = 'none';

export function initPomodoroNotifications(): void {
  if (notificationHandlerReady || Platform.OS === 'web') return;
  notificationHandlerReady = true;
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Non-fatal in unsupported runtimes
  }
}

export async function requestTimerNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  initPomodoroNotifications();
  try {
    const existing = await getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const req = await requestPermissionsAsync();
      status = req.status;
    }
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync(POMODORO_CHANNEL_ID, {
        name: 'Focus Shield Chimes',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 120, 180],
        sound: 'default',
        bypassDnd: true,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      });
      // Drop the old channel (it couldn't pass Do Not Disturb) so Settings
      // doesn't list two "Focus Shield Chimes".
      await deleteNotificationChannelAsync('pomodoro-chime').catch(() => {});
    }
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function schedulePhaseAlarmNotification(
  title: string,
  body: string,
  fireAtMs: number,
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const delayMs = fireAtMs - Date.now();
  if (delayMs <= 1000) return null;
  try {
    const granted = await requestTimerNotificationPermission();
    if (!granted) return null;
    const id = await scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: new Date(fireAtMs),
        ...(Platform.OS === 'android' ? { channelId: POMODORO_CHANNEL_ID } : {}),
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelPhaseAlarmNotification(notificationId: string | null): Promise<void> {
  if (!notificationId || Platform.OS === 'web') return;
  try {
    await cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore already-fired notifications
  }
}

export async function cancelPhaseAlarmNotifications(ids: readonly (string | null | undefined)[]): Promise<void> {
  if (Platform.OS === 'web') return;
  await Promise.all(ids.filter((id): id is string => Boolean(id)).map((id) => cancelPhaseAlarmNotification(id)));
}

async function ensureBackgroundAudioMode(): Promise<void> {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'duckOthers',
    });
  } catch {
    // Web / unsupported environment fallback
  }
}

export async function startAmbientSound(soundId: AmbientSoundId): Promise<void> {
  if (soundId === 'none') {
    await stopAmbientSound();
    return;
  }
  await ensureBackgroundAudioMode();
  try {
    if (ambientPlayer && currentAmbientId === soundId) {
      if (!ambientPlayer.playing) {
        ambientPlayer.loop = true;
        ambientPlayer.play();
      }
      return;
    }
    await stopAmbientSound();
    const player = createAudioPlayer(SOUND_SOURCES[soundId]);
    player.loop = true;
    player.volume = 0.55;
    player.play();
    ambientPlayer = player;
    currentAmbientId = soundId;
  } catch {
    // Audio playback blocked (e.g. web autoplay policy before interaction)
  }
}

export async function stopAmbientSound(): Promise<void> {
  currentAmbientId = 'none';
  if (!ambientPlayer) return;
  try {
    ambientPlayer.pause();
    ambientPlayer.remove();
  } catch {
    // ignore cleanup error
  } finally {
    ambientPlayer = null;
  }
}

export async function playSoftAlarmChime(): Promise<void> {
  await ensureBackgroundAudioMode();
  try {
    if (chimePlayer) {
      try {
        chimePlayer.pause();
        chimePlayer.remove();
      } catch {
        // ignore
      }
      chimePlayer = null;
    }
    const player = createAudioPlayer(CHIME_SOURCE);
    player.loop = false;
    player.volume = 0.85;
    player.play();
    chimePlayer = player;
  } catch {
    // ignore
  }
}

export interface PersistedPomodoroState {
  phase: 'focus' | 'break';
  round: number;
  totalRounds: number;
  focusMins: number;
  breakMins: number;
  phaseEndTimeMs: number;
  phaseTotalSeconds: number;
  soundId: AmbientSoundId;
  boundQuestTitle: string | null;
  notificationId: string | null;
  /** All scheduled alarm notification IDs across remaining phases (so phone-locked/closed-app alarms fire on time). */
  notificationIds?: string[];
}

export async function saveActivePomodoro(state: PersistedPomodoroState | null): Promise<void> {
  try {
    if (!state) {
      await AsyncStorage.removeItem(ACTIVE_POMODORO_KEY);
    } else {
      await AsyncStorage.setItem(ACTIVE_POMODORO_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export async function loadActivePomodoro(): Promise<PersistedPomodoroState | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_POMODORO_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedPomodoroState;
  } catch {
    return null;
  }
}
