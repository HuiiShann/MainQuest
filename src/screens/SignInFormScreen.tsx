import { SafeAreaView } from '../components/AppSafeArea';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, TextInputInstance, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  PixelButton,
  PixelCard,
  PixelSlot,
  usePixelStyles,
} from '../components/PixelCard';
import { AppTheme } from '../theme/pixelDarkTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { UserRole } from '../types/database';
import {
  RememberedUser,
  findAccountByEmail,
  sendGmailOtp,
  signInWithGoogleOAuth,
  verifyGmailOtp,
} from '../services/storageService';

export type SignInMode = 'choose' | 'new' | 'existing' | 'google_onboarding' | 'otp';

interface SignInFormScreenProps {
  role: UserRole;
  initialMode?: 'choose' | 'new' | 'existing' | 'google_onboarding';
  prefillName?: string;
  prefillEmail?: string;
  onBack: () => void;
  onSubmit: (user: Omit<RememberedUser, 'updatedAt'>) => void | Promise<void>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export function SignInFormScreen({
  role,
  initialMode = 'choose',
  prefillName = '',
  prefillEmail = '',
  onBack,
  onSubmit,
}: SignInFormScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText, bodyText, captionText } = usePixelStyles();

  const [mode, setMode] = useState<SignInMode>(initialMode);
  const [returnMode, setReturnMode] = useState<'new' | 'existing'>('new');
  const [name, setName] = useState(prefillName);
  const [age, setAge] = useState('');
  const [nickname, setNickname] = useState('');
  const [numChildren, setNumChildren] = useState('1');
  const [gmail, setGmail] = useState(prefillEmail);
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  /** Hidden numeric input behind the 6-slot masked OTP display. */
  const otpInputRef = useRef<TextInputInstance>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [pendingPayload, setPendingPayload] = useState<Omit<RememberedUser, 'updatedAt'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusError, setStatusError] = useState('');

  const isChild = role === 'child';

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const notify = (title: string, message: string) => {
    setStatusError(message);
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setStatusError('');
    try {
      const res = await signInWithGoogleOAuth(role);
      if (!res.ok) {
        notify('GOOGLE SIGN-IN', res.reason);
        return;
      }
      if (!res.redirecting) {
        const existing = await findAccountByEmail(res.user.email, role);
        if (existing && existing.profileComplete) {
          await onSubmit(existing);
          return;
        }
        setName(res.user.name);
        setGmail(res.user.email);
        setMode('google_onboarding');
      }
    } finally {
      setBusy(false);
    }
  };

  const validateAndBuildNewProfile = async (
    provider: 'google' | 'local',
  ): Promise<Omit<RememberedUser, 'updatedAt'> | null> => {
    const trimmedName = name.trim();
    const trimmedNick = nickname.trim();
    const trimmedEmail = gmail.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      notify('INPUT NEEDED', 'Enter your name to continue.');
      return null;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      notify('INVALID GMAIL', 'Enter a valid Gmail address (e.g. hero@gmail.com).');
      return null;
    }

    if (isChild) {
      const parsedAge = parseInt(age, 10);
      if (!age.trim() || Number.isNaN(parsedAge) || parsedAge < 1) {
        notify('INVALID AGE', 'Enter your age (number greater than 0).');
        return null;
      }
      if (!trimmedNick) {
        notify('NICKNAME NEEDED', 'Enter a nickname for your hero.');
        return null;
      }
      return {
        name: trimmedName,
        email: trimmedEmail,
        role: 'child',
        provider,
        childNickname: trimmedNick,
        age: parsedAge,
        phoneNumber: trimmedPhone || undefined,
        profileComplete: true,
      };
    }

    const parsedChildren = parseInt(numChildren, 10);
    if (!numChildren.trim() || Number.isNaN(parsedChildren) || parsedChildren < 1) {
      notify('INVALID COUNT', 'Enter number of children (at least 1).');
      return null;
    }
    // PIN is NOT set here anymore — the RolePinModal set_pin flow handles it
    // right after sign-in (App.tsx), so the form never collects it.
    return {
      name: trimmedName,
      email: trimmedEmail,
      role: 'parent',
      provider,
      numChildren: parsedChildren,
      phoneNumber: trimmedPhone || undefined,
      parentPin: undefined,
      profileComplete: true,
    };
  };

  const handleSubmitForm = async () => {
    setStatusError('');
    if (mode === 'google_onboarding') {
      const payload = await validateAndBuildNewProfile('google');
      if (!payload) return;
      setBusy(true);
      try {
        await onSubmit(payload);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'existing') {
      const trimmedEmail = gmail.trim().toLowerCase();
      if (!EMAIL_RE.test(trimmedEmail)) {
        notify('INVALID GMAIL', 'Enter the Gmail address for your account.');
        return;
      }
      setBusy(true);
      try {
        const sent = await sendGmailOtp(trimmedEmail);
        if (!sent.ok) {
          notify('OTP SEND FAILED', sent.error);
          return;
        }
        const existing = await findAccountByEmail(trimmedEmail, role);
        setPendingPayload(
          existing ?? {
            name: trimmedEmail.split('@')[0] || (isChild ? 'Hero' : 'Guardian'),
            email: trimmedEmail,
            role,
            provider: 'local',
            profileComplete: false,
          },
        );
        setReturnMode('existing');
        setOtpCode('');
        setResendCooldown(60);
        setMode('otp');
      } finally {
        setBusy(false);
      }
      return;
    }

    // New user (manual) -> validate & send Gmail OTP
    const payload = await validateAndBuildNewProfile('local');
    if (!payload) return;
    setBusy(true);
    try {
      const sent = await sendGmailOtp(payload.email);
      if (!sent.ok) {
        notify('OTP SEND FAILED', sent.error);
        return;
      }
      setPendingPayload(payload);
      setReturnMode('new');
      setOtpCode('');
      setResendCooldown(60);
      setMode('otp');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanCode = otpCode.trim();
    const targetEmail = (pendingPayload?.email ?? gmail).trim().toLowerCase();
    if (!/^\d{6,8}$/.test(cleanCode)) {
      notify('INVALID CODE', 'Enter the verification PIN sent to your Gmail.');
      return;
    }
    setBusy(true);
    setStatusError('');
    try {
      const res = await verifyGmailOtp(targetEmail, cleanCode);
      if (!res.ok) {
        notify('VERIFICATION FAILED', res.error);
        return;
      }
      if (returnMode === 'existing') {
        // Recover the exact cloud profile (name, nickname, age, PIN) stored under this Gmail
        // and enter the dashboard directly — never prompt Existing Users for onboarding again.
        const cloudAccount = await findAccountByEmail(targetEmail, role);
        if (cloudAccount) {
          await onSubmit(cloudAccount);
          return;
        }
        if (pendingPayload && pendingPayload.profileComplete) {
          await onSubmit(pendingPayload);
          return;
        }
        const fallbackName = targetEmail.split('@')[0] || (isChild ? 'Hero' : 'Guardian');
        await onSubmit({
          name: fallbackName,
          email: targetEmail,
          role,
          provider: 'local',
          ...(isChild ? { childNickname: fallbackName } : {}),
          profileComplete: true,
        });
        return;
      }
      if (pendingPayload && pendingPayload.profileComplete) {
        await onSubmit(pendingPayload);
        return;
      }
      // First-time onboarding fallback
      setGmail(targetEmail);
      setMode('google_onboarding');
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || busy) return;
    const targetEmail = (pendingPayload?.email ?? gmail).trim().toLowerCase();
    setBusy(true);
    setStatusError('');
    try {
      const sent = await sendGmailOtp(targetEmail);
      if (!sent.ok) {
        notify('RESEND FAILED', sent.error);
        return;
      }
      setResendCooldown(60);
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'choose') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
        <StatusBar style={theme.statusBar} />
        <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
          <PixelCard
            icon={isChild ? 'pixel_monster' : 'shield'}
            title={isChild ? 'CHILD SIGN-IN' : 'GUARDIAN SIGN-IN'}
            badge="SELECT"
            badgeColor={isChild ? theme.emerald : theme.enchanted}
          >
            <PixelSlot>
              <Text style={hudLabelText}>
                {isChild
                  ? 'Sign in with Google or choose New / Existing Hero.'
                  : 'Sign in with Google or choose New / Existing Guardian.'}
              </Text>
            </PixelSlot>

            {statusError ? (
              <Text style={[captionText, { color: theme.redstone, marginBottom: theme.spacing.sm }]}>
                {statusError}
              </Text>
            ) : null}

            <PixelButton
              label={busy ? 'CONNECTING GOOGLE...' : 'SIGN IN WITH GOOGLE (GMAIL)'}
              onPress={() => void handleGoogleSignIn()}
              color={theme.diamond}
              disabled={busy}
            />
            <PixelButton
              icon={isChild ? 'sword' : 'shield'}
              label={isChild ? 'NEW HERO' : 'NEW GUARDIAN'}
              onPress={() => {
                setStatusError('');
                setMode('new');
              }}
              color={isChild ? theme.emerald : theme.enchanted}
            />
            <PixelButton
              icon="check"
              label={isChild ? 'EXISTING HERO' : 'EXISTING GUARDIAN'}
              onPress={() => {
                setStatusError('');
                setMode('existing');
              }}
              color={theme.slotSurface}
              textStyle={{ color: theme.textPrimary }}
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

  if (mode === 'otp') {
    const targetEmail = (pendingPayload?.email ?? gmail).trim();
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
        <StatusBar style={theme.statusBar} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
          <PixelCard
            icon="shield"
            title="GMAIL VERIFICATION"
            badge="EMAIL PIN"
            badgeColor={theme.diamond}
          >
            <PixelSlot>
              <Text style={hudLabelText}>CHECK YOUR GMAIL INBOX</Text>
              <Text style={[captionText, { color: theme.textSecondary, marginTop: 4 }]}>
                We sent a verification PIN to {targetEmail}. Enter it below to continue.
              </Text>
            </PixelSlot>

            {statusError ? (
              <Text style={[captionText, { color: theme.redstone, marginBottom: theme.spacing.sm }]}>
                {statusError}
              </Text>
            ) : null}

            <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>VERIFICATION PIN</Text>
            {/* Tappable masked display: the TextInput itself is invisible and
                zero-sized; tapping anywhere on the row focuses it, and each
                digit lights one slot (1******* -> 12****** ... back to ********). */}
            <Pressable onPress={() => otpInputRef.current?.focus()}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: 5,
                  marginBottom: theme.spacing.sm,
                }}
                accessibilityLabel="Verification PIN"
              >
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                  const digit = otpCode[i];
                  return (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        minHeight: 48,
                        justifyContent: 'center',
                        alignItems: 'center',
                        backgroundColor: theme.slotSurface,
                        borderWidth: 2,
                        borderTopColor: theme.slotShadowBorder,
                        borderLeftColor: theme.slotShadowBorder,
                        borderBottomColor: theme.slotHighlightBorder,
                        borderRightColor: theme.slotHighlightBorder,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.typography.monoBold,
                          fontSize: 22,
                          color: digit ? theme.textPrimary : theme.textMuted,
                        }}
                      >
                        {digit ?? '*'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Pressable>
            {/* Real input: drives the display but never shows itself. */}
            <TextInput
              ref={otpInputRef}
              value={otpCode}
              onChangeText={(v) => setOtpCode(v.replace(/\D/g, '').slice(0, 8))}
              keyboardType="number-pad"
              maxLength={8}
              caretHidden
              style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
              accessibilityLabel="Enter verification PIN"
            />

            <PixelButton
              icon="check"
              label={busy ? 'VERIFYING...' : 'VERIFY & CONTINUE'}
              onPress={() => void handleVerifyOtp()}
              color={theme.emerald}
              disabled={busy}
            />
            <PixelButton
              label={resendCooldown > 0 ? `RESEND CODE (${resendCooldown}S)` : 'RESEND CODE'}
              onPress={() => void handleResendOtp()}
              color={theme.slotSurface}
              textStyle={{ color: theme.textPrimary }}
              disabled={resendCooldown > 0 || busy}
            />
            <PixelButton
              label="Back"
              onPress={() => {
                setStatusError('');
                setMode(returnMode);
              }}
              color={theme.cardSurface}
              textStyle={{ color: theme.textSecondary }}
              style={{ marginBottom: 0 }}
            />
          </PixelCard>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
      <StatusBar style={theme.statusBar} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <PixelCard
          icon={isChild ? 'pixel_monster' : 'shield'}
          title={isChild ? 'CHILD SIGN-IN' : 'GUARDIAN SIGN-IN'}
          badge={
            mode === 'existing'
              ? 'EXISTING USER'
              : mode === 'google_onboarding'
                ? 'COMPLETE PROFILE'
                : isChild
                  ? 'NEW HERO'
                  : 'NEW GUARDIAN'
          }
          badgeColor={mode === 'existing' ? theme.diamond : isChild ? theme.emerald : theme.enchanted}
        >
          <PixelSlot>
            <Text style={hudLabelText}>
              {mode === 'existing'
                ? 'Verify your identity via Gmail OTP or Google Sign-In.'
                : mode === 'google_onboarding'
                  ? 'Google verified! Complete your profile details below.'
                  : isChild
                      ? 'Enter your profile details. We will send a verification PIN to your Gmail.'
                    : 'Enter your guardian details. We will verify your Gmail — you will set your Guardian PIN next.'}
            </Text>
          </PixelSlot>

          {mode === 'existing' ? (
            <>
              <PixelButton
                label={busy ? 'CONNECTING GOOGLE...' : 'SIGN IN WITH GOOGLE (GMAIL)'}
                onPress={() => void handleGoogleSignIn()}
                color={theme.diamond}
                disabled={busy}
              />
              <Text style={[hudLabelText, { textAlign: 'center', color: theme.textMuted, marginBottom: theme.spacing.sm }]}>
                — OR VERIFY VIA GMAIL PIN —
              </Text>
            </>
          ) : null}

          {statusError ? (
            <Text style={[captionText, { color: theme.redstone, marginBottom: theme.spacing.sm }]}>
              {statusError}
            </Text>
          ) : null}

          {mode !== 'existing' ? (
            <>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>NAME</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={isChild ? 'Your name (e.g. Kai)' : 'Your name (e.g. Mom / Dad)'}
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
                  <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>CHILD NICKNAME</Text>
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
                  <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>NUMBER OF CHILDREN</Text>
                  <TextInput
                    value={numChildren}
                    onChangeText={(v) => setNumChildren(v.replace(/\D/g, ''))}
                    placeholder="e.g. 1"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                    maxLength={2}
                    style={[bodyText, slotInputStyle(theme)]}
                  />
                </View>
              )}
            </>
          ) : null}

          {mode !== 'google_onboarding' ? (
            <>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>GMAIL</Text>
              <TextInput
                value={gmail}
                onChangeText={setGmail}
                placeholder="e.g. hero@gmail.com"
                placeholderTextColor={theme.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[bodyText, slotInputStyle(theme)]}
              />
            </>
          ) : null}

          {mode !== 'existing' ? (
            <>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>PHONE NUMBER (OPTIONAL)</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="e.g. +60123456789 (optional)"
                placeholderTextColor={theme.textMuted}
                keyboardType="phone-pad"
                style={[bodyText, slotInputStyle(theme)]}
              />
            </>
          ) : null}

          <PixelButton
            icon={isChild ? 'sword' : 'shield'}
            label={
              busy
                ? 'SENDING PIN...'
                : mode === 'google_onboarding'
                  ? isChild
                    ? 'START QUEST'
                    : 'CONTINUE'
                  : 'SEND GMAIL PIN'
            }
            onPress={() => void handleSubmitForm()}
            color={isChild ? theme.success : theme.enchanted}
            disabled={busy}
          />
          <PixelButton
            label="Back"
            onPress={() => {
              setStatusError('');
              if (mode === 'google_onboarding') onBack();
              else setMode('choose');
            }}
            color={theme.slotSurface}
            textStyle={{ color: theme.textSecondary }}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
