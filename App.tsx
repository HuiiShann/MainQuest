import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, SafeAreaView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RolePinModal } from './src/components/RolePinModal';
import { ChildQuickActions } from './src/components/ChildQuickActions';
import { PixelButton, hudTitleText } from './src/components/PixelCard';
import { PixelDarkTheme } from './src/theme/pixelDarkTheme';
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
import { ChildQuestScreen, ChildQuestHandle } from './src/screens/ChildQuestScreen';
import { TextbookNpcScreen } from './src/screens/TextbookNpcScreen';
import { ChildRewardStoreScreen } from './src/screens/ChildRewardStoreScreen';
import { ChildLogsScreen } from './src/screens/ChildLogsScreen';
import { ChildSettingsScreen } from './src/screens/ChildSettingsScreen';
import { ParentDashboardScreen } from './src/screens/ParentDashboardScreen';
import { LogoSplashScreen } from './src/screens/LogoSplashScreen';
import { RoleSelectionScreen } from './src/screens/RoleSelectionScreen';
import { QuickReauthScreen } from './src/screens/QuickReauthScreen';
import { SignInFormScreen } from './src/screens/SignInFormScreen';

const theme = PixelDarkTheme;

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

export default function App() {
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
  const questRef = useRef<ChildQuestHandle>(null);
  const [ready, setReady] = useState(false);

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
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas }}>
      <StatusBar style="light" />

      {/* Top HUD header — slim single-line bar */}
      <View
        style={{
          backgroundColor: theme.colors.cardSurface,
          borderBottomWidth: 2,
          borderBottomColor: theme.colors.outline,
          paddingHorizontal: theme.spacing.md,
          paddingTop: Platform.OS === 'android' ? theme.spacing.lg : theme.spacing.xs,
          paddingBottom: theme.spacing.xs,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={hudTitleText} numberOfLines={1}>
            {role === 'child' ? `${greeting}, ${childName} 👾` : 'PARENT COMMAND CENTER 🛡️'}
          </Text>
          <View style={{ width: 110, marginLeft: theme.spacing.sm }}>
            <PixelButton
              label={role === 'child' ? '🛡️ PARENT' : '👾 CHILD'}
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
              ref={questRef}
              childName={childName}
              dailyLimitMins={dailyLimitMins}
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
            <ChildSettingsScreen childName={childName} onLogOut={logOut} />
          )
        ) : (
          <ParentDashboardScreen
            dailyLimitMins={dailyLimitMins}
            childName={childName}
            activeSection={parentTab}
            onLogOut={logOut}
          />
        )}

        {/* Floating quick actions (Child Mode): ask mentor + timer */}
        {role === 'child' ? (
          <ChildQuickActions onOpenTimer={() => questRef.current?.openShieldChooser()} />
        ) : null}
      </View>

      {/* Bottom pixel navigation — 5 tabs per role, game-sized touch targets */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: theme.colors.cardSurface,
          borderTopWidth: 2,
          borderTopColor: theme.colors.outline,
          paddingBottom: theme.spacing.xs,
        }}
      >
        {(role === 'child'
          ? [
              { key: 'dashboard', label: '🏠\nDASH' },
              { key: 'timer', label: '⏱\nTIMER' },
              { key: 'story', label: '🗺️\nSTORY' },
              { key: 'reward', label: '🎁\nREWARD' },
              { key: 'logs', label: '📜\nLOGS' },
              { key: 'settings', label: '⚙️\nMENU' },
            ]
          : [
              { key: 'dashboard', label: '🏠\nDASH' },
              { key: 'summary', label: '📊\nSUM' },
              { key: 'reward', label: '🎁\nREWARD' },
              { key: 'guides', label: '📚\nGUIDES' },
              { key: 'settings', label: '⚙️\nMENU' },
            ]
        ).map((tab) => {
          const activeTab = role === 'child' ? childTab : parentTab;
          const isActive = activeTab === tab.key;
          return (
            <View
              key={tab.key}
              style={{
                flex: 1,
                borderTopWidth: 2,
                borderTopColor: isActive ? theme.colors.gold : 'transparent',
              }}
            >
              <Text
                onPress={() =>
                  role === 'child'
                    ? setChildTab(tab.key as ChildTab)
                    : setParentTab(tab.key as ParentTab)
                }
                style={{
                  fontFamily: theme.typography.mono,
                  fontSize: theme.typography.hudLabel,
                  fontWeight: '700',
                  letterSpacing: 1,
                  textAlign: 'center',
                  paddingTop: theme.spacing.sm,
                  paddingBottom: theme.spacing.sm,
                  color: isActive ? theme.colors.gold : theme.colors.textSecondary,
                  lineHeight: 17,
                }}
              >
                {tab.label}
              </Text>
            </View>
          );
        })}
      </View>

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
