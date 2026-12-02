import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { PixelButton, PixelCard, usePixelStyles } from './PixelCard';
import { PixelIcon } from './PixelIcon';
import { useAppTheme } from '../theme/ThemeContext';
import { askHomeworkQuestion } from '../services/ilmuAi';


interface FloatingButtonProps {
  icon: Parameters<typeof PixelIcon>[0]['name'];
  label: string;
  color: string;
  onPress: () => void;
}

function FloatingButton({ icon, label, color, onPress }: FloatingButtonProps) {
  const theme = useAppTheme();
  return (
    // Hard-offset shadow block: the pixel-art way to make a button float.
    <View style={{ position: 'absolute', bottom: 100, right: theme.spacing.md }}>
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
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <PixelIcon name={icon} size={16} style={{ marginRight: theme.spacing.sm }} />
        <Text
          onPress={onPress}
          style={{
            fontFamily: theme.typography.mono,
            fontSize: theme.typography.body,
            fontWeight: '700',
            color: theme.colors.onAccent,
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

/**
 * Floating quick-action button for Child Mode: opens the homework-help
 * chatbot. (The timer moved to the nav bar's TIMER tab.)
 */
export function ChildQuickActions() {
  const theme = useAppTheme();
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
      <FloatingButton icon="question_mark" label="ASK" color={theme.colors.enchanted} onPress={() => setChatVisible(true)} />

      <Modal visible={chatVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, paddingTop: 60, paddingBottom: 20, paddingHorizontal: theme.spacing.md }}>
          <View style={{ flex: 1 }}>
            <PixelCard icon="wizard" title="HOMEWORK MENTOR" badge="AI TUTOR" badgeColor={theme.colors.enchanted} style={{ flex: 1, marginBottom: 0 }}>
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
                  <PixelButton label="SEND" onPress={sendQuestion} color={theme.colors.enchanted} disabled={thinking} style={{ marginBottom: 0 }} />
                </View>
              </View>
            </PixelCard>
          </View>
        </View>
      </Modal>
    </>
  );
}
