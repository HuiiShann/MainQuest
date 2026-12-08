import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SafeAreaView } from './src/components/AppSafeArea';
import { AppState, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Inter_400Regular,
  Inter_400Regular_Italic,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_700Bold_Italic,
} from '@expo-google-fonts/inter';
import {
  ChakraPetch_500Medium,
  ChakraPetch_600SemiBold,
  ChakraPetch_700Bold,
} from '@expo-google-fonts/chakra-petch';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { RolePinModal } from './src/components/RolePinModal';
import { PixelConfirmModal } from './src/components/PixelConfirmModal';
import { ChildQuickActions } from './src/components/ChildQuickActions';
import { ChildResourceBar } from './src/components/ChildResourceBar';
import { usePixelStyles } from './src/components/PixelCard';
import { PixelIcon } from './src/components/PixelIcon';
import { HudNav, HudScreen } from './src/components/hud';
import { fonts } from './src/theme/hudTheme';
import { DEFAULT_THEME_ID, THEMES, ThemeProvider, useAppTheme } from './src/theme/ThemeContext';
import { IS_DEMO_MODE, scopedKey } from './src/config/appVariant';
import { UserRole } from './src/types/database';
import { getTimerSnapshot, initTimerManager } from './src/services/timerManager';
import { applyGuard, canDrawOverlays, consumeGuardLockReason, isGameGuardAvailable, openOverlaySettings, type GuardLockReason } from './src/native/gameGuard';
import { formatMinuteOfDay, loadPlayPolicy, pullPlayPolicy } from './src/services/playPolicy';
import { isoDay, loadMonth, monthKey } from './src/components/DailyCheckInModal';
import { useNotice } from './src/components/PixelNoticeModal';
import { syncStoryFromSupabase } from './src/services/storyService';
import {
  PairedChildLink,
  RememberedUser,
  activateChildProfileByEmail,
  clearLocalUserDataOnLogout,
  clearRememberedUser,
  consumePendingOAuthRole,
  findAccountByEmail,
  getActiveGoogleUser,
  getOrCreateAccountId,
  getPairedChildrenForParent,
  loadAppData,
  loadRememberedUser,
  saveAccountRecord,
  saveRememberedUser,
  signOutSupabaseSession,
  pullRewardsFromCloud,
  settleRealPlayAgainstBank,
  syncFromSupabase,
  updateProfile,
  uploadGameUsageToCloud,
} from './src/services/storageService';
import { getTodayGameLogs, getTodayGameMinutes, hasUsagePermission, isNativeMonitorAvailable, openUsageAccessSettings } from './src/native/androidMonitor';
import { ChildQuestScreen } from './src/screens/ChildQuestScreen';
import { StoryNavigator } from './src/components/story/StoryNavigator';
import { ChildRewardStoreScreen } from './src/screens/ChildRewardStoreScreen';
import { ChildLogsScreen } from './src/screens/ChildLogsScreen';
import { ChildSettingsScreen } from './src/screens/ChildSettingsScreen';
import { ParentDashboardScreen } from './src/screens/ParentDashboardScreen';
import { LogoSplashScreen } from './src/screens/LogoSplashScreen';
import { RoleSelectionScreen } from './src/screens/RoleSelectionScreen';
import { QuickReauthScreen } from './src/screens/QuickReauthScreen';
import { SignInFormScreen } from './src/screens/SignInFormScreen';
import { useAvatar } from './src/hooks/useAvatar';
import { displayName } from './src/services/format';
import { enterDemo, leaveDemo, resetDemo } from './src/services/demoSession';
import { DEMO_HERO_NAME } from './src/services/demoMode';


type ChildTab = 'dashboard' | 'timer' | 'story' | 'reward' | 'logs' | 'settings';
type ParentTab = 'dashboard' | 'summary' | 'reward' | 'guides' | 'settings';
type EntryStage = 'splash' | 'roleSelection' | 'quickConfirm' | 'signInForm' | 'mainApp';

const SESSION_KEY = scopedKey('mainquest_session_v1');
const DASHBOARD_BG = require('./assets/background/dashboardBackground.jpeg');
const PARENT_BG = require('./assets/background/parentBackground.jpeg');

interface StoredSession {
  role: UserRole;
  childName: string;
}

async function loadSession(): Promise<StoredSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (parsed.role === 'child' || parsed.role === 'parent') return parsed;
  } catch {
    // corrupted session — fall through to fresh login
  }
  return null;
}

async function saveSession(session: StoredSession): Promise<void> {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // storage full/unavailable — login just won't persist
  }
}

async function clearSession(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

const THEME_KEY = scopedKey('mainquest_theme_v1');

async function loadThemeId(): Promise<string> {
  try {
    const id = await AsyncStorage.getItem(THEME_KEY);
    if (id && THEMES[id]) return id;
  } catch {
    // corrupted value — fall through to default
  }
  return DEFAULT_THEME_ID;
}

async function saveThemeId(id: string): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, id);
  } catch {
    // storage unavailable — theme just won't persist
  }
}

/** Root: owns the theme choice and provides it to the whole tree. */
export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontsLoaded] = useFonts({
    ChakraPetch_500Medium,
    ChakraPetch_600SemiBold,
    ChakraPetch_700Bold,
    Inter_400Regular,
    Inter_400Regular_Italic,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_700Bold_Italic,
  });

  useEffect(() => {
    void loadThemeId().then(setThemeId);
    void initTimerManager();
  }, []);

  const setTheme = useCallback((id: string) => {
    if (!THEMES[id]) return;
    setThemeId(id);
    void saveThemeId(id);
  }, []);

  const theme = THEMES[themeId] ?? THEMES[DEFAULT_THEME_ID];

  // Keep the splash visible until the HUD fonts are ready.
  if (!fontsLoaded) {
    return null;
  }

  return (
    <ThemeProvider theme={theme}>
      <MainQuestApp onThemeChange={setTheme} activeThemeId={themeId} />
    </ThemeProvider>
  );
}

function MainQuestApp({ onThemeChange, activeThemeId }: { onThemeChange: (id: string) => void; activeThemeId: string }) {
  const theme = useAppTheme();
  const { hudTitleText } = usePixelStyles();
  const [entryStage, setEntryStage] = useState<EntryStage>('splash');
  const [pendingRole, setPendingRole] = useState<UserRole>('child');
  const [signInMode, setSignInMode] = useState<'choose' | 'new' | 'existing' | 'google_onboarding'>('choose');
  const [googlePrefill, setGooglePrefill] = useState<{ name: string; email: string }>({ name: '', email: '' });
  const [rememberedUser, setRememberedUser] = useState<RememberedUser | null>(null);
  const [role, setRole] = useState<UserRole>('child');
  const [childName, setChildName] = useState('Little Bro');
  const [parentPin, setParentPin] = useState('1234');
  const [dailyLimitMins, setDailyLimitMins] = useState(60);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [usagePromptVisible, setUsagePromptVisible] = useState(false);
  const [overlayPromptVisible, setOverlayPromptVisible] = useState(false);
  const { notice: lockNotice, noticeElement: lockNoticeElement } = useNotice();
  /** Which RolePinModal mode the gate is in: verify existing or capture a new PIN. */
  const [pinModalMode, setPinModalMode] = useState<'verify' | 'set_pin'>('verify');
  /** RememberedUser context for the active PIN flow (email for reset, PIN persist). */
  const [pinFlowUser, setPinFlowUser] = useState<RememberedUser | null>(null);
  const [childTab, setChildTab] = useState<ChildTab>('dashboard');
  const [focusQuestId, setFocusQuestId] = useState<string | null>(null);
  /** STORY tab hides the bottom pixel nav while inside a map (Sketch 2). */
  const [storyNavVisible, setStoryNavVisible] = useState(true);
  const [parentTab, setParentTab] = useState<ParentTab>('dashboard');
  const [ready, setReady] = useState(false);
  const [pairedChildren, setPairedChildren] = useState<PairedChildLink[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const { config: avatarConfig, selectAvatar } = useAvatar();
  /** Sample "Try Demo" sandbox: isolated, offline, never saved as a session. */
  const [demoMode, setDemoMode] = useState(false);
  /** Bumped on demo reset so every screen reloads the rebuilt sample data. */
  const [demoEpoch, setDemoEpoch] = useState(0);

  // Parent Mode: load the QR-paired child list once the parent enters, so the
  // header switcher pills and the dashboard sections share one selection.
  const refreshParentPairing = useCallback(async () => {
    const id = await getOrCreateAccountId('parent');
    const list = await getPairedChildrenForParent(id);
    setPairedChildren(list);
    setSelectedChildId((prev) => (prev && list.some((c) => c.childId === prev) ? prev : list[0]?.childId ?? null));
  }, []);

  // Reconcile the header selection when the pairing list changes (e.g. a child
  // was unpaired in Parent Settings): keep a still-valid selection, otherwise
  // fall back to the first remaining child or none.
  const handlePairedChildrenChange = useCallback((list: PairedChildLink[]) => {
    setPairedChildren(list);
    setSelectedChildId((prev) => (prev && list.some((c) => c.childId === prev) ? prev : list[0]?.childId ?? null));
  }, []);

  useEffect(() => {
    // Deferred so the state updates inside don't run synchronously in the effect body.
    if (role === 'parent') void Promise.resolve().then(refreshParentPairing);
  }, [role, refreshParentPairing]);

  const init = useCallback(async () => {
    if (IS_DEMO_MODE) {
      // Demo build: always boot straight into the sample sandbox (no sign-in).
      await enterDemo();
      setDemoMode(true);
      setChildName(DEMO_HERO_NAME);
      setParentPin('1234');
      setDailyLimitMins(60);
      setRememberedUser({
        role: 'child',
        name: DEMO_HERO_NAME,
        email: 'demo@mainquest.app',
        provider: 'local',
        parentPin: '1234',
        childNickname: DEMO_HERO_NAME,
        profileComplete: true,
        updatedAt: new Date().toISOString(),
      });
      setRole('child');
      setEntryStage('mainApp');
      setReady(true);
      return;
    }
    const savedRemembered = await loadRememberedUser();
    if (savedRemembered) {
      setRememberedUser(savedRemembered);
    }

    // If a child Gmail account was signed in, pull their authoritative cloud profile from Supabase.
    const data =
      savedRemembered?.role === 'child' && savedRemembered.email
        ? await activateChildProfileByEmail(savedRemembered.email)
        : await loadAppData();
    if (savedRemembered?.role === 'child' && savedRemembered.email) {
      void syncStoryFromSupabase();
    }
    setChildName(data.profile.child_name);
    setParentPin(data.profile.parent_pin);
    setDailyLimitMins(data.profile.daily_game_limit_mins);

    // Complete Web OAuth redirect if returning from Google sign-in.
    const pendingOAuthRole = await consumePendingOAuthRole();
    const googleUser = await getActiveGoogleUser(pendingOAuthRole ?? 'child');
    if (googleUser) {
      const resolvedRole = pendingOAuthRole ?? googleUser.role;
      const existing = await findAccountByEmail(googleUser.email, resolvedRole);
      if (existing && existing.profileComplete) {
        let resolvedChildName = existing.childNickname?.trim() || existing.name;
        let syncedUser = existing;
        if (resolvedRole === 'child') {
          const childData = existing.email
            ? await activateChildProfileByEmail(existing.email)
            : await loadAppData();
          resolvedChildName = childData.profile.child_name || resolvedChildName;
          syncedUser = {
            ...existing,
            name: childData.profile.full_name?.trim() || existing.name,
            childNickname: resolvedChildName,
          };
          setChildName(resolvedChildName);
          setDailyLimitMins(childData.profile.daily_game_limit_mins);
          void syncStoryFromSupabase();
        }
        setRememberedUser(syncedUser);
        await saveRememberedUser(syncedUser);
        if (syncedUser.parentPin) {
          setParentPin(syncedUser.parentPin);
        }
        const effectiveRole: UserRole = resolvedRole === 'parent' ? 'child' : resolvedRole;
        setRole(effectiveRole);
        await saveSession({
          role: resolvedRole,
          childName: resolvedRole === 'child' ? resolvedChildName : data.profile.child_name,
        });
        setEntryStage('mainApp');
        if (resolvedRole === 'parent') {
          setPinFlowUser(syncedUser);
          setPinModalMode(syncedUser.parentPin ? 'verify' : 'set_pin');
          setPinModalVisible(true);
        }
        setReady(true);
        return;
      }

      // First-time Google Sign-In: prompt only for missing onboarding fields.
      setPendingRole(resolvedRole);
      setGooglePrefill({ name: googleUser.name, email: googleUser.email });
      setSignInMode('google_onboarding');
      setEntryStage('signInForm');
      setReady(true);
      return;
    }

    // Restore a persisted sign-in so the entry flow is skipped on relaunch.
    const session = await loadSession();
    if (session) {
      // A saved parent session still starts as child; the PIN modal gates
      // re-entering parent mode. Wrong PIN or cancel simply stays in child.
      const effectiveRole: UserRole = session.role === 'parent' ? 'child' : session.role;
      setRole(effectiveRole);
      if (session.role === 'child' && session.childName) {
        setChildName(session.childName);
      }
      setEntryStage('mainApp');
      if (session.role === 'parent') {
        setPinFlowUser(savedRemembered);
        // No PIN yet (never set / pre-migration account): capture one instead
        // of verifying against a PIN that doesn't exist.
        setPinModalMode(savedRemembered?.parentPin ? 'verify' : 'set_pin');
        setPinModalVisible(true);
      }
    }
    setReady(true);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(init);
  }, [init]);

  // Child phone, signed in: keep in step with the guardian's phone. Pull reward
  // approvals / new rewards every few seconds, and (Android) publish today's real
  // game usage once a minute so the guardian sees it live.
  useEffect(() => {
    if (!ready || entryStage !== 'mainApp' || role !== 'child' || IS_DEMO_MODE || demoMode) return;
    const pull = () =>
      void pullRewardsFromCloud().then((lim) => {
        if (lim) setDailyLimitMins(lim);
      });
    const publish = async () => {
      if (!isNativeMonitorAvailable() || !(await hasUsagePermission())) return;
      // With the background Game Guard running it is the only uploader: two writers
      // with slightly different numbers made the guardian's total go stale.
      if (isGameGuardAvailable()) return;
      const [totalMinutes, logs] = await Promise.all([
        getTodayGameMinutes(dailyLimitMins),
        getTodayGameLogs(dailyLimitMins),
      ]);
      await uploadGameUsageToCloud({ totalMinutes, logs });
    };
    // Game guard (Android APK): push the guardian's play rules + today's allowance
    // to the on-device service that locks game apps, and explain any lock.
    let overlayAsked = false;
    const syncGuard = async () => {
      if (!isGameGuardAvailable() || !isNativeMonitorAvailable()) return;
      try {
        const data = await loadAppData();
        const policy = await pullPlayPolicy(data.profile.id);
        const usageOk = await hasUsagePermission();
        const overlayOk = await canDrawOverlays();
        if (policy.lockEnabled && usageOk && !overlayOk && !overlayAsked) {
          overlayAsked = true;
          setOverlayPromptVisible(true);
        }
        const now = new Date();
        const todayDate = isoDay(now);
        const month = await loadMonth(monthKey(now));
        const limit = data.profile.daily_game_limit_mins ?? dailyLimitMins;
        const used = usageOk ? await getTodayGameMinutes(limit) : 0;
        if (usageOk) await settleRealPlayAgainstBank(used, Boolean(getTimerSnapshot().gameTime));
        const bankNow = usageOk ? (await loadAppData()).profile.unlocked_playtime_mins ?? 0 : data.profile.unlocked_playtime_mins ?? 0;
        const session = getTimerSnapshot().gameTime;
        await applyGuard({
          policy,
          bankMins: Math.floor(bankNow),
          dailyLimitMins: limit,
          usedTodayMins: used,
          sessionUntilMs: session && session.endTimeMs > Date.now() ? session.endTimeMs : 0,
          checkedInDate: month.days.includes(todayDate) ? todayDate : '',
          todayDate,
          trackingOk: usageOk,
          cloud:
            process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
              ? {
                  url: process.env.EXPO_PUBLIC_SUPABASE_URL,
                  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
                  profileId: data.profile.id,
                }
              : undefined,
        });
      } catch {
        // best-effort
      }
    };
    const explainLock = async () => {
      const reason = await consumeGuardLockReason();
      if (!reason) return;
      const policy = await loadPlayPolicy((await loadAppData()).profile.id);
      const messages: Record<GuardLockReason, [string, string]> = {
        TIME_UP: ['GAME TIME IS UP', 'You have used all your game time for today. Finish more quests to earn more, hero!'],
        OUTSIDE_HOURS: [
          'NOT PLAY TIME',
          `Games are open from ${formatMinuteOfDay(policy.startMin)} to ${formatMinuteOfDay(policy.endMin)}. Come back then!`,
        ],
        NO_CHECKIN: ['CHECK IN FIRST', 'Do your daily check-in on the dashboard to unlock games today.'],
      };
      const [title, message] = messages[reason];
      lockNotice(title, message, 'info');
    };
    pull();
    void publish();
    void syncGuard();
    void explainLock();
    const pullTimer = setInterval(() => {
      pull();
      void syncGuard();
    }, 8000);
    const publishTimer = setInterval(() => void publish(), 60000);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        pull();
        void publish();
        void syncGuard();
        void explainLock();
      }
    });
    return () => {
      clearInterval(pullTimer);
      clearInterval(publishTimer);
      appSub.remove();
    };
  }, [ready, entryStage, role, demoMode, dailyLimitMins, lockNotice]);

  /**
   * Persist a freshly set parent PIN: profile.parent_pin + RememberedUser +
   * account registry, then switch straight into Parent Mode.
   */
  const applyNewParentPin = useCallback(
    async (pin: string, user: RememberedUser | null) => {
      // Switch role synchronously before the async persistence so the Child
      // dashboard never flashes between the PIN gate and Parent Mode.
      setParentPin(pin);
      setRole('parent');
      setEntryStage('mainApp');
      await updateProfile({ parent_pin: pin });
      if (user) {
        const updated: RememberedUser = { ...user, parentPin: pin, profileComplete: true };
        setRememberedUser(updated);
        await saveRememberedUser(updated);
        await saveAccountRecord(updated);
      }
    },
    [],
  );

  /** Guardian changed their PIN in Settings: keep the PIN gate in step. */
  const persistChangedParentPin = useCallback(async (pin: string) => {
    setParentPin(pin);
    const user = rememberedUser ?? (await loadRememberedUser());
    if (user) {
      const updated: RememberedUser = { ...user, parentPin: pin };
      setRememberedUser(updated);
      await saveRememberedUser(updated);
      await saveAccountRecord(updated);
    }
  }, [rememberedUser]);

  // Supabase password-recovery is now fully in-app: the FORGOT PIN button in
  // RolePinModal sends/verifies a 6-digit Gmail OTP and captures the new PIN
  // without leaving the app, so no deep-link listener is needed here.

  const completeSignIn = useCallback(
    async (payload: Omit<RememberedUser, 'updatedAt'>) => {
      const nextName = payload.name.trim() || 'Hero';
      const cleanEmail = payload.email.trim().toLowerCase();
      let remembered: RememberedUser = {
        ...payload,
        name: nextName,
        email: cleanEmail,
        updatedAt: new Date().toISOString(),
      };

      const isNewOnboarding = signInMode === 'new' || signInMode === 'google_onboarding';
      let displayChildName = remembered.childNickname?.trim() || nextName;

      if (remembered.role === 'child') {
        if (cleanEmail) {
          const childData = await activateChildProfileByEmail(cleanEmail, displayChildName, {
            fullName: remembered.name,
            age: remembered.age,
            overwriteNickname: isNewOnboarding,
          });
          displayChildName = childData.profile.child_name || displayChildName;
          remembered = {
            ...remembered,
            id: childData.profile.id,
            name: childData.profile.full_name?.trim() || remembered.name,
            childNickname: displayChildName,
            age: childData.profile.age ?? remembered.age,
          };
          setChildName(displayChildName);
          setDailyLimitMins(childData.profile.daily_game_limit_mins);
          void syncStoryFromSupabase();
        } else {
          setChildName(displayChildName);
          await updateProfile({ child_name: displayChildName });
        }
        const savedRecord = await saveAccountRecord(remembered);
        setRememberedUser(savedRecord);
        await saveRememberedUser(savedRecord);
        setRole('child');
        setEntryStage('mainApp');
        if (isNativeMonitorAvailable() && !IS_DEMO_MODE && !demoMode) {
          void hasUsagePermission().then((granted) => {
            if (!granted) setUsagePromptVisible(true);
          });
        }
      } else {
        const savedRecord = await saveAccountRecord(remembered);
        remembered = savedRecord;
        setRememberedUser(savedRecord);
        await saveRememberedUser(savedRecord);
        setPinFlowUser(remembered);
        if (remembered.profileComplete && signInMode !== 'choose') {
          if (remembered.parentPin) {
            setParentPin(remembered.parentPin);
            setPinModalMode('verify');
            setRole('parent');
            setEntryStage('mainApp');
          } else {
            setPinModalMode('set_pin');
            setPinModalVisible(true);
            setRole('parent');
            setEntryStage('mainApp');
          }
        } else {
          // Returning guardian session: require PIN gate before entering Guardian Mode.
          // A brand-new guardian has no PIN yet, so ask them to set one instead of
          // verifying against a PIN that doesn't exist.
          if (remembered.parentPin) {
            setParentPin(remembered.parentPin);
            setPinModalMode('verify');
          } else {
            setPinModalMode('set_pin');
          }
          setRole('child');
          setEntryStage('mainApp');
          setPinModalVisible(true);
        }
      }
      await saveSession({ role: remembered.role, childName: remembered.role === 'child' ? displayChildName : childName });
    },
    [childName, demoMode, signInMode],
  );

  // Stable callbacks so re-renders (e.g. init finishing mid-splash) never
  // restart the splash timer or retrigger the entry screens' effects.
  const handleSplashFinished = useCallback(() => setEntryStage('roleSelection'), []);

  const handleSelectRole = useCallback(
    async (selectedRole: UserRole) => {
      setPendingRole(selectedRole);
      const saved = rememberedUser ?? (await loadRememberedUser());
      // Only offer "continue as …" for the same role: choosing Child must
      // never suggest the parent's saved account (and rename the child).
      if (saved && saved.role === selectedRole) {
        setRememberedUser(saved);
        setEntryStage('quickConfirm');
      } else {
        setSignInMode('choose');
        setGooglePrefill({ name: '', email: '' });
        setEntryStage('signInForm');
      }
    },
    [rememberedUser],
  );

  const confirmRememberedUser = useCallback(() => {
    if (!rememberedUser) {
      setSignInMode('choose');
      setEntryStage('signInForm');
      return;
    }
    if (rememberedUser.role === 'parent') {
      if (rememberedUser.parentPin) {
        setParentPin(rememberedUser.parentPin);
        setPinModalMode('verify');
      } else {
        // Returning parent who never set a PIN: capture one instead of gating
        // against a PIN that doesn't exist.
        setPinModalMode('set_pin');
      }
      setPinFlowUser(rememberedUser);
      setRole('child');
      setEntryStage('mainApp');
      setPinModalVisible(true);
      return;
    }
    completeSignIn(rememberedUser);
  }, [rememberedUser, completeSignIn]);

  const switchRememberedAccount = useCallback(() => {
    setRememberedUser(null);
    setPairedChildren([]);
    setSelectedChildId(null);
    void clearRememberedUser();
    void clearSession();
    void clearLocalUserDataOnLogout();
    void signOutSupabaseSession();
    setSignInMode('existing');
    setGooglePrefill({ name: '', email: '' });
    setEntryStage('signInForm');
  }, []);

  const handleSignInBack = useCallback(() => setEntryStage('roleSelection'), []);

  /** Open the sample account for `target` role. No sign-in, no PIN, nothing persisted. */
  const handleTryDemo = useCallback(async (target: UserRole) => {
    await enterDemo();
    setDemoMode(true);
    setChildName(DEMO_HERO_NAME);
    setParentPin('1234');
    setDailyLimitMins(60);
    setChildTab('dashboard');
    setParentTab('dashboard');
    setDemoEpoch((n) => n + 1);
    setRole(target);
    setEntryStage('mainApp');
  }, []);

  const resetDemoSession = useCallback(async () => {
    await resetDemo();
    setChildTab('dashboard');
    setParentTab('dashboard');
    setDemoEpoch((n) => n + 1);
  }, []);

  const logOut = useCallback(() => {
    if (IS_DEMO_MODE) {
      // Demo build has no sign-in: the button just flips between the sample child and parent views.
      setRole((r) => (r === 'child' ? 'parent' : 'child'));
      setChildTab('dashboard');
      setParentTab('dashboard');
      setDemoEpoch((n) => n + 1);
      return;
    }
    if (demoMode) {
      // Leaving the sample: restore the real state; the real session and cloud login stay untouched.
      void leaveDemo();
      setDemoMode(false);
      setRole('child');
      setChildTab('dashboard');
      setParentTab('dashboard');
      setPairedChildren([]);
      setSelectedChildId(null);
      setEntryStage('roleSelection');
      void loadAppData().then((data) => {
        setChildName(data.profile.child_name);
        setParentPin(data.profile.parent_pin);
        setDailyLimitMins(data.profile.daily_game_limit_mins);
      });
      return;
    }
    setRememberedUser(null);
    setPairedChildren([]);
    setSelectedChildId(null);
    void clearSession();
    void clearRememberedUser();
    void clearLocalUserDataOnLogout();
    void signOutSupabaseSession();
    setRole('child');
    setChildTab('dashboard');
    setParentTab('dashboard');
    setEntryStage('roleSelection');
  }, [demoMode]);

  const enterParentMode = useCallback(async () => {
    // Switch role synchronously before awaiting cloud sync so Child UI never flashes.
    setRole('parent');
    // Pull the latest cloud state (Child Mode may have run on another device).
    const data = await syncFromSupabase();
    setChildName(data.profile.child_name);
    // Keep the PIN that just unlocked Guardian mode (the signed-in guardian's
    // account). The synced profile's PIN can belong to an older login, and
    // overwriting it made "Change PIN" reject the correct current PIN.
    const remembered = await loadRememberedUser();
    setParentPin(
      remembered?.role === 'parent' && remembered.parentPin ? remembered.parentPin : data.profile.parent_pin,
    );
    setDailyLimitMins(data.profile.daily_game_limit_mins);
  }, []);


  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  })();

  if (!ready) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas, justifyContent: 'center', alignItems: 'center' }}>
        <StatusBar style={theme.statusBar} />
        <Text style={[hudTitleText, { color: theme.success }]}>LOADING MAINQUEST...</Text>
      </SafeAreaView>
    );
  }

  // ---- Entry flow (splash → role selection → [Hi, Name confirm] → sign-in form) ----
  if (entryStage === 'splash') {
    return <LogoSplashScreen onFinished={handleSplashFinished} />;
  }
  if (entryStage === 'roleSelection') {
    return <RoleSelectionScreen onSelectRole={handleSelectRole} onTryDemo={handleTryDemo} />;
  }
  if (entryStage === 'quickConfirm' && rememberedUser) {
    return (
      <QuickReauthScreen
        role={pendingRole}
        rememberedUser={rememberedUser}
        onConfirm={confirmRememberedUser}
        onSwitchAccount={switchRememberedAccount}
        onBack={handleSignInBack}
      />
    );
  }
  if (entryStage === 'signInForm') {
    return (
      <SignInFormScreen
        role={pendingRole}
        initialMode={signInMode}
        prefillName={googlePrefill.name}
        prefillEmail={googlePrefill.email}
        onBack={handleSignInBack}
        onSubmit={completeSignIn}
      />
    );
  }

  // Show the outside entry backdrop (RoleSelectionScreen) behind the Parent PIN
  // gate rather than exposing the Child dashboard while verifying.
  if (pinModalVisible) {
    const isSetPin = pinModalMode === 'set_pin';
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bgTop }}>
        <StatusBar style={theme.statusBar} />
        <RoleSelectionScreen onSelectRole={handleSelectRole} />
        <RolePinModal
          visible
          expectedPin={parentPin}
          mode={pinModalMode}
          parentEmail={pinFlowUser?.email}
          title={isSetPin ? 'SET YOUR 4-DIGIT GUARDIAN PIN' : 'GUARDIAN AUTHORIZATION'}
          prompt={isSetPin ? 'ENTER A NEW 4-DIGIT PIN' : 'ENTER 4-DIGIT GUARDIAN PIN'}
          onCancel={() => {
            setPinModalVisible(false);
            if (isSetPin) {
              // Canceling first-time setup: stay signed in as child mode for now.
              setPinModalMode('verify');
              setRole('child');
            } else {
              logOut();
            }
          }}
          onSuccess={(pin?: string) => {
            setPinModalVisible(false);
            setPinModalMode('verify');
            if (isSetPin && pin) {
              void applyNewParentPin(pin, pinFlowUser);
              return;
            }
            void enterParentMode();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bgTop }}>
      <StatusBar style={theme.statusBar} />
      <HudScreen>
      {/* iOS has no window resize on keyboard open; Android's adjustResize already handles it. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Top HUD header — slim single-line bar */}
      <View
        style={{
          backgroundColor: theme.navBg,
          borderBottomWidth: 2,
          borderBottomColor: theme.border,
          paddingHorizontal: theme.spacing.md,
          paddingTop: theme.spacing.sm,
          paddingBottom: theme.spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'column', flex: 1, marginRight: theme.spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <PixelIcon name={role === 'child' ? 'pixel_monster' : 'sword'} size={18} style={{ marginRight: theme.spacing.sm }} />
              {/* Child Mode keeps the header to one line: the resource bar sits below it. */}
              <Text
                style={[hudTitleText, { flexShrink: 1 }, role === 'child' ? { fontSize: 16, lineHeight: 24, textTransform: 'none' } : null]}
                numberOfLines={role === 'child' ? 1 : 2}
              >
                {role === 'child' ? `${greeting}, ${displayName(childName)}` : 'GUARDIAN COMMAND CENTER'}
              </Text>
            </View>
            {demoMode ? (
              <Text
                style={{ fontFamily: fonts.px, fontSize: 11, color: theme.diamond, marginTop: 1, marginLeft: 18 + theme.spacing.xs }}
                numberOfLines={1}
              >
                DEMO · SAMPLE DATA
              </Text>
            ) : null}
            {role === 'parent' && !demoMode ? (
              <Text
                style={{ fontFamily: fonts.px, fontSize: 11, color: theme.textMuted, marginTop: 1, marginLeft: 18 + theme.spacing.xs }}
                numberOfLines={1}
              >
                Discipline today, freedom tomorrow.
              </Text>
            ) : null}
          </View>
        </View>
        {/* Per-child switcher: on Guardian Dash, Summary and Reward — the screens
            whose data re-scopes by child. GUIDES / SETTINGS stay independent
            of the switcher. Chips match the Child Mode resource
            bar (same size, colors, theme). */}
        {role === 'parent' && ['dashboard', 'summary', 'reward'].includes(parentTab) && pairedChildren.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityRole="tablist"
            style={{ marginTop: theme.spacing.xs, flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            {pairedChildren.map((child) => {
              const active = child.childId === selectedChildId;
              return (
                <Pressable
                  key={child.childId}
                  onPress={() => setSelectedChildId(child.childId)}
                  accessibilityRole="tab"
                  accessibilityLabel={`Switch to ${child.nickname}`}
                  accessibilityState={{ selected: active }}
                  hitSlop={6}
                  style={({ pressed }) => ({
                    minHeight: 36,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingHorizontal: 10,
                    borderRadius: 8,
                    borderWidth: 1,
                    // Same recipe as the Child resource chips: slot surface,
                    // soft border; the selected child gets the accent fill.
                    borderColor: active ? theme.primaryEdge : theme.border,
                    backgroundColor: active ? theme.primary : theme.slot,
                    transform: [{ translateY: pressed ? 1 : 0 }],
                  })}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      backgroundColor: active ? theme.primaryInk : theme.diamond,
                    }}
                  />
                  <Text
                    style={{
                      fontFamily: fonts.px,
                      fontSize: 14,
                      color: active ? theme.primaryInk : theme.textPrimary,
                    }}
                    numberOfLines={1}
                  >
                    {displayName(child.nickname)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        {/* Streak / coins / game time, visible on every Child Mode tab */}
        {role === 'child' ? (
          <ChildResourceBar
            onOpenTimer={() => setChildTab('timer')}
            onOpenReward={() => setChildTab('reward')}
          />
        ) : null}
      </View>

      {/* Screens */}
      <View key={`screens-${demoEpoch}`} style={{ flex: 1 }}>
        {/* Translucent pixel-art backdrop: village for Child tabs, island castle for Guardian tabs */}
        {(role === 'child' && childTab !== 'story') || role === 'parent' ? (
          <Image
            source={role === 'parent' ? PARENT_BG : DASHBOARD_BG}
            resizeMode="cover"
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              opacity: role === 'parent' ? 0.16 : 0.34,
            }}
          />
        ) : null}
        {role === 'child' ? (
          childTab === 'dashboard' ? (
            <ChildQuestScreen
              childName={childName}
              dailyLimitMins={dailyLimitMins}
              avatarVariant={avatarConfig.variant}
              avatarConfig={avatarConfig}
              onNavigateToTimer={() => setChildTab('timer')}
              initialFocusQuestId={focusQuestId}
              onFocusQuestHandled={() => setFocusQuestId(null)}
            />
          ) : childTab === 'timer' ? (
            <ChildQuestScreen childName={childName} dailyLimitMins={dailyLimitMins} view="timer" />
          ) : childTab === 'story' ? (
            <StoryNavigator
              onNavVisibilityChange={setStoryNavVisible}
              avatarVariant={avatarConfig.variant === 'girl' ? 'female' : 'male'}
              avatarConfig={avatarConfig}
            />
          ) : childTab === 'reward' ? (
            <ChildRewardStoreScreen />
          ) : childTab === 'logs' ? (
            <ChildLogsScreen
              onGoToQuests={(questId) => {
                setFocusQuestId(questId ?? null);
                setChildTab('dashboard');
              }}
            />
          ) : (
            <ChildSettingsScreen childName={childName} onLogOut={logOut} onResetDemo={demoMode ? () => void resetDemoSession() : undefined} activeThemeId={activeThemeId} onThemeChange={onThemeChange} avatarConfig={avatarConfig} onSelectAvatar={selectAvatar} onGoToDashboard={() => setChildTab('dashboard')} onGoToStory={() => setChildTab('story')} onChildNameChange={(next) => { setChildName(next); setRememberedUser((prev) => (prev ? { ...prev, childNickname: next } : prev)); }} />
          )
        ) : (
          <ParentDashboardScreen
            dailyLimitMins={dailyLimitMins}
            childName={childName}
            activeSection={parentTab}
            onLogOut={logOut}
            onResetDemo={demoMode ? () => void resetDemoSession() : undefined}
            onDailyLimitChange={setDailyLimitMins}
            activeThemeId={activeThemeId}
            onThemeChange={onThemeChange}
            onParentPinChange={(pin) => void persistChangedParentPin(pin)}
            currentParentPin={parentPin}
            selectedChildId={selectedChildId}
            onSelectChild={setSelectedChildId}
            onPairedChildrenChange={handlePairedChildrenChange}
            onNavigate={(tab) => setParentTab(tab as ParentTab)}
          />
        )}

        {/* Floating homework-mentor button (Child Mode) */}
        {role === 'child' && ['dashboard', 'story', 'timer'].includes(childTab) ? <ChildQuickActions /> : null}
      </View>

      {/* Bottom HUD navigation — hidden while inside a STORY map for a focused full-screen view */}
      {!(role === 'child' && childTab === 'story' && !storyNavVisible) ? (
        <HudNav
          items={
            role === 'child'
              ? [
                  { key: 'dashboard', label: 'DASH', icon: (c) => <Ionicons name="grid" size={22} color={c} /> },
                  { key: 'timer', label: 'TIMER', icon: (c) => <Ionicons name="timer" size={22} color={c} /> },
                  { key: 'story', label: 'STORY', icon: (c) => <Ionicons name="book" size={22} color={c} /> },
                  { key: 'reward', label: 'REWARD', icon: (c) => <Ionicons name="star" size={22} color={c} /> },
                  { key: 'logs', label: 'LOGS', icon: (c) => <Ionicons name="list" size={22} color={c} /> },
                  { key: 'settings', label: 'SETTING', icon: (c) => <Ionicons name="settings" size={22} color={c} /> },
                ]
              : [
                  { key: 'dashboard', label: 'DASH', icon: (c) => <Ionicons name="grid" size={22} color={c} /> },
                  { key: 'summary', label: 'SUM', icon: (c) => <Ionicons name="list" size={22} color={c} /> },
                  { key: 'reward', label: 'REWARD', icon: (c) => <Ionicons name="star" size={22} color={c} /> },
                  { key: 'guides', label: 'GUIDES', icon: (c) => <Ionicons name="book" size={22} color={c} /> },
                  { key: 'settings', label: 'SETTING', icon: (c) => <Ionicons name="settings" size={22} color={c} /> },
                ]
          }
          active={role === 'child' ? childTab : parentTab}
          onChange={(k) => {
            if (role === 'child') setChildTab(k as ChildTab);
            else setParentTab(k as ParentTab);
          }}
        />
      ) : null}
      </KeyboardAvoidingView>
      <PixelConfirmModal
        visible={usagePromptVisible}
        title="ALLOW GAME TRACKING?"
        message="Allow MainQuest to track daily game usage so earned playtime stays accurate. Tapping ALLOW takes you straight to MainQuest's Usage Access switch — just turn it ON and return to the app."
        confirmLabel="ALLOW"
        cancelLabel="LATER"
        onConfirm={() => {
          setUsagePromptVisible(false);
          void openUsageAccessSettings();
        }}
        onCancel={() => setUsagePromptVisible(false)}
      />
      <PixelConfirmModal
        visible={overlayPromptVisible}
        title="ALLOW GAME LOCK?"
        message="Your guardian turned on Game Lock. Allow MainQuest to show over other apps so it can bring you back here when game time is up. Tap ALLOW, switch it ON, then return to the app."
        confirmLabel="ALLOW"
        cancelLabel="LATER"
        onConfirm={() => {
          setOverlayPromptVisible(false);
          void openOverlaySettings();
        }}
        onCancel={() => setOverlayPromptVisible(false)}
      />
      {lockNoticeElement}
      </HudScreen>
    </SafeAreaView>
  );
}
