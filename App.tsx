import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, SafeAreaView, Text, View } from 'react-native';
import { RolePinModal } from './src/components/RolePinModal';
import { PixelButton, hudLabelText, hudTitleText } from './src/components/PixelCard';
import { PixelDarkTheme } from './src/theme/pixelDarkTheme';
import { UserRole } from './src/types/database';
import { loadAppData, syncFromSupabase } from './src/services/storageService';
import { ChildQuestScreen } from './src/screens/ChildQuestScreen';
import { TextbookNpcScreen } from './src/screens/TextbookNpcScreen';
import { ParentDashboardScreen } from './src/screens/ParentDashboardScreen';
import { LogoSplashScreen } from './src/screens/LogoSplashScreen';
import { RoleSelectionScreen } from './src/screens/RoleSelectionScreen';
import { SignInFormScreen } from './src/screens/SignInFormScreen';

const theme = PixelDarkTheme;

type ChildTab = 'quests' | 'npc';
type EntryStage = 'splash' | 'roleSelection' | 'signInForm' | 'mainApp';

export default function App() {
  const [entryStage, setEntryStage] = useState<EntryStage>('splash');
  const [pendingRole, setPendingRole] = useState<UserRole>('child');
  const [role, setRole] = useState<UserRole>('child');
  const [childName, setChildName] = useState('Little Bro');
  const [parentPin, setParentPin] = useState('1234');
  const [dailyLimitMins, setDailyLimitMins] = useState(60);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [childTab, setChildTab] = useState<ChildTab>('quests');
  const [ready, setReady] = useState(false);

  const init = useCallback(async () => {
    const data = await loadAppData();
    setChildName(data.profile.child_name);
    setParentPin(data.profile.parent_pin);
    setDailyLimitMins(data.profile.daily_game_limit_mins);
    setReady(true);
  }, []);

  useEffect(() => {
    init();
  }, [init]);

  const completeSignIn = (name: string) => {
    // Local-only for now — real auth comes later.
    if (pendingRole === 'child') {
      setChildName(name);
    }
    setRole(pendingRole);
    setEntryStage('mainApp');
  };

  // Stable callbacks so re-renders (e.g. init finishing mid-splash) never
  // restart the splash timer or retrigger the entry screens' effects.
  const handleSplashFinished = useCallback(() => setEntryStage('roleSelection'), []);

  const handleSelectRole = useCallback((selectedRole: UserRole) => {
    setPendingRole(selectedRole);
    setEntryStage('signInForm');
  }, []);

  const handleSignInBack = useCallback(() => setEntryStage('roleSelection'), []);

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

  // ---- 3-step entry flow (splash → role selection → sign-in form) ----
  if (entryStage === 'splash') {
    return <LogoSplashScreen onFinished={handleSplashFinished} />;
  }
  if (entryStage === 'roleSelection') {
    return <RoleSelectionScreen onSelectRole={handleSelectRole} />;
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

      {/* Top HUD header */}
      <View
        style={{
          backgroundColor: theme.colors.cardSurface,
          borderBottomWidth: 2,
          borderBottomColor: theme.colors.cardShadowBorder,
          paddingHorizontal: theme.spacing.md,
          paddingTop: Platform.OS === 'android' ? theme.spacing.lg : theme.spacing.sm,
          paddingBottom: theme.spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={hudTitleText}>
              {role === 'child' ? `${greeting}, ${childName} 👾` : 'PARENT COMMAND CENTER 🛡️'}
            </Text>
            <Text style={[hudLabelText, { color: theme.colors.textMuted }]}>
              {role === 'child' ? 'MAINQUEST: DEFEAT HOMEWORK, EARN PLAY' : 'MONITOR · REWARDS · RESEARCH'}
            </Text>
          </View>
          <View style={{ width: 130, marginLeft: theme.spacing.sm }}>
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
          childTab === 'quests' ? (
            <ChildQuestScreen childName={childName} dailyLimitMins={dailyLimitMins} />
          ) : (
            <TextbookNpcScreen />
          )
        ) : (
          <ParentDashboardScreen dailyLimitMins={dailyLimitMins} />
        )}
      </View>

      {/* Bottom pixel navigation (Child Mode only) */}
      {role === 'child' ? (
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: theme.colors.cardSurface,
            borderTopWidth: 2,
            borderTopColor: theme.colors.cardHighlightBorder,
          }}
        >
          {(
            [
              { key: 'quests', label: '⚔️ QUESTS & TIMER' },
              { key: 'npc', label: '🧙 NPC TEXTBOOK' },
            ] as { key: ChildTab; label: string }[]
          ).map((tab) => (
            <View key={tab.key} style={{ flex: 1 }}>
              <Text
                onPress={() => setChildTab(tab.key)}
                style={{
                  fontFamily: theme.typography.mono,
                  fontSize: theme.typography.hudTitle,
                  fontWeight: '700',
                  letterSpacing: 1,
                  textAlign: 'center',
                  paddingVertical: theme.spacing.md,
                  color: childTab === tab.key ? theme.colors.gold : theme.colors.textSecondary,
                  backgroundColor: childTab === tab.key ? theme.colors.slotSurface : 'transparent',
                }}
              >
                {tab.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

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
