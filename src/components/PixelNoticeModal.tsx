import React, { useCallback, useRef, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { PixelButton, PixelCard, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

export type NoticeTone = 'success' | 'error' | 'info';

interface PixelNoticeModalProps {
  visible: boolean;
  title: string;
  message: string;
  tone?: NoticeTone;
  onClose: () => void;
}

/**
 * Single-button in-app notice. Replaces informational Alert.alert calls,
 * which are a no-op on react-native-web. Looks like PixelConfirmModal.
 */
export function PixelNoticeModal({ visible, title, message, tone = 'info', onClose }: PixelNoticeModalProps) {
  const theme = useAppTheme();
  const { bodyText } = usePixelStyles();
  const color = tone === 'success' ? theme.colors.emerald : tone === 'error' ? theme.colors.redstone : theme.colors.diamond;
  const icon = tone === 'success' ? 'check' : tone === 'error' ? 'cross' : 'question_mark';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg }}>
        <View style={{ width: '100%', maxWidth: 340, maxHeight: '90%', alignSelf: 'center' }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <PixelCard icon={icon} title={title} style={{ marginBottom: 0 }}>
              <Text style={bodyText}>{message}</Text>
              <PixelButton label="OK" onPress={onClose} color={color} style={{ marginTop: theme.spacing.md, marginBottom: 0 }} />
            </PixelCard>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

interface NoticeState {
  title: string;
  message: string;
  tone: NoticeTone;
}

/**
 * Drop-in replacement for informational Alert.alert:
 *   const { notice, noticeElement } = useNotice();
 *   notice('SAVED', 'All good.', 'success');
 *   ...render {noticeElement} once in the screen.
 * An optional onClose runs after the player taps OK (e.g. close a battle).
 *
 * If the screen has its own Modal open when notice() fires, render
 * noticeElement inside that Modal instead of at the root — iOS may not
 * present a second sibling Modal on top of one already showing.
 */
export function useNotice() {
  const [state, setState] = useState<NoticeState | null>(null);
  const onCloseRef = useRef<(() => void) | null>(null);

  const notice = useCallback((title: string, message: string, tone: NoticeTone = 'info', onClose?: () => void) => {
    onCloseRef.current = onClose ?? null;
    setState({ title, message, tone });
  }, []);

  const close = useCallback(() => {
    setState(null);
    const after = onCloseRef.current;
    onCloseRef.current = null;
    after?.();
  }, []);

  const noticeElement = (
    <PixelNoticeModal
      visible={state !== null}
      title={state?.title ?? ''}
      message={state?.message ?? ''}
      tone={state?.tone}
      onClose={close}
    />
  );

  return { notice, noticeElement };
}
