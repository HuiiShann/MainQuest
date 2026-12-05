import React, { useState } from 'react';
import { Alert, Platform, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot } from '../components/PixelCard';
import { AppTheme } from '../theme/pixelDarkTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { UserRole } from '../types/database';
import { checkChildNickname, loadAppData, registerChildNickname, signInWithGoogleOAuth } from '../services/storageService';


interface SignInFormScreenProps {
  role: UserRole;
  onBack: () => void;
  onSubmit: (
    name: string,
    email: string,
    provider: 'google' | 'local',
    extra?: { childNickname?: string; parentPin?: string },
  ) => void;
}

const slotInputStyle = (theme: AppTheme) => ({
  backgroundColor: theme.slotSurface,
  borderWidth: 2,
  borderTopColor: theme.slotShadowBorder,
  borderLeftColor: theme.slotShadowBorder,
  borderBottomColor: theme.slotHighlightBorder,
  borderRightColor: theme.slotHighlightBorder,
  color: theme.textPrimary,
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
  const [nickname, setNickname] = useState('');
  const [pin, setPin] = useState('');
  const [entryMode, setEntryMode] = useState<'choose' | 'new' | 'existing'>('choose');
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
    const trimmedNickname = nickname.trim();
    const cleanPin = pin.trim();
    if (!isChild) {
      if (!trimmedNickname) {
        notify('INPUT NEEDED', "Ask your child for their nickname and enter it below first.");
        return;
      }
      if (!/^\d{4}$/.test(cleanPin)) {
        notify('INVALID PIN', 'Set a 4-digit Parent PIN (e.g. 1234) before signing in.');
        return;
      }
    }
    setGoogleLoading(true);
    setStatusError('');
    try {
      const res = await signInWithGoogleOAuth(role);
      if (!res.ok) {
        notify('GOOGLE SIGN-IN', res.reason);
        return;
      }
      if (!res.redirecting) {
        onSubmit(res.user.name, res.user.email, 'google', {
          childNickname: trimmedNickname || undefined,
          parentPin: !isChild ? cleanPin : undefined,
        });
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const submit = async () => {
    setStatusError('');
    const trimmedName = name.trim();
    const trimmedNickname = nickname.trim();
    if (!trimmedName) {
      notify('INPUT NEEDED', 'Enter your name to continue.');
      return;
    }
    if (isChild) {
      const parsedAge = parseInt(age, 10);
      if (!age.trim() || Number.isNaN(parsedAge) || parsedAge < 1) {
        notify('INVALID AGE', 'Enter your age (number greater than 0).');
        return;
      }
      if (!trimmedNickname) {
        notify('NICKNAME NEEDED', 'Enter your hero nickname.');
        return;
      }
      const status = await checkChildNickname(trimmedNickname, trimmedName, parsedAge);
      if (entryMode === 'existing') {
        if (status === 'available') {
          notify('HERO NOT FOUND', 'No hero found with that nickname. Tap Back and choose New Hero.');
          return;
        }
        if (status === 'taken') {
          notify('DETAILS MISMATCH', 'Name or age does not match that nickname.');
          return;
        }
        await registerChildNickname(trimmedNickname, trimmedName, parsedAge);
        onSubmit(trimmedName, '', 'local', { childNickname: trimmedNickname });
        return;
      }
      if (status === 'taken') {
        notify('NICKNAME TAKEN', 'This child nickname is already used by another hero.');
        return;
      }
      await registerChildNickname(trimmedNickname, trimmedName, parsedAge);
      onSubmit(trimmedName, '', 'local', { childNickname: trimmedNickname });
      return;
    }
    if (!trimmedNickname) {
      notify('INPUT NEEDED', "Ask your child for their nickname and enter it to pair.");
      return;
    }
    const cleanPin = pin.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      notify('INVALID PIN', 'Enter a 4-digit Parent PIN (e.g. 1234).');
      return;
    }
    if (entryMode === 'existing') {
      const data = await loadAppData();
      if (cleanPin !== data.profile.parent_pin) {
        notify('WRONG PIN', 'PIN does not match your saved Parent PIN.');
        return;
      }
    }
    onSubmit(trimmedName, '', 'local', {
      childNickname: trimmedNickname,
      parentPin: cleanPin,
    });
  };

  if (entryMode === 'choose') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
        <StatusBar style={theme.statusBar} />
        <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
          <PixelCard
            icon={isChild ? 'pixel_monster' : 'shield'}
            title={isChild ? 'CHILD SIGN-IN' : 'PARENT SIGN-IN'}
            badge="SELECT"
            badgeColor={isChild ? theme.emerald : theme.enchanted}
          >
            <PixelSlot>
              <Text style={hudLabelText}>
                {isChild
                  ? 'ARE YOU A NEW HERO OR AN EXISTING HERO?'
                  : 'ARE YOU A NEW PARENT OR AN EXISTING PARENT?'}
              </Text>
              <Text style={[captionText, { color: theme.textSecondary, marginTop: 4 }]}>
                {isChild
                  ? 'New heroes create a unique nickname. Existing heroes can sign back in with their saved name, age, and nickname.'
                  : "New parents pair with their child's nickname and set a 4-digit PIN. Existing parents sign back in with their PIN."}
              </Text>
            </PixelSlot>

            {statusError ? (
              <Text style={[captionText, { color: theme.redstone, marginBottom: theme.spacing.sm }]}>
                {statusError}
              </Text>
            ) : null}

            <PixelButton
              icon={isChild ? 'sword' : 'shield'}
              label={isChild ? 'NEW HERO' : 'NEW PARENT'}
              onPress={() => {
                setStatusError('');
                setEntryMode('new');
              }}
              color={isChild ? theme.emerald : theme.enchanted}
            />
            <PixelButton
              icon="check"
              label={isChild ? 'EXISTING HERO' : 'EXISTING PARENT'}
              onPress={() => {
                setStatusError('');
                setEntryMode('existing');
              }}
              color={theme.diamond}
            />
            <PixelButton
              label={googleLoading ? 'CONNECTING GOOGLE...' : 'SIGN IN WITH GOOGLE (GMAIL)'}
              onPress={handleGoogleSignIn}
              color={theme.slotSurface}
              textStyle={{ color: theme.textPrimary }}
              disabled={googleLoading}
            />
            <PixelButton
              label="Back"
              onPress={onBack}
              color={theme.cardSurface}
              textStyle={{ color: theme.textSecondary }}
              style={{ marginBottom: 0 }}
            />
          </PixelCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
      <StatusBar style={theme.statusBar} />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <PixelCard
          icon={isChild ? 'pixel_monster' : 'shield'} title={isChild ? 'CHILD SIGN-IN' : 'PARENT SIGN-IN'}
          badge={
            isChild
              ? entryMode === 'existing'
                ? 'EXISTING HERO'
                : 'NEW HERO'
              : entryMode === 'existing'
                ? 'EXISTING PARENT'
                : 'NEW PARENT'
          }
          badgeColor={
            entryMode === 'existing'
              ? theme.diamond
              : isChild
                ? theme.emerald
                : theme.enchanted
          }
        >
          <PixelSlot>
            <Text style={hudLabelText}>
              {isChild
                ? entryMode === 'existing'
                  ? 'Welcome back! Enter your Name, Age, and your original Nickname.'
                  : 'Enter your name, age, and a unique nickname. Tell your parents your nickname so they can pair with you!'
                : entryMode === 'existing'
                  ? "Welcome back! Enter your Name, Child's Nickname, and your 4-digit Parent PIN."
                  : "Enter your parent profile, your child's nickname, and set your 4-digit Parent PIN."}
            </Text>
          </PixelSlot>

          <PixelButton
            label={googleLoading ? 'Connecting Google…' : 'Sign in with Google'}
            onPress={handleGoogleSignIn}
            color={theme.primary}
            disabled={googleLoading}
          />

          <Text style={[hudLabelText, { textAlign: 'center', color: theme.textMuted, marginBottom: theme.spacing.sm }]}>
            — OR ENTER PROFILE MANUALLY —
          </Text>

          {statusError ? (
            <Text style={[captionText, { color: theme.danger, marginBottom: theme.spacing.sm }]}>
              {statusError}
            </Text>
          ) : null}

          <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>NAME</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={isChild ? "Hero's name (e.g. Little Bro)" : 'Your name (e.g. Mom / Dad)'}
            placeholderTextColor={theme.textMuted}
            autoCapitalize="words"
            style={[bodyText, slotInputStyle(theme)]}
          />

          {isChild ? (
            <View>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>AGE</Text>
              <TextInput
                value={age}
                onChangeText={(v) => setAge(v.replace(/\D/g, ''))}
                placeholder="e.g. 12"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                maxLength={3}
                style={[bodyText, slotInputStyle(theme)]}
              />
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>CHILD NICKNAME (UNIQUE)</Text>
              <TextInput
                value={nickname}
                onChangeText={setNickname}
                placeholder="e.g. pixel_kai99"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[bodyText, slotInputStyle(theme)]}
              />
            </View>
          ) : (
            <View>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>CHILD&apos;S NICKNAME (FOR PAIRING)</Text>
              <TextInput
                value={nickname}
                onChangeText={setNickname}
                placeholder="Ask your child for their nickname"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[bodyText, slotInputStyle(theme)]}
              />
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>
                {entryMode === 'existing' ? 'ENTER 4-DIGIT PARENT PIN' : 'SET 4-DIGIT PARENT PIN'}
              </Text>
              <TextInput
                value={pin}
                onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g. 1234"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry
                style={[bodyText, slotInputStyle(theme)]}
              />
            </View>
          )}

          <PixelButton
            icon={isChild ? 'sword' : 'question_mark'} label={isChild ? 'Start quest' : 'Continue'}
            onPress={() => void submit()}
            color={isChild ? theme.success : theme.enchanted}
          />
          <PixelButton
            label="Back"
            onPress={() => {
              setStatusError('');
              setEntryMode('choose');
            }}
            color={theme.slotSurface}
            textStyle={{ color: theme.textSecondary }}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>

        <Text style={[hudLabelText, { textAlign: 'center', letterSpacing: 1, color: theme.textMuted }]}>
          {isChild ? 'LAST LOGIN IS REMEMBERED FOR QUICK SIGN-IN' : 'PARENT MODE USES THE PIN GATE'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
