import React, { useState } from 'react';
import { Alert, Platform, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot } from '../components/PixelCard';
import { AppTheme } from '../theme/pixelDarkTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { UserRole } from '../types/database';
import { signInWithGoogleOAuth } from '../services/storageService';


interface SignInFormScreenProps {
  role: UserRole;
  onBack: () => void;
  onSubmit: (name: string, email: string, provider: 'google' | 'local') => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const slotInputStyle = (theme: AppTheme) => ({
  backgroundColor: theme.colors.slotSurface,
  borderWidth: 2,
  borderTopColor: theme.colors.slotShadowBorder,
  borderLeftColor: theme.colors.slotShadowBorder,
  borderBottomColor: theme.colors.slotHighlightBorder,
  borderRightColor: theme.colors.slotHighlightBorder,
  color: theme.colors.textPrimary,
  padding: theme.spacing.sm,
  marginBottom: theme.spacing.sm,
});

/**
 * Entry step 3: simple profile form (Name, Age for Child, Gmail).
 * Purely local state — no backend/auth calls yet.
 */
export function SignInFormScreen({ role, onBack, onSubmit }: SignInFormScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText, bodyText, captionText } = usePixelStyles();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gmail, setGmail] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  const isChild = role === 'child';

  const notify = (title: string, message: string) => {
    setStatusError(message);
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setStatusError('');
    try {
      const res = await signInWithGoogleOAuth(role);
      if (!res.ok) {
        notify('GOOGLE SIGN-IN', res.reason);
        return;
      }
      if (!res.redirecting) {
        onSubmit(res.user.name, res.user.email, 'google');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const submit = () => {
    setStatusError('');
    const trimmedName = name.trim();
    const trimmedGmail = gmail.trim();
    if (!trimmedName) {
      notify('INPUT NEEDED', 'Enter your name to continue.');
      return;
    }
    if (isChild) {
      const parsedAge = parseInt(age, 10);
      if (!age.trim() || Number.isNaN(parsedAge) || parsedAge < 3 || parsedAge > 19) {
        notify('INVALID AGE', 'Enter an age between 3 and 19.');
        return;
      }
    }
    if (!EMAIL_RE.test(trimmedGmail)) {
      notify('INVALID EMAIL', 'Enter a valid email address (e.g. hero@gmail.com).');
      return;
    }
    onSubmit(trimmedName, trimmedGmail, 'local');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas }}>
      <StatusBar style={theme.statusBarStyle} />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <PixelCard
          icon={isChild ? 'pixel_monster' : 'shield'} title={isChild ? 'CHILD SIGN-IN' : 'PARENT SIGN-IN'}
          badge="PROFILE"
          badgeColor={isChild ? theme.colors.emerald : theme.colors.enchanted}
        >
          <PixelSlot>
            <Text style={hudLabelText}>
              {isChild
                ? 'Sign in with Google Gmail or enter your hero profile below.'
                : 'Sign in with Google Gmail or enter your parent profile below.'}
            </Text>
          </PixelSlot>

          <PixelButton
            label={googleLoading ? 'CONNECTING GOOGLE...' : 'SIGN IN WITH GOOGLE (GMAIL)'}
            onPress={handleGoogleSignIn}
            color={theme.colors.diamond}
            disabled={googleLoading}
          />

          <Text style={[hudLabelText, { textAlign: 'center', color: theme.colors.textMuted, marginBottom: theme.spacing.sm }]}>
            — OR ENTER PROFILE MANUALLY —
          </Text>

          {statusError ? (
            <Text style={[captionText, { color: theme.colors.redstone, marginBottom: theme.spacing.sm }]}>
              {statusError}
            </Text>
          ) : null}

          <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>NAME</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={isChild ? "Hero's name (e.g. Little Bro)" : 'Your name (e.g. Mom / Dad)'}
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="words"
            style={[bodyText, slotInputStyle(theme)]}
          />

          {isChild ? (
            <View>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>AGE</Text>
              <TextInput
                value={age}
                onChangeText={setAge}
                placeholder="e.g. 12"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="number-pad"
                maxLength={2}
                style={[bodyText, slotInputStyle(theme)]}
              />
            </View>
          ) : null}

          <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>GMAIL</Text>
          <TextInput
            value={gmail}
            onChangeText={setGmail}
            placeholder="e.g. hero@gmail.com"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={[bodyText, slotInputStyle(theme)]}
          />

          <PixelButton
            icon={isChild ? 'sword' : 'question_mark'} label={isChild ? 'START QUEST' : 'CONTINUE'}
            onPress={submit}
            color={isChild ? theme.colors.emerald : theme.colors.enchanted}
          />
          <PixelButton label="◀ BACK" onPress={onBack} color={theme.colors.slotSurface} textStyle={{ color: theme.colors.textSecondary }} style={{ marginBottom: 0 }} />
        </PixelCard>

        <Text style={[hudLabelText, { textAlign: 'center', letterSpacing: 1, color: theme.colors.textMuted }]}>
          {isChild ? 'LAST LOGIN IS REMEMBERED FOR QUICK SIGN-IN' : 'PARENT MODE USES THE PIN GATE'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
