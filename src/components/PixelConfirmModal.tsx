import { useSafeInsets } from './AppSafeArea';
import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { PixelButton, PixelCard, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

interface PixelConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Confirm button renders destructive (redstone) instead of emerald. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * In-app confirmation dialog. react-native-web's Alert.alert is a no-op, so
 * every confirm flow (battle exit, quest delete, etc.) routes through this —
 * identical behavior on web and native.
 */
export function PixelConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
  onCancel,
}: PixelConfirmModalProps) {
  const theme = useAppTheme();
  const safe = useSafeInsets();
  const { bodyText } = usePixelStyles();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg, paddingTop: theme.spacing.lg + safe.top, paddingBottom: theme.spacing.lg + safe.bottom }}>
        <View style={{ width: '100%', maxWidth: 340, alignSelf: 'center' }}>
          {/* ScrollView keeps long messages from overflowing small screens. */}
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <PixelCard icon={destructive ? 'cross' : 'question_mark'} title={title} style={{ marginBottom: 0 }}>
              <Text style={bodyText}>{message}</Text>
              <PixelButton
                label={confirmLabel}
                onPress={onConfirm}
                color={destructive ? theme.danger : theme.success}
                style={{ marginTop: theme.spacing.md, marginBottom: 0 }}
              />
              <PixelButton
                label={cancelLabel}
                onPress={onCancel}
                color={theme.slotSurface}
                textStyle={{ color: theme.textPrimary }}
                style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
              />
            </PixelCard>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
