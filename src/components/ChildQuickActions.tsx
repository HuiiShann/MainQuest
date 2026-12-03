import React, { useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PixelButton, PixelCard, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { useNotice } from './PixelNoticeModal';
import { askHomeworkQuestion } from '../services/ilmuAi';

const BUTTON_SIZE = 52;

/**
 * Pixel-art Mentor wizard character badge (hat, face, glowing eyes, beard)
 * rendered purely with crisp Views so it looks identical on iOS, Android, and Web.
 */
function MentorAvatarIcon() {
  const theme = useAppTheme();
  return (
    <View style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
      {/* Hat tip */}
      <View style={{ width: 5, height: 3, backgroundColor: '#C4A7FF' }} />
      {/* Hat cone */}
      <View style={{ width: 12, height: 4, backgroundColor: theme.colors.enchanted }} />
      {/* Gold hat band */}
      <View style={{ width: 15, height: 3, backgroundColor: theme.colors.gold }} />
      {/* Hat brim */}
      <View style={{ width: 22, height: 3, backgroundColor: theme.colors.enchantedDeep }} />
      {/* Face with glowing eyes */}
      <View
        style={{
          width: 16,
          height: 7,
          backgroundColor: '#F7D7B5',
          flexDirection: 'row',
          justifyContent: 'space-around',
          alignItems: 'center',
          paddingHorizontal: 3,
        }}
      >
        <View style={{ width: 3, height: 3, backgroundColor: theme.colors.diamond }} />
        <View style={{ width: 3, height: 3, backgroundColor: theme.colors.diamond }} />
      </View>
      {/* White mentor beard */}
      <View style={{ width: 14, height: 4, backgroundColor: '#EAF0FA' }} />
      <View style={{ width: 8, height: 3, backgroundColor: '#CBD8EE' }} />
    </View>
  );
}

function MentorFloatingButton({ onPress }: { onPress: () => void }) {
  const theme = useAppTheme();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [scale] = useState(() => new Animated.Value(1));

  const animateTo = (target: number) => {
    Animated.spring(scale, {
      toValue: target,
      useNativeDriver: true,
      speed: 28,
      bounciness: 8,
    }).start();
  };

  const handleHoverIn = () => {
    setHovered(true);
    if (!pressed) animateTo(1.1);
  };

  const handleHoverOut = () => {
    setHovered(false);
    if (!pressed) animateTo(1);
  };

  const handlePressIn = () => {
    setPressed(true);
    animateTo(0.94);
  };

  const handlePressOut = () => {
    setPressed(false);
    animateTo(hovered ? 1.1 : 1);
  };

  return (
    <Animated.View
      style={{
        position: 'absolute',
        // Sits clear of the bottom nav bar; the dashboard ScrollView adds
        // 120px bottom padding so quest buttons are never covered.
        bottom: 18,
        right: 14,
        transform: [{ scale }],
      }}
    >
      {/* Circular drop shadow */}
      <View
        style={{
          position: 'absolute',
          top: hovered ? 5 : 4,
          left: hovered ? 4 : 3,
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          borderRadius: BUTTON_SIZE / 2,
          backgroundColor: theme.colors.slotShadowBorder,
        }}
      />
      <Pressable
        onPress={onPress}
        onHoverIn={handleHoverIn}
        onHoverOut={handleHoverOut}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityLabel="Ask Homework Mentor"
        accessibilityRole="button"
        style={{
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          borderRadius: BUTTON_SIZE / 2,
          backgroundColor: theme.colors.enchantedDeep,
          borderWidth: 3,
          borderColor: hovered ? theme.colors.gold : theme.colors.enchanted,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: hovered ? theme.colors.gold : theme.colors.enchanted,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: hovered ? 0.65 : 0.3,
          shadowRadius: hovered ? 10 : 4,
          elevation: hovered ? 10 : 6,
          ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
        }}
      >
        <MentorAvatarIcon />
      </Pressable>
    </Animated.View>
  );
}

interface ChatMessageItem {
  role: 'kid' | 'mentor';
  text: string;
}

/**
 * Floating circular Mentor button for Child Mode (bottom-right, just above the
 * bottom navigation bar) that opens the homework-help AI Mentor chat.
 */
export function ChildQuickActions() {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const { bodyText, captionText, hudLabelText } = usePixelStyles();
  const [chatVisible, setChatVisible] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      role: 'mentor',
      text: "Hey hero! Stuck on homework? Ask me anything about it — I'll give you a hint, not the answer.",
    },
  ]);
  const [thinking, setThinking] = useState(false);

  const sendQuestion = async () => {
    const trimmed = question.trim();
    if (!trimmed) {
      notice('TYPE A QUESTION', 'Ask me about your homework first.');
      return;
    }
    setMessages((prev) => [...prev, { role: 'kid', text: trimmed }]);
    setQuestion('');
    setThinking(true);
    try {
      const answer = await askHomeworkQuestion(trimmed);
      setMessages((prev) => [...prev, { role: 'mentor', text: answer }]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <>
      <MentorFloatingButton onPress={() => setChatVisible(true)} />

      <Modal visible={chatVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, paddingTop: 60, paddingBottom: 20, paddingHorizontal: theme.spacing.md }}>
          <View style={{ flex: 1 }}>
            <PixelCard icon="wizard" title="HOMEWORK MENTOR" badge="AI TUTOR" badgeColor={theme.colors.enchanted} style={{ flex: 1, marginBottom: 0 }}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: theme.spacing.sm }}>
                {messages.map((msg, i) => (
                  <View
                    key={i}
                    style={{
                      backgroundColor: msg.role === 'kid' ? theme.colors.slotSurface : theme.colors.enchantedTint,
                      borderWidth: 2,
                      borderColor: theme.colors.outline,
                      padding: theme.spacing.sm,
                      marginBottom: theme.spacing.sm,
                      alignSelf: msg.role === 'kid' ? 'flex-end' : 'flex-start',
                      maxWidth: '85%',
                    }}
                  >
                    <Text style={[hudLabelText, { color: msg.role === 'kid' ? theme.colors.gold : theme.colors.enchanted, marginBottom: 2 }]}>
                      {msg.role === 'kid' ? 'YOU' : 'MENTOR'}
                    </Text>
                    <Text style={[bodyText, { color: theme.colors.textPrimary }]}>{msg.text}</Text>
                  </View>
                ))}
                {thinking ? (
                  <View style={{ alignSelf: 'flex-start', padding: theme.spacing.sm }}>
                    <ActivityIndicator color={theme.colors.enchanted} />
                    <Text style={[captionText, { color: theme.colors.textMuted, marginTop: 4 }]}>MENTOR IS THINKING...</Text>
                  </View>
                ) : null}
              </ScrollView>
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder="Type your homework question..."
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  bodyText,
                  {
                    backgroundColor: theme.colors.slotSurface,
                    borderWidth: 2,
                    borderColor: theme.colors.outline,
                    color: theme.colors.textPrimary,
                    padding: theme.spacing.sm,
                    marginBottom: theme.spacing.sm,
                  },
                ]}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                  <PixelButton label="✕ CLOSE" onPress={() => setChatVisible(false)} color={theme.colors.redstone} style={{ marginBottom: 0 }} />
                </View>
                <View style={{ flex: 2 }}>
                  <PixelButton label="SEND" onPress={sendQuestion} color={theme.colors.enchanted} disabled={thinking} style={{ marginBottom: 0 }} />
                </View>
              </View>
            </PixelCard>
          </View>
          {/* Fires from the chat's SEND, so it renders inside the chat Modal. */}
          {noticeElement}
        </View>
      </Modal>
    </>
  );
}