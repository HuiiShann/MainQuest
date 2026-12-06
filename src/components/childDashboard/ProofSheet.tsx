import { useSafeInsets } from '../AppSafeArea';
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { PixelIcon } from '../PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';

interface Props {
  visible: boolean;
  /** Blocks closing while a photo or the AI check is running. */
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Notices raised while the sheet is open must render inside its Modal. */
  overlay?: React.ReactNode;
}

/**
 * Bottom sheet for adding proof to one quest: photos, Verify, Edit/Delete.
 * Keeps the quest list unchanged underneath instead of expanding in place.
 */
export function ProofSheet({ visible, busy, onClose, children, overlay }: Props) {
  const theme = useAppTheme();
  const safe = useSafeInsets();
  const type = makeType(theme);
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* Tap the dimmed area to close */}
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close add proof"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.overlayScrim }}
        />
        <View
          style={{
            maxHeight: '88%',
            backgroundColor: theme.panel,
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            borderWidth: 2,
            borderBottomWidth: 0,
            borderColor: theme.border,
            paddingHorizontal: theme.spacing.md,
            paddingTop: 8,
            paddingBottom: theme.spacing.lg + safe.bottom,
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.border, marginBottom: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <PixelIcon name="camera" size={16} />
              <Text style={type.sectionTitle}>Add proof</Text>
            </View>
            <Pressable
              onPress={close}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              style={{ minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center', opacity: busy ? 0.4 : 1 }}
            >
              <PixelIcon name="cross" size={16} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
      {overlay}
    </Modal>
  );
}
