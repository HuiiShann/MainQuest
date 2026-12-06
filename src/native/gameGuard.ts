/**
 * gameGuard — bridge to NativeModules.GameGuardModule (the Android foreground
 * service that locks game apps outside the guardian's rules). Every call is a
 * safe no-op on iOS / web / Expo Go / older APKs without the module.
 */

import { NativeModules, Platform } from 'react-native';
import { gameMinutesAvailableToday } from '../services/questRules';
import type { PlayPolicy } from '../services/playPolicy';

interface GameGuardModuleInterface {
  setPolicy(json: string): Promise<boolean>;
  setCloudConfig(url: string, anonKey: string, profileId: string): Promise<boolean>;
  start(): Promise<boolean>;
  stop(): Promise<boolean>;
  canDrawOverlays(): Promise<boolean>;
  openOverlaySettings(): Promise<boolean>;
  consumeLockReason(): Promise<string | null>;
}

const GameGuardModule = (NativeModules as { GameGuardModule?: GameGuardModuleInterface }).GameGuardModule;

export type GuardLockReason = 'OUTSIDE_HOURS' | 'NO_CHECKIN' | 'TIME_UP';

export function isGameGuardAvailable(): boolean {
  return Platform.OS === 'android' && GameGuardModule != null;
}

export async function canDrawOverlays(): Promise<boolean> {
  if (!isGameGuardAvailable()) return true;
  try {
    return await GameGuardModule!.canDrawOverlays();
  } catch {
    return false;
  }
}

export async function openOverlaySettings(): Promise<boolean> {
  if (!isGameGuardAvailable()) return false;
  try {
    return await GameGuardModule!.openOverlaySettings();
  } catch {
    return false;
  }
}

/** The reason the guard last pushed a game away (one-shot), or null. */
export async function consumeGuardLockReason(): Promise<GuardLockReason | null> {
  if (!isGameGuardAvailable()) return null;
  try {
    const reason = await GameGuardModule!.consumeLockReason();
    return reason === 'OUTSIDE_HOURS' || reason === 'NO_CHECKIN' || reason === 'TIME_UP' ? reason : null;
  } catch {
    return null;
  }
}

export interface GuardInputs {
  policy: PlayPolicy;
  /** Earned game minutes in the bank. */
  bankMins: number;
  dailyLimitMins: number;
  /** Real tracked game minutes today. */
  usedTodayMins: number;
  /** End of an active in-app "Use game time" session (ms), 0 when none. */
  sessionUntilMs: number;
  /** Local YYYY-MM-DD when the child checked in today, '' otherwise. */
  checkedInDate: string;
  todayDate: string;
  /** Usage Access granted: the service can track + upload game time (and lock, if allowed to overlay). */
  trackingOk: boolean;
  /** Lets the service sync with Supabase while MainQuest is closed. */
  cloud?: { url: string; anonKey: string; profileId: string };
}

/** Write the current rules to the service and start / stop it accordingly. */
export async function applyGuard(input: GuardInputs): Promise<void> {
  if (!isGameGuardAvailable()) return;
  try {
    const { policy } = input;
    const available = gameMinutesAvailableToday(input.bankMins, input.dailyLimitMins, input.usedTodayMins);
    await GameGuardModule!.setPolicy(
      JSON.stringify({
        lockEnabled: policy.lockEnabled,
        windowEnabled: policy.windowEnabled,
        startMin: policy.startMin,
        endMin: policy.endMin,
        requireCheckIn: policy.requireCheckIn,
        checkedInDate: input.checkedInDate,
        availableMins: available,
        availableDate: input.todayDate,
        usedAtWriteMins: input.usedTodayMins,
        sessionUntilMs: input.sessionUntilMs,
      }),
    );
    if (input.cloud) {
      await GameGuardModule!.setCloudConfig(input.cloud.url, input.cloud.anonKey, input.cloud.profileId);
    }
    if (input.trackingOk) await GameGuardModule!.start();
    else await GameGuardModule!.stop();
  } catch {
    // guard is best-effort; never break the app
  }
}
