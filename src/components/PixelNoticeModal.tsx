import { useSafeInsets } from './AppSafeArea';
import React, { useCallback, useRef, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { PixelButton, PixelCard, PixelIconName, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

export type NoticeTone = 'success' | 'error' | 'info';

export interface NoticeAction {
  label: string;
  icon?: PixelIconName;
  color?: string;
  onPress: () => void;
}

interface PixelNoticeModalProps {
  visible: boolean;
  title: string;
  message: string;
  tone?: NoticeTone;
  action?: NoticeAction | null;
  onClose: () => void;
}

/**
 * In-app notice modal (with optional primary action button such as "RE-SNAP").
 * Replaces informational Alert.alert calls, which are a no-op on react-native-web.
 */
export function PixelNoticeModal({ visible, title, message, tone = 'info', action, onClose }: PixelNoticeModalProps) {
  const theme = useAppTheme();
  const safe = useSafeInsets();
  const { bodyText } = usePixelStyles();
  const color = tone === 'success' ? theme.success : tone === 'error' ? theme.danger : theme.primary;
  const icon = tone === 'success' ? 'check' : tone === 'error' ? 'cross' : 'question_mark';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg, paddingTop: theme.spacing.lg + safe.top, paddingBottom: theme.spacing.lg + safe.bottom }}>
        <View style={{ width: '100%', maxWidth: 340, maxHeight: '90%', alignSelf: 'center' }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <PixelCard icon={icon} title={title} style={{ marginBottom: 0 }}>
              <Text style={bodyText}>{message}</Text>
              {action ? (
                <PixelButton
                  icon={action.icon}
                  label={action.label}
                  onPress={action.onPress}
                  color={action.color ?? theme.primary}
                  style={{ marginTop: theme.spacing.md, marginBottom: 8 }}
                />
              ) : null}
              <PixelButton
                label={action ? 'CLOSE' : 'OK'}
                onPress={onClose}
                color={action ? theme.slotSurface : color}
                textStyle={action ? { color: theme.textPrimary } : undefined}
                style={{ marginTop: action ? 0 : theme.spacing.md, marginBottom: 0 }}
              />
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
  action?: NoticeAction;
}

/**
 * Drop-in replacement for informational Alert.alert:
 *   const { notice, noticeElement } = useNotice();
 *   notice('SAVED', 'All good.', 'success');
 *   ...render {noticeElement} once in the screen.
 * An optional onClose runs after the player taps OK (e.g. close a battle).
 * An optional action renders a prominent action button (e.g. "RE-SNAP") right
 * under the message and dismisses the modal before running its callback.
 *
 * If the screen has its own Modal open when notice() fires, render
 * noticeElement inside that Modal instead of at the root — iOS may not
 * present a second sibling Modal on top of one already showing.
 */
export function useNotice() {
  const [state, setState] = useState<NoticeState | null>(null);
  const onCloseRef = useRef<(() => void) | null>(null);

  const notice = useCallback(
    (title: string, message: string, tone: NoticeTone = 'info', onClose?: () => void, action?: NoticeAction) => {
      onCloseRef.current = onClose ?? null;
      setState({ title, message, tone, action });
    },
    [],
  );

  const close = useCallback(() => {
    setState(null);
    const after = onCloseRef.current;
    onCloseRef.current = null;
    after?.();
  }, []);

  const wrappedAction: NoticeAction | null = state?.action
    ? {
        ...state.action,
        onPress: () => {
          const fn = state.action?.onPress;
          setState(null);
          onCloseRef.current = null;
          fn?.();
        },
      }
    : null;

  const noticeElement = (
    <PixelNoticeModal
      visible={state !== null}
      title={state?.title ?? ''}
      message={state?.message ?? ''}
      tone={state?.tone}
      action={wrappedAction}
      onClose={close}
    />
  );

  return { notice, noticeElement };
}
