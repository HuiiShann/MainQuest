import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { PixelIcon, PixelSlot, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

interface RolePinModalProps {
  visible: boolean;
  expectedPin: string;
  onCancel: () => void;
  onSuccess: () => void;
  /** Overridable copy so future PIN flows (set / change PIN) can reuse this keypad. */
  title?: string;
  prompt?: string;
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

/** PIN gate for entering Parent Mode. Keypad: 3x4 with backspace + cancel. */
export function RolePinModal({
  visible,
  expectedPin,
  onCancel,
  onSuccess,
  title = 'PARENT AUTHORIZATION',
  prompt = 'ENTER 4-DIGIT PARENT PIN',
}: RolePinModalProps) {
  const theme = useAppTheme();
  const { hudLabelText, hudTitleText } = usePixelStyles();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  // Locks the keypad while the wrong-pin shake plays (~300ms) so digits
  // can't pile into a mid-animation state.
  const [shaking, setShaking] = useState(false);
  // Wrong-pin shake: one horizontal jolt, then reset. Held in state so the
  // value is created exactly once yet stays readable during render.
  const [shakeAnim] = useState(() => new Animated.Value(0));
  // Deferred submit timer — cleared when the modal closes or unmounts so a
  // fast cancel can never fire onSuccess/onError afterwards.
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A reopened modal always starts clean. State resets are deferred off the
  // synchronous effect body (lint rule: no setState during render/effect).
  useEffect(() => {
    if (visible) {
      void Promise.resolve().then(() => {
        setPin('');
        setError('');
        setShaking(false);
        shakeAnim.setValue(0);
      });
    }
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
        submitTimerRef.current = null;
      }
    };
  }, [visible, shakeAnim]);

  const submit = (value: string) => {
    if (value === expectedPin) {
      setPin('');
      onSuccess();
    } else {
      setError('ACCESS DENIED — WRONG PIN');
      setShaking(true);
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 8, duration: 100, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -8, duration: 100, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 100, useNativeDriver: true }),
      ]).start(() => {
        setShaking(false);
        setPin('');
      });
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

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg }}>
        <View
          style={{
            backgroundColor: theme.colors.cardSurface,
            borderWidth: 2,
            borderTopColor: theme.colors.cardHighlightBorder,
            borderLeftColor: theme.colors.cardHighlightBorder,
            borderBottomColor: theme.colors.cardShadowBorder,
            borderRightColor: theme.colors.cardShadowBorder,
            padding: theme.spacing.lg,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PixelIcon name="shield" size={16} style={{ marginRight: theme.spacing.xs }} />
            <Text style={hudTitleText}>{title}</Text>
          </View>
          <Text style={[hudLabelText, { marginTop: theme.spacing.xs, marginBottom: theme.spacing.md }]}>
            {prompt}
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
                      backgroundColor: filled ? (showError ? theme.colors.redstone : theme.colors.gold) : 'transparent',
                      borderWidth: 2,
                      borderColor: showError ? theme.colors.redstone : filled ? theme.colors.gold : theme.colors.outline,
                    }}
                  />
                );
              })}
            </Animated.View>
          </PixelSlot>

          {error ? (
            <Text style={[hudLabelText, { color: theme.colors.redstone, textAlign: 'center', marginBottom: theme.spacing.sm }]}>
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
                        backgroundColor: isDigit ? theme.colors.slotSurface : theme.colors.cardSurface,
                        borderWidth: 2,
                        borderTopColor: theme.colors.slotHighlightBorder,
                        borderLeftColor: theme.colors.slotHighlightBorder,
                        borderBottomColor: theme.colors.slotShadowBorder,
                        borderRightColor: theme.colors.slotShadowBorder,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.typography.mono,
                          fontSize: 22,
                          fontWeight: '700',
                          color: k.key === 'cancel' ? theme.colors.redstone : theme.colors.textPrimary,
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
        </View>
      </View>
    </Modal>
  );
}
