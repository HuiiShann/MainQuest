import { useSafeInsets } from './AppSafeArea';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, Text, TextInput, TextInputInstance, View } from 'react-native';
import { PixelIcon, PixelSlot, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { sendGmailOtp, verifyGmailOtp } from '../services/storageService';

interface RolePinModalProps {
  visible: boolean;
  expectedPin: string;
  onCancel: () => void;
  onSuccess: (pin?: string) => void;
  /** Overridable copy so future PIN flows (set / change PIN) can reuse this keypad. */
  title?: string;
  prompt?: string;
  /**
   * 'verify' — check against expectedPin (Parent Mode gate).
   * 'set_pin' — capture a NEW 4-digit PIN; the first complete entry is
   * confirmed once (no comparison with expectedPin). Callers then persist it.
   */
  mode?: 'verify' | 'set_pin';
  /** Parent Gmail for the FORGOT PIN in-app OTP reset (verify mode only). */
  parentEmail?: string;
}

const KEYPAD_LAYOUT: { key: string; label: string; a11y: string }[][] = [
  [
    { key: '1', label: '1', a11y: '1' },
    { key: '2', label: '2', a11y: '2' },
    { key: '3', label: '3', a11y: '3' },
  ],
  [
    { key: '4', label: '4', a11y: '4' },
    { key: '5', label: '5', a11y: '5' },
    { key: '6', label: '6', a11y: '6' },
  ],
  [
    { key: '7', label: '7', a11y: '7' },
    { key: '8', label: '8', a11y: '8' },
    { key: '9', label: '9', a11y: '9' },
  ],
  [
    { key: 'back', label: '⌫', a11y: 'Delete' },
    { key: '0', label: '0', a11y: '0' },
    { key: 'cancel', label: '✕', a11y: 'Cancel' },
  ],
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** PIN gate for entering Parent Mode. Keypad: 3x4 with backspace + cancel. */
export function RolePinModal({
  visible,
  expectedPin,
  onCancel,
  onSuccess,
  title = 'GUARDIAN AUTHORIZATION',
  prompt = 'ENTER 4-DIGIT GUARDIAN PIN',
  mode = 'verify',
  parentEmail,
}: RolePinModalProps) {
  const theme = useAppTheme();
  const safe = useSafeInsets();
  const { hudLabelText, hudTitleText } = usePixelStyles();
  // The FORGOT PIN flow can promote verify -> set_pin in-place after the
  // Gmail OTP verifies; otherwise the caller's prop wins.
  const [promotedSetPin, setPromotedSetPin] = useState(false);
  const activeMode: 'verify' | 'set_pin' = mode === 'set_pin' || promotedSetPin ? 'set_pin' : 'verify';
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  // set_pin mode: first completed entry, waiting for the one confirmation pass.
  const [firstEntry, setFirstEntry] = useState<string | null>(null);
  // Internal step when the parent taps FORGOT PIN: an in-app Gmail OTP
  // verification that leads straight into set_pin.
  const [resetStep, setResetStep] = useState<'idle' | 'otp_reset'>('idle');
  // Gmail used for the reset — prefilled from props, editable when missing.
  const [resetEmail, setResetEmail] = useState('');
  // 6-digit reset code typed into the masked slots.
  const [resetCode, setResetCode] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  // Hidden numeric input behind the 6-slot masked OTP display.
  const otpInputRef = useRef<TextInputInstance>(null);
  // Locks the keypad while the wrong-pin shake plays (~300ms) so digits
  // can't pile into a mid-animation state.
  const [shaking, setShaking] = useState(false);
  // Wrong-pin shake: one horizontal jolt, then reset. Held in state so the
  // value is created exactly once yet stays readable during render.
  const [shakeAnim] = useState(() => new Animated.Value(0));
  // Deferred submit timer — cleared when the modal closes or unmounts so a
  // fast cancel can never fire onSuccess/onError afterwards.
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Resend cooldown ticker (one tick per second).
  useEffect(() => {
    if (resetCooldown <= 0) return;
    const t = setTimeout(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resetCooldown]);

  // A reopened modal always starts clean. State resets are deferred off the
  // synchronous effect body (lint rule: no setState during render/effect).
  useEffect(() => {
    if (visible) {
      void Promise.resolve().then(() => {
        setPin('');
        setError('');
        setShaking(false);
        setFirstEntry(null);
        setPromotedSetPin(false);
        setResetStep('idle');
        setResetCode('');
        setResetEmail(parentEmail ?? '');
        setResetBusy(false);
        setResetCooldown(0);
        shakeAnim.setValue(0);
      });
    }
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
        submitTimerRef.current = null;
      }
    };
  }, [visible, parentEmail, shakeAnim]);

  const shake = (then: () => void) => {
    setShaking(true);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8, duration: 100, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 100, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 100, useNativeDriver: true }),
    ]).start(() => {
      setShaking(false);
      then();
    });
  };

  const submit = (value: string) => {
    if (activeMode === 'set_pin' || resetStep === 'otp_reset') {
      // First complete entry is captured; the second must match it, then the
      // caller persists it (expectedPin is unused in this mode).
      if (firstEntry === null) {
        setFirstEntry(value);
        setPin('');
        return;
      }
      if (value === firstEntry) {
        setPin('');
        onSuccess(value);
        return;
      }
      setError('PINS DID NOT MATCH — TRY AGAIN');
      shake(() => {
        setPin('');
        setFirstEntry(null);
      });
      return;
    }
    if (value === expectedPin) {
      setPin('');
      onSuccess(value);
    } else {
      setError('ACCESS DENIED — WRONG PIN');
      shake(() => setPin(''));
    }
  };

  const pressKey = (key: string) => {
    // Cancel always works, even mid-shake; digits/backspace wait for the shake.
    if (key === 'cancel') {
      onCancel();
      return;
    }
    if (shaking) return;
    // Any new input clears the previous error (dots return to gold).
    if (error) setError('');
    if (key === 'back') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4) {
      // Let the fourth dot render before the verdict animation.
      if (submitTimerRef.current !== null) clearTimeout(submitTimerRef.current);
      submitTimerRef.current = setTimeout(() => {
        submitTimerRef.current = null;
        submit(next);
      }, 120);
    }
  };

  const startOtpReset = async () => {
    if (resetBusy) return;
    const email = resetEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      setError('ENTER THE GMAIL OF YOUR GUARDIAN ACCOUNT');
      return;
    }
    setResetBusy(true);
    setError('');
    try {
      const sent = await sendGmailOtp(email);
      if (!sent.ok) {
        setError(sent.error);
        return;
      }
      setResetCode('');
      setResetCooldown(60);
      setResetStep('otp_reset');
    } finally {
      setResetBusy(false);
    }
  };

  const submitResetCode = async () => {
    if (resetBusy) return;
    if (!/^\d{6,8}$/.test(resetCode)) {
      setError('ENTER THE 6-DIGIT CODE SENT TO YOUR GMAIL');
      return;
    }
    setResetBusy(true);
    setError('');
    try {
      const res = await verifyGmailOtp(resetEmail.trim().toLowerCase(), resetCode);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      // Gmail verified — now capture the new PIN right here in the keypad.
      setResetCode('');
      setFirstEntry(null);
      setPin('');
      setResetStep('idle');
      setPromotedSetPin(true);
    } finally {
      setResetBusy(false);
    }
  };

  // ---- FORGOT PIN: in-app 6-digit Gmail OTP step ----
  if (resetStep === 'otp_reset') {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
        <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg, paddingTop: theme.spacing.lg + safe.top, paddingBottom: theme.spacing.lg + safe.bottom }}>
          <View
            style={{
              backgroundColor: theme.cardSurface,
              borderWidth: 2,
              borderTopColor: theme.cardHighlightBorder,
              borderLeftColor: theme.cardHighlightBorder,
              borderBottomColor: theme.cardShadowBorder,
              borderRightColor: theme.cardShadowBorder,
              padding: theme.spacing.lg,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <PixelIcon name="shield" size={16} style={{ marginRight: theme.spacing.sm }} />
              <Text style={hudTitleText}>RESET GUARDIAN PIN</Text>
            </View>
            <Text style={[hudLabelText, { marginTop: theme.spacing.xs, marginBottom: theme.spacing.md }]}>
              ENTER THE VERIFICATION CODE SENT TO {resetEmail.toUpperCase()}
            </Text>

            {error ? (
              <Text style={[hudLabelText, { color: theme.danger, textAlign: 'center', marginBottom: theme.spacing.sm }]}>
                {error}
              </Text>
            ) : null}

            {/* Tappable masked display: the TextInput itself is invisible and
                zero-sized; tapping the row focuses it, and each digit lights
                one slot (1******* -> 12****** ... back to ********). */}
            <Pressable onPress={() => otpInputRef.current?.focus()}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 5, marginBottom: theme.spacing.md }}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                  const digit = resetCode[i];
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
                        borderTopColor: theme.slotHighlightBorder,
                        borderLeftColor: theme.slotHighlightBorder,
                        borderBottomColor: theme.slotShadowBorder,
                        borderRightColor: theme.slotShadowBorder,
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
              value={resetCode}
              onChangeText={(v) => setResetCode(v.replace(/\D/g, '').slice(0, 8))}
              keyboardType="number-pad"
              maxLength={8}
              caretHidden
              style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
              accessibilityLabel="Enter reset code"
            />

            <Pressable
              onPress={() => void submitResetCode()}
              accessibilityRole="button"
              accessibilityLabel={resetBusy ? 'Verifying reset code' : 'Verify reset code and set new PIN'}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: theme.primary,
                borderWidth: 2,
                borderColor: theme.primaryEdge,
                marginBottom: theme.spacing.xs,
              }}
            >
              <Text style={[hudLabelText, { color: theme.primaryInk }]}>
                {resetBusy ? 'VERIFYING...' : 'VERIFY & SET NEW PIN'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (resetCooldown > 0 || resetBusy) return;
                void startOtpReset();
              }}
              accessibilityRole="button"
              accessibilityLabel="Resend reset code"
              style={{
                minHeight: 44,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: theme.slotSurface,
                borderWidth: 2,
                borderTopColor: theme.slotHighlightBorder,
                borderLeftColor: theme.slotHighlightBorder,
                borderBottomColor: theme.slotShadowBorder,
                borderRightColor: theme.slotShadowBorder,
                marginBottom: theme.spacing.xs,
                opacity: resetCooldown > 0 || resetBusy ? 0.6 : 1,
              }}
            >
              <Text style={[hudLabelText, { color: theme.textPrimary, textAlign: 'center' }]}>
                {resetCooldown > 0 ? `RESEND CODE (${resetCooldown}S)` : 'RESEND CODE'}
              </Text>
            </Pressable>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Cancel PIN reset"
              style={{ alignItems: 'center', paddingVertical: 6 }}
            >
              <Text style={[hudLabelText, { color: theme.textSecondary, fontSize: 11 }]}>CANCEL</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg, paddingTop: theme.spacing.lg + safe.top, paddingBottom: theme.spacing.lg + safe.bottom }}>
        <View
          style={{
            backgroundColor: theme.cardSurface,
            borderWidth: 2,
            borderTopColor: theme.cardHighlightBorder,
            borderLeftColor: theme.cardHighlightBorder,
            borderBottomColor: theme.cardShadowBorder,
            borderRightColor: theme.cardShadowBorder,
            padding: theme.spacing.lg,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="shield" size={16} style={{ marginRight: theme.spacing.sm }} />
            <Text style={hudTitleText}>{title}</Text>
          </View>
          <Text style={[hudLabelText, { marginTop: theme.spacing.xs, marginBottom: theme.spacing.md }]}>
            {activeMode === 'set_pin' ? (firstEntry === null ? prompt : 'CONFIRM — RE-ENTER THE SAME 4 DIGITS') : prompt}
          </Text>

          <PixelSlot style={{ alignItems: 'center', marginBottom: theme.spacing.md }}>
            {/* Entered-digit dots: filled gold squares vs hollow outlines */}
            <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: shakeAnim }] }}>
              {[0, 1, 2, 3].map((i) => {
                const filled = i < pin.length;
                const showError = Boolean(error);
                return (
                  <View
                    key={i}
                    style={{
                      width: 18,
                      height: 18,
                      marginHorizontal: 6,
                      backgroundColor: filled ? (showError ? theme.danger : theme.gold) : 'transparent',
                      borderWidth: 2,
                      borderColor: showError ? theme.danger : filled ? theme.gold : theme.outline,
                    }}
                  />
                );
              })}
            </Animated.View>
          </PixelSlot>

          {error ? (
            <Text style={[hudLabelText, { color: theme.danger, textAlign: 'center', marginBottom: theme.spacing.sm }]}>
              {error}
            </Text>
          ) : null}

          {/* 3x4 keypad */}
          <View>
            {KEYPAD_LAYOUT.map((row, rowIdx) => (
              <View key={rowIdx} style={{ flexDirection: 'row', marginBottom: rowIdx < 3 ? theme.spacing.xs : 0 }}>
                {row.map((k, keyIdx) => {
                  const isDigit = k.key !== 'back' && k.key !== 'cancel';
                  return (
                    <Pressable
                      key={k.key}
                      onPress={() => pressKey(k.key)}
                      accessibilityRole="button"
                      accessibilityLabel={k.a11y}
                      style={{
                        flex: 1,
                        marginRight: keyIdx < 2 ? theme.spacing.xs : 0,
                        height: 56,
                        justifyContent: 'center',
                        alignItems: 'center',
                        backgroundColor: isDigit ? theme.slotSurface : theme.cardSurface,
                        borderWidth: 2,
                        borderTopColor: theme.slotHighlightBorder,
                        borderLeftColor: theme.slotHighlightBorder,
                        borderBottomColor: theme.slotShadowBorder,
                        borderRightColor: theme.slotShadowBorder,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.typography.mono,
                          fontSize: 22,
                          fontWeight: '700',
                          color: k.key === 'cancel' ? theme.danger : theme.textPrimary,
                        }}
                      >
                        {k.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          {/* FORGOT PIN (verify mode only): sends a 6-digit Gmail OTP and
              verifies it in-app, then jumps straight into set_pin. */}
          {activeMode === 'verify' ? (
            <View style={{ marginTop: theme.spacing.md }}>
              {parentEmail ? null : (
                <TextInput
                  value={resetEmail}
                  onChangeText={setResetEmail}
                  placeholder="Your guardian Gmail (e.g. parent@gmail.com)"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    fontFamily: 'Inter_400Regular',
                    fontSize: theme.typography.body,
                    color: theme.textPrimary,
                    backgroundColor: theme.slotSurface,
                    borderWidth: 2,
                    borderTopColor: theme.slotShadowBorder,
                    borderLeftColor: theme.slotShadowBorder,
                    borderBottomColor: theme.slotHighlightBorder,
                    borderRightColor: theme.slotHighlightBorder,
                    padding: theme.spacing.sm,
                    marginBottom: theme.spacing.xs,
                  }}
                />
              )}
              <Pressable
                onPress={() => void startOtpReset()}
                accessibilityRole="button"
                accessibilityLabel="Reset guardian PIN with a Gmail code"
                style={{ alignItems: 'center', paddingVertical: 6 }}
              >
                <Text style={[hudLabelText, { color: theme.primary, fontSize: 11 }]}>
                  {resetBusy ? 'SENDING CODE...' : 'FORGOT PIN? RESET VIA GMAIL'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
