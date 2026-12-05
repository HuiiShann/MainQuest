/**
 * Demo mode flag + storage namespacing.
 *
 * While the sample "Try Demo" session is active, every device-global
 * AsyncStorage key that holds per-user data is suffixed so the sample data
 * can never overwrite (or leak into) a real account on the same device.
 */

/** Fixed ids for the sample accounts (valid UUIDs, never produced by real sign-ins). */
export const DEMO_HERO_ID = '00000000-0000-4000-8000-0000000000d1';
export const DEMO_PARENT_ID = '00000000-0000-4000-8000-0000000000d2';
export const DEMO_HERO_NAME = 'Demo Hero';
export const DEMO_PARENT_NAME = 'Demo Guardian';

let demoActive = false;

export function isDemoActive(): boolean {
  return demoActive;
}

export function setDemoActive(active: boolean): void {
  demoActive = active;
}

let profileScope: string | null = null;

/** Child profile whose per-child data (story maps, check-ins) is active; null = legacy shared slot. */
export function setProfileScope(profileId: string | null): void {
  profileScope = profileId;
}

export function getProfileScope(): string | null {
  return profileScope;
}

/** Per-child key: `<key>:demo` in the demo, `<key>:<profileId>` for a signed-in child, else the plain key. */
export function profileScopedKey(key: string): string {
  if (demoActive) return `${key}:demo`;
  return profileScope ? `${key}:${profileScope}` : key;
}

/** Storage key for the current mode: real key normally, `<key>:demo` inside the demo. */
export function demoScopedKey(key: string): string {
  return demoActive ? `${key}:demo` : key;
}
