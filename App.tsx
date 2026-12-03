import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, SafeAreaView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import {
  ChakraPetch_400Regular,
  ChakraPetch_500Medium,
  ChakraPetch_600SemiBold,
} from '@expo-google-fonts/chakra-petch';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { RolePinModal } from './src/components/RolePinModal';
import { ChildQuickActions } from './src/components/ChildQuickActions';
import { usePixelStyles, PixelButton } from './src/components/PixelCard';
import { PixelIcon, PixelIconName } from './src/components/PixelIcon';
import { HudNav, HudScreen } from './src/components/hud';
import { colors } from './src/theme/hudTheme';
import { DEFAULT_THEME_ID, THEMES, ThemeProvider, useAppTheme } from './src/theme/ThemeContext';
import { UserRole } from './src/types/database';
import {
  RememberedUser,
  clearRememberedUser,
  consumePendingOAuthRole,
  getActiveGoogleUser,
  loadAppData,
  loadRememberedUser,
  saveRememberedUser,
  signOutSupabaseSession,
  syncFromSupabase,
  updateProfile,
} from './src/services/storageService';
import { ChildQuestScreen } from './src/screens/ChildQuestScreen';
import { TextbookNpcScreen } from './src/screens/TextbookNpcScreen';
import { ChildRewardStoreScreen } from './src/screens/ChildRewardStoreScreen';
import { ChildLogsScreen } from './src/screens/ChildLogsScreen';
import { ChildSettingsScreen } from './src/screens/ChildSettingsScreen';
import { ParentDashboardScreen } from './src/screens/ParentDashboardScreen';
import { LogoSplashScreen } from './src/screens/LogoSplashScreen';
import { RoleSelectionScreen } from './src/screens/RoleSelectionScreen';
import { QuickReauthScreen } from './src/screens/QuickReauthScreen';
import { SignInFormScreen } from './src/screens/SignInFormScreen';
import { useAvatar } from './src/hooks/useAvatar';


type ChildTab = 'dashboard' | 'timer' | 'story' | 'reward' | 'logs' | 'settings';
type ParentTab = 'dashboard' | 'summary' | 'reward' | 'guides' | 'settings';
type EntryStage = 'splash' | 'roleSelection' | 'quickConfirm' | 'signInForm' | 'mainApp';

const SESSION_KEY = 'mainquest_session_v1';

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

const THEME_KEY = 'mainquest_theme_v1';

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
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontsLoaded] = useFonts({
    ChakraPetch_400Regular,
    ChakraPetch_500Medium,
    ChakraPetch_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  useEffect(() => {
    void loadThemeId().then(setThemeId);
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
  const [rememberedUser, setRememberedUser] = useState<RememberedUser | null>(null);
  const [role, setRole] = useState<UserRole>('child');
  const [childName, setChildName] = useState('Little Bro');
  const [parentPin, setParentPin] = useState('1234');
  const [dailyLimitMins, setDailyLimitMins] = useState(60);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [childTab, setChildTab] = useState<ChildTab>('dashboard');
  const [parentTab, setParentTab] = useState<ParentTab>('dashboard');
  const [ready, setReady] = useState(false);
  const { avatar, selectAvatar } = useAvatar();

  const init = useCallback(async () => {
    const data = await loadAppData();
    setChildName(data.profile.child_name);
    setParentPin(data.profile.parent_pin);
    setDailyLimitMins(data.profile.daily_game_limit_mins);

    const savedRemembered = await loadRememberedUser();
    if (savedRemembered) {
      setRememberedUser(savedRemembered);
    }

    // Complete Web OAuth redirect if returning from Google sign-in.
    const pendingOAuthRole = await consumePendingOAuthRole();
    const googleUser = await getActiveGoogleUser(pendingOAuthRole ?? 'child');
    if (googleUser) {
      const resolvedRole = pendingOAuthRole ?? googleUser.role;
      const updatedUser: RememberedUser = { ...googleUser, role: resolvedRole };
      setRememberedUser(updatedUser);
      await saveRememberedUser(updatedUser);
      setRole(resolvedRole);
      if (resolvedRole === 'child') {
        setChildName(updatedUser.name);
        await updateProfile({ child_name: updatedUser.name });
      }
      await saveSession({
        role: resolvedRole,
        childName: resolvedRole === 'child' ? updatedUser.name : data.profile.child_name,
      });
      setEntryStage('mainApp');
      setReady(true);
      return;
    }

    // Restore a persisted sign-in so the entry flow is skipped on relaunch.
    const session = await loadSession();
    if (session) {
      setRole(session.role);
      if (session.role === 'child' && session.childName) {
        setChildName(session.childName);
      }
      setEntryStage('mainApp');
    }
    setReady(true);
  }, []);

  useEffect(() => {
    init();
  }, [init]);

  const completeSignIn = useCallback(
    (name: string, email: string, provider: 'google' | 'local') => {
      const nextName = name.trim() || 'Hero';
      const remembered: RememberedUser = {
        name: nextName,
        email: email.trim(),
        role: pendingRole,
        provider,
        updatedAt: new Date().toISOString(),
      };
      setRememberedUser(remembered);
      void saveRememberedUser(remembered);

      if (pendingRole === 'child') {
        setChildName(nextName);
        void updateProfile({ child_name: nextName });
      }
      setRole(pendingRole);
      setEntryStage('mainApp');
      void saveSession({ role: pendingRole, childName: pendingRole === 'child' ? nextName : childName });
    },
    [pendingRole, childName],
  );

  // Stable callbacks so re-renders (e.g. init finishing mid-splash) never
  // restart the splash timer or retrigger the entry screens' effects.
  const handleSplashFinished = useCallback(() => setEntryStage('roleSelection'), []);

  const handleSelectRole = useCallback(
    async (selectedRole: UserRole) => {
      setPendingRole(selectedRole);
      const saved = rememberedUser ?? (await loadRememberedUser());
      if (saved) {
        setRememberedUser(saved);
        setEntryStage('quickConfirm');
      } else {
        setEntryStage('signInForm');
      }
    },
    [rememberedUser],
  );

  const confirmRememberedUser = useCallback(() => {
    if (!rememberedUser) {
      setEntryStage('signInForm');
      return;
    }
    completeSignIn(rememberedUser.name, rememberedUser.email, rememberedUser.provider);
  }, [rememberedUser, completeSignIn]);

  const switchRememberedAccount = useCallback(() => {
    setRememberedUser(null);
    void clearRememberedUser();
    void signOutSupabaseSession();
    setEntryStage('signInForm');
  }, []);

  const handleSignInBack = useCallback(() => setEntryStage('roleSelection'), []);

  const logOut = useCallback(() => {
    void clearSession();
    void signOutSupabaseSession();
    setRole('child');
    setChildTab('dashboard');
    setParentTab('dashboard');
    setEntryStage('roleSelection');
  }, []);

  const enterParentMode = useCallback(async () => {
    // Pull the latest cloud state (Child Mode may have run on another device).
    const data = await syncFromSupabase();
    setChildName(data.profile.child_name);
    setParentPin(data.profile.parent_pin);
    setDailyLimitMins(data.profile.daily_game_limit_mins);
    setRole('parent');
  }, []);

  const toggleRole = () => {
    if (role === 'child') {
      setPinModalVisible(true);
    } else {
      setRole('child');
    }
  };

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  })();

  if (!ready) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas, justifyContent: 'center', alignItems: 'center' }}>
        <StatusBar style="light" />
        <Text style={[hudTitleText, { color: theme.colors.emerald }]}>LOADING MAINQUEST...</Text>
      </SafeAreaView>
    );
  }

  // ---- Entry flow (splash → role selection → [Hi, Name confirm] → sign-in form) ----
  if (entryStage === 'splash') {
    return <LogoSplashScreen onFinished={handleSplashFinished} />;
  }
  if (entryStage === 'roleSelection') {
    return <RoleSelectionScreen onSelectRole={handleSelectRole} />;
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
        onBack={handleSignInBack}
        onSubmit={completeSignIn}
      />
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <StatusBar style="light" />
      <HudScreen>
      {/* Top HUD header — slim single-line bar */}
      <View
        style={{
          backgroundColor: colors.panelDeep,
          borderBottomWidth: 2,
          borderBottomColor: colors.border,
          paddingHorizontal: theme.spacing.md,
          paddingTop: Platform.OS === 'android' ? theme.spacing.lg : theme.spacing.xs,
          paddingBottom: theme.spacing.xs,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <PixelIcon name={role === 'child' ? 'pixel_monster' : 'sword'} size={18} style={{ marginRight: theme.spacing.xs }} />
            <Text style={hudTitleText} numberOfLines={1}>
              {role === 'child' ? `${greeting}, ${childName}` : 'PARENT COMMAND CENTER'}
            </Text>
          </View>
          <View style={{ width: 110, marginLeft: theme.spacing.sm }}>
            <PixelButton
              icon="shield"
              label={role === 'child' ? 'PARENT' : 'CHILD'}
              onPress={toggleRole}
              color={role === 'child' ? theme.colors.enchanted : theme.colors.emerald}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
      </View>

      {/* Screens */}
      <View style={{ flex: 1 }}>
        {role === 'child' ? (
          childTab === 'dashboard' ? (
            <ChildQuestScreen
              childName={childName}
              dailyLimitMins={dailyLimitMins}
              avatarVariant={avatar}
              onNavigateToTimer={() => setChildTab('timer')}
              onNavigateToReward={() => setChildTab('reward')}
            />
          ) : childTab === 'timer' ? (
            <ChildQuestScreen childName={childName} dailyLimitMins={dailyLimitMins} view="timer" />
          ) : childTab === 'story' ? (
            <TextbookNpcScreen />
          ) : childTab === 'reward' ? (
            <ChildRewardStoreScreen />
          ) : childTab === 'logs' ? (
            <ChildLogsScreen onGoToQuests={() => setChildTab('dashboard')} />
          ) : (
            <ChildSettingsScreen childName={childName} onLogOut={logOut} activeThemeId={activeThemeId} onThemeChange={onThemeChange} avatarVariant={avatar} onSelectAvatar={selectAvatar} />
          )
        ) : (
          <ParentDashboardScreen
            dailyLimitMins={dailyLimitMins}
            childName={childName}
            activeSection={parentTab}
            onLogOut={logOut}
          />
        )}

        {/* Floating Mentor quick action (Child Mode) */}
        {/* Floating quick action (Child Mode): homework mentor chatbot.
            Timer lives in the nav bar's TIMER tab, so no floating timer. */}
        {role === 'child' ? <ChildQuickActions /> : null}
      </View>

      {/* Bottom HUD navigation — Feather-style icons, game-sized targets */}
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
      </HudScreen>

      {/* Parent PIN gate */}
      <RolePinModal
        visible={pinModalVisible}
        expectedPin={parentPin}
        onCancel={() => setPinModalVisible(false)}
        onSuccess={() => {
          setPinModalVisible(false);
          void enterParentMode();
        }}
      />
    </SafeAreaView>
  );
}
