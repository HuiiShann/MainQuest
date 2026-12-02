import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { PixelButton, PixelCard, bodyText, captionText, hudLabelText, hudTitleText } from './PixelCard';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
import { askHomeworkQuestion } from '../services/ilmuAi';

const theme = PixelDarkTheme;

interface FloatingButtonProps {
  label: string;
  color: string;
  onPress: () => void;
  position: { bottom: number; left?: number; right?: number };
}

function FloatingButton({ label, color, onPress, position }: FloatingButtonProps) {
  return (
    // Hard-offset shadow block: the pixel-art way to make a button float.
    <View style={{ position: 'absolute', bottom: position.bottom, left: position.left, right: position.right }}>
      <View
        style={{
          position: 'absolute',
          top: 4,
          left: 4,
          right: -4,
          bottom: -4,
          backgroundColor: theme.colors.slotShadowBorder,
        }}
      />
      <View
        style={{
          backgroundColor: color,
          borderWidth: 2,
          borderColor: theme.colors.outline,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          minWidth: 84,
          alignItems: 'center',
        }}
      >
        <Text
          onPress={onPress}
          style={{
            fontFamily: theme.typography.mono,
            fontSize: theme.typography.body,
            fontWeight: '700',
            color: '#0A1428',
          }}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

interface ChatMessageItem {
  role: 'kid' | 'mentor';
  text: string;
}

interface ChildQuickActionsProps {
  /** Opens the focus/game-time shield popup (owned by the dashboard screen). */
  onOpenTimer: () => void;
}

/**
 * Two floating quick-action buttons for Child Mode: bottom-right timer pops
 * the Focus & Playtime shield; bottom-left opens the homework-help chatbot.
 */
export function ChildQuickActions({ onOpenTimer }: ChildQuickActionsProps) {
  const [chatVisible, setChatVisible] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      role: 'mentor',
      text: "Hey hero! Stuck on homework? Ask me anything about it — I'll give you a hint, not the answer. 🧙",
    },
  ]);
  const [thinking, setThinking] = useState(false);

  const sendQuestion = async () => {
    const trimmed = question.trim();
    if (!trimmed) {
      Alert.alert('TYPE A QUESTION', 'Ask me about your homework first.');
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
      <FloatingButton label="❓ ASK" color={theme.colors.enchanted} position={{ bottom: 100, left: theme.spacing.md }} onPress={() => setChatVisible(true)} />
      <FloatingButton label="⏱ TIMER" color={theme.colors.gold} position={{ bottom: 100, right: theme.spacing.md }} onPress={onOpenTimer} />

      <Modal visible={chatVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, paddingTop: 60, paddingBottom: 20, paddingHorizontal: theme.spacing.md }}>
          <View style={{ flex: 1 }}>
            <PixelCard title="🧙 HOMEWORK MENTOR" badge="AI TUTOR" badgeColor={theme.colors.enchanted} style={{ flex: 1, marginBottom: 0 }}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: theme.spacing.sm }}>
                {messages.map((msg, i) => (
                  <View
                    key={i}
                    style={{
                      backgroundColor: msg.role === 'kid' ? theme.colors.slotSurface : theme.colors.enchantedDeep,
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
                  <PixelButton label="📨 SEND" onPress={sendQuestion} color={theme.colors.enchanted} disabled={thinking} style={{ marginBottom: 0 }} />
                </View>
              </View>
            </PixelCard>
          </View>
        </View>
      </Modal>
    </>
  );
}
