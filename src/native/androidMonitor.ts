/**
 * androidMonitor — bridge to NativeModules.UsageStatsModule for real Android
 * builds, with mock fallbacks for iOS / Web / Expo Go so previews run cleanly.
 */

import { NativeModules, Platform, Alert } from 'react-native';
import { formatGameAppName } from '../services/format';

export interface MockGameUsage {
  app_package: string;
  app_name: string;
  minutes_used: number;
  is_overtime: boolean;
}

interface UsageStatsModuleInterface {
  hasUsagePermission?(): Promise<boolean>;
  openUsageAccessSettings?(): Promise<boolean>;
  getTodayGameMinutes(): Promise<number>;
  getTodayGameLogs?(): Promise<{ logs: MockGameUsage[]; totalMinutes: number }>;
  triggerOvertimeLockOverlay(): Promise<boolean>;
  setFocusDoNotDisturb(enabled: boolean): Promise<boolean>;
  startLiveCountdownNotification?(title: string, body: string, endTimeMs: number): Promise<boolean>;
  stopLiveCountdownNotification?(): Promise<boolean>;
}

const { UsageStatsModule } = NativeModules as {
  UsageStatsModule?: UsageStatsModuleInterface;
};

export function isNativeMonitorAvailable(): boolean {
  return Platform.OS === 'android' && UsageStatsModule != null;
}

/**
 * True when Android Usage Access has been granted (real builds only).
 * Non-Android / Expo Go resolves true so flows proceed with mocks.
 */
export async function hasUsagePermission(): Promise<boolean> {
  if (isNativeMonitorAvailable() && UsageStatsModule?.hasUsagePermission) {
    try {
      return await UsageStatsModule.hasUsagePermission();
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Opens the system Usage Access settings so the parent can grant access.
 * Returns false when unavailable (iOS / Web / Expo Go).
 */
export async function openUsageAccessSettings(): Promise<boolean> {
  if (isNativeMonitorAvailable() && UsageStatsModule?.openUsageAccessSettings) {
    try {
      return await UsageStatsModule.openUsageAccessSettings();
    } catch {
      return false;
    }
  }
  return false;
}

/** Total tracked mobile-game minutes today. Mocks on non-Android platforms. */
export async function getTodayGameMinutes(dailyLimitMins = 60): Promise<number> {
  if (isNativeMonitorAvailable() && UsageStatsModule) {
    try {
      return await UsageStatsModule.getTodayGameMinutes();
    } catch {
      // fall through to mock
    }
  }
  // Deterministic mock: ~55–85% of the daily limit so the HUD looks alive.
  const seed = new Date().getDate();
  return Math.round(dailyLimitMins * (0.55 + ((seed * 7) % 30) / 100));
}

/** Mock per-game logs matching the mocked total, for dashboards/previews. */
export async function getTodayGameLogs(dailyLimitMins = 60): Promise<MockGameUsage[]> {
  if (isNativeMonitorAvailable() && UsageStatsModule?.getTodayGameLogs) {
    try {
      const res = await UsageStatsModule.getTodayGameLogs();
      return res.logs.map((log) => ({
        ...log,
        app_name: formatGameAppName(log.app_name, log.app_package),
      }));
    } catch {
      // fall through to mock
    }
  }
  const total = await getTodayGameMinutes(dailyLimitMins);
  const split = Math.round(total * 0.6);
  return [
    { app_package: 'com.supercell.clashofclans', app_name: 'Clash of Clans', minutes_used: split, is_overtime: false },
    { app_package: 'com.mojang.minecraftpe', app_name: 'Minecraft', minutes_used: Math.max(0, total - split), is_overtime: false },
  ];
}

/**
 * Android: bring MainQuest back to the foreground when game time runs out
 * (best effort — Android 10+ may block this from the background). It does NOT
 * lock other apps. Elsewhere: a native Alert reminder (no-op on web; callers
 * show their own in-app notice).
 */
export async function triggerOvertimeLockOverlay(childName = 'Little Bro'): Promise<boolean> {
  if (isNativeMonitorAvailable() && UsageStatsModule) {
    try {
      return await UsageStatsModule.triggerOvertimeLockOverlay();
    } catch {
      // fall through to alert
    }
  }
  Alert.alert(
    "TIME'S UP",
    `${childName} has used all unlocked game time. Finish homework quests to earn more game minutes.`,
    [{ text: 'OK' }],
  );
  return true;
}

/**
 * Toggle Do-Not-Disturb during focus sessions. Returns true on real Android;
 * on other platforms this is a no-op that resolves true.
 */
export async function setFocusDoNotDisturb(enabled: boolean): Promise<boolean> {
  if (isNativeMonitorAvailable() && UsageStatsModule) {
    try {
      return await UsageStatsModule.setFocusDoNotDisturb(enabled);
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Show an ongoing Android notification (and lockscreen widget) that counts
 * down natively every second to `endTimeMs`. No-op on Expo Go / iOS / Web.
 */
export async function startLiveCountdownNotification(
  title: string,
  body: string,
  endTimeMs: number,
): Promise<boolean> {
  if (isNativeMonitorAvailable() && UsageStatsModule?.startLiveCountdownNotification) {
    try {
      return await UsageStatsModule.startLiveCountdownNotification(title, body, endTimeMs);
    } catch {
      return false;
    }
  }
  return false;
}

/** Dismiss the ongoing Android live countdown notification. */
export async function stopLiveCountdownNotification(): Promise<boolean> {
  if (isNativeMonitorAvailable() && UsageStatsModule?.stopLiveCountdownNotification) {
    try {
      return await UsageStatsModule.stopLiveCountdownNotification();
    } catch {
      return false;
    }
  }
  return true;
}
