/**
 * Entry/exit for the sample "Try Demo" session. Seeds every demo-scoped store
 * (app data, pairing, story map, check-in calendar) and tears the sandbox down
 * again — real accounts are never read or written while it is active.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { CHECKIN_KEY_PREFIX } from '../components/DailyCheckInModal';
import { buildDemoCheckIns, buildDemoStoryData } from './demoData';
import { profileScopedKey } from './demoMode';
import { exitDemoSession, startDemoSession } from './storageService';
import { STORY_KEY } from './storyService';

/** (Re)create a fresh copy of the sample data and switch the app into the demo sandbox. */
export async function enterDemo(): Promise<void> {
  await startDemoSession();
  await AsyncStorage.setItem(profileScopedKey(STORY_KEY), JSON.stringify(buildDemoStoryData()));
  const months = buildDemoCheckIns();
  for (const [key, value] of Object.entries(months)) {
    await AsyncStorage.setItem(profileScopedKey(CHECKIN_KEY_PREFIX + key), JSON.stringify(value));
  }
}

/** Throw away the current demo state and rebuild it from scratch. */
export async function resetDemo(): Promise<void> {
  await enterDemo();
}

/** Leave the sandbox and return to the real app state. */
export async function leaveDemo(): Promise<void> {
  await exitDemoSession();
}
