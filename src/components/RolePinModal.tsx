import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { PixelButton, PixelIcon, PixelSlot, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';


interface RolePinModalProps {
  visible: boolean;
  expectedPin: string;
  onCancel: () => void;
  onSuccess: () => void;
}

/** PIN gate for entering Parent Mode from Child Mode. Default PIN: 1234. */
export function RolePinModal({ visible, expectedPin, onCancel, onSuccess }: RolePinModalProps) {
  const theme = useAppTheme();
  const { hudLabelText, hudTitleText } = usePixelStyles();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const appendDigit = (digit: string) => {
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    setError('');
    if (next.length === 4) {
      if (next === expectedPin) {
        setPin('');
        onSuccess();
      } else {
        setError('ACCESS DENIED — WRONG PIN');
        setPin('');
      }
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
          <Text style={hudTitleText}>PARENT AUTHORIZATION</Text>
        </View>
          <Text style={[hudLabelText, { marginTop: theme.spacing.xs, marginBottom: theme.spacing.md }]}>
            ENTER 4-DIGIT PARENT PIN
          </Text>

          <PixelSlot style={{ alignItems: 'center', marginBottom: theme.spacing.md }}>
            <Text style={{ fontFamily: theme.typography.mono, fontSize: 24, letterSpacing: 8, color: theme.colors.gold }}>
              {pin.padEnd(4, '·')}
            </Text>
          </PixelSlot>

          {error ? (
            <Text style={[hudLabelText, { color: theme.colors.redstone, textAlign: 'center', marginBottom: theme.spacing.sm }]}>
              {error}
            </Text>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit, i) => (
              <View key={digit} style={{ width: '23%', marginBottom: theme.spacing.sm, marginRight: i % 4 === 3 ? 0 : '2.6%' }}>
                <PixelButton label={digit} onPress={() => appendDigit(digit)} color={theme.colors.slotSurface} textStyle={{ color: theme.colors.textPrimary }} />
              </View>
            ))}
          </View>

          <PixelButton label="CANCEL" onPress={onCancel} color={theme.colors.redstone} />
        </View>
      </View>
    </Modal>
  );
}
