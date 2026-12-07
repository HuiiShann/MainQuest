import { useSafeInsets } from './AppSafeArea';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  useWindowDimensions,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PixelButton, PixelCard, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/hudTheme';
import { useNotice } from './PixelNoticeModal';
import { askHomeworkQuestion } from '../services/ilmuAi';

/**
 * Matches inline Markdown spans in order of precedence:
 *   ***bold italic***, **bold**, *italic*, `code`
 * Requires non-space edges inside asterisks so math like "3 * 4 = 12" stays untouched.
 */
const INLINE_MD_SOURCE =
  '(\\*\\*\\*(?=\\S)(?:[^*]+?\\S|\\S)\\*\\*\\*|\\*\\*(?=\\S)(?:(?:(?!\\*\\*).)+?\\S|\\S)\\*\\*|\\*(?=\\S)(?:[^*]+?\\S|\\S)\\*|`[^`]+`)';

/** Render simple Markdown (**bold**, *italic*, ***both***, `code`, bullets, headings) as real styled Text spans. */
function FormattedChatText({
  text,
  baseStyle,
  codeBg,
}: {
  text: string;
  baseStyle: object;
  codeBg: string;
}) {
  const lines = text.split('\n');
  return (
    <Text style={baseStyle}>
      {lines.map((rawLine, lineIdx) => {
        const headingMatch = /^\s*#{1,6}\s+(.*)$/.exec(rawLine);
        const isHeading = Boolean(headingMatch);
        // Turn Markdown list markers ("* item" or "- item") into clean bullets
        // before inline parsing so the leading "*" is never treated as italic.
        const line = headingMatch
          ? headingMatch[1]
          : rawLine.replace(/^(\s*)[*-]\s+/, '$1• ');

        const parts: React.ReactNode[] = [];
        const inlineRe = new RegExp(INLINE_MD_SOURCE, 'g');
        let lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = inlineRe.exec(line)) !== null) {
          if (match.index > lastIndex) {
            parts.push(line.slice(lastIndex, match.index));
          }
          const token = match[0];
          const key = `${lineIdx}-${match.index}`;
          if (token.startsWith('***') && token.endsWith('***')) {
            parts.push(
              <Text key={key} style={{ fontFamily: fonts.bodyBoldItalic }}>
                {token.slice(3, -3)}
              </Text>,
            );
          } else if (token.startsWith('**') && token.endsWith('**')) {
            parts.push(
              <Text key={key} style={{ fontFamily: fonts.bodyBold }}>
                {token.slice(2, -2)}
              </Text>,
            );
          } else if (token.startsWith('*') && token.endsWith('*')) {
            parts.push(
              <Text
                key={key}
                style={{
                  fontFamily: isHeading ? fonts.bodyBoldItalic : fonts.bodyItalic,
                }}
              >
                {token.slice(1, -1)}
              </Text>,
            );
          } else if (token.startsWith('`') && token.endsWith('`')) {
            parts.push(
              <Text key={key} style={{ fontFamily: fonts.px, backgroundColor: codeBg }}>
                {` ${token.slice(1, -1)} `}
              </Text>,
            );
          } else {
            parts.push(token);
          }
          lastIndex = inlineRe.lastIndex;
        }
        if (lastIndex < line.length) {
          parts.push(line.slice(lastIndex));
        }
        const suffix = lineIdx < lines.length - 1 ? '\n' : '';
        if (isHeading) {
          return (
            <Text key={lineIdx} style={{ fontFamily: fonts.bodyBold }}>
              {parts}
              {suffix}
            </Text>
          );
        }
        return (
          <React.Fragment key={lineIdx}>
            {parts}
            {suffix}
          </React.Fragment>
        );
      })}
    </Text>
  );
}

const BUTTON_SIZE = 58;

/**
 * Pixel-art Mentor wizard character badge (hat, face, glowing eyes, beard)
 * rendered purely with crisp Views so it looks identical on iOS, Android, and Web.
 */
function MentorAvatarIcon() {
  const theme = useAppTheme();
  const isPink = theme.name === 'pink';
  return (
    <View style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
      {/* Hat tip */}
      <View style={{ width: 5, height: 3, backgroundColor: isPink ? theme.primary : theme.english.fg }} />
      {/* Hat cone */}
      <View style={{ width: 12, height: 4, backgroundColor: isPink ? '#F472B6' : theme.enchanted }} />
      {/* Gold hat band */}
      <View style={{ width: 15, height: 3, backgroundColor: theme.gold }} />
      {/* Hat brim */}
      <View style={{ width: 22, height: 3, backgroundColor: isPink ? '#DB2777' : theme.enchantedDeep }} />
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
        <View style={{ width: 3, height: 3, backgroundColor: theme.primary }} />
        <View style={{ width: 3, height: 3, backgroundColor: theme.primary }} />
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
  // Gentle idle bob so the mentor is noticeable, and drag-to-move so it never
  // blocks what the child is looking at (e.g. the story map or a boss fight).
  const [bob] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -6, duration: 900, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);
  const [pan] = useState(() => new Animated.ValueXY());
  const win = useWindowDimensions();
  const insets = useSafeInsets();
  const [panHandlers, setPanHandlers] = useState<object>({});
  // Built in an effect so it can close over the live screen size: the button may
  // travel from its resting corner (bottom 16 / right 16) to the opposite edges only.
  // Fixed travel range from the resting corner; the button can never leave the screen.
  const minX = -Math.max(1, win.width - BUTTON_SIZE - 32);
  const minY = -Math.max(1, win.height - BUTTON_SIZE - 32 - insets.top - insets.bottom - 8);
  useEffect(() => {
    let x = 0;
    let y = 0;
    const idX = pan.x.addListener(({ value }) => {
      x = value;
    });
    const idY = pan.y.addListener(({ value }) => {
      y = value;
    });
    const responder = PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,
      onPanResponderGrant: () => {
        pan.extractOffset();
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: () => {
        pan.flattenOffset();
        // Snap back inside the screen if it was dragged past an edge.
        const cx = Math.min(0, Math.max(minX, x));
        const cy = Math.min(0, Math.max(minY, y));
        if (cx !== x || cy !== y) {
          Animated.spring(pan, { toValue: { x: cx, y: cy }, useNativeDriver: false, bounciness: 6 }).start();
        }
      },
    });
    // The responder depends on the live window size, so it can only exist after layout.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPanHandlers(responder.panHandlers);
    return () => {
      pan.x.removeListener(idX);
      pan.y.removeListener(idY);
    };
  }, [pan, minX, minY]);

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

  const isPink = theme.name === 'pink';
  const btnBg = isPink
    ? hovered
      ? '#F9A8D4'
      : theme.panelInner
    : hovered
      ? theme.english.fg
      : theme.enchantedDeep;
  const btnBorder = hovered ? theme.gold : isPink ? theme.primary : theme.enchanted;
  const shadowOffset = hovered ? 4 : 3;
  return (
    <Animated.View
      {...panHandlers}
      style={{
        position: 'absolute',
        // Sits clear of the bottom nav bar; the dashboard ScrollView adds
        // 120px bottom padding so quest buttons are never covered.
        bottom: 16,
        right: 16,
        width: BUTTON_SIZE,
        height: BUTTON_SIZE,
        // Drag is JS-driven and clamped to the screen; bob/scale are native-driven and live on
        // the inner view, because one node cannot mix both drivers (that throws on drag).
        transform: [
          { translateX: pan.x.interpolate({ inputRange: [minX, 0], outputRange: [minX, 0], extrapolate: 'clamp' }) },
          { translateY: pan.y.interpolate({ inputRange: [minY, 0], outputRange: [minY, 0], extrapolate: 'clamp' }) },
        ],
      }}
    >
      <Animated.View style={{ width: BUTTON_SIZE, height: BUTTON_SIZE, transform: [{ translateY: bob }, { scale }] }}>
      {/* Circular drop shadow aligned directly behind the button */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: shadowOffset,
          left: shadowOffset - 1,
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          borderRadius: BUTTON_SIZE / 2,
          backgroundColor: theme.slotShadowBorder,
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
          backgroundColor: btnBg,
          borderWidth: 3,
          borderColor: btnBorder,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: btnBorder,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: hovered ? 0.65 : 0.3,
          shadowRadius: hovered ? 10 : 4,
          elevation: hovered ? 10 : 6,
          ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
        }}
      >
        <View style={{ transform: [{ scale: 1.3 }] }}>
          <MentorAvatarIcon />
        </View>
      </Pressable>
      </Animated.View>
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
  const safe = useSafeInsets();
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

      <Modal visible={chatVisible} transparent animationType="slide" onRequestClose={() => setChatVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1, backgroundColor: theme.overlayScrim, paddingTop: Math.max(60, safe.top + 16), paddingBottom: 20 + safe.bottom, paddingHorizontal: theme.spacing.md }}
        >
          <View style={{ flex: 1 }}>
            <PixelCard icon="wizard" title="HOMEWORK MENTOR" badge="AI TUTOR" badgeColor={theme.enchanted} style={{ flex: 1, marginBottom: 0 }}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: theme.spacing.sm }}>
                {messages.map((msg, i) => {
                  const isPink = theme.name === 'pink';
                  const bubbleBg =
                    msg.role === 'kid'
                      ? theme.slotSurface
                      : isPink
                        ? '#F3E8FF'
                        : theme.enchantedDeep;
                  const speakerColor =
                    msg.role === 'kid'
                      ? theme.goldText
                      : isPink
                        ? '#6D28D9'
                        : theme.enchanted;
                  return (
                    <View
                      key={i}
                      style={{
                        backgroundColor: bubbleBg,
                        borderWidth: 2,
                        borderColor: msg.role === 'kid' ? theme.outline : theme.enchanted,
                        borderRadius: 8,
                        padding: theme.spacing.sm,
                        marginBottom: theme.spacing.sm,
                        alignSelf: msg.role === 'kid' ? 'flex-end' : 'flex-start',
                        maxWidth: '85%',
                      }}
                    >
                      <Text style={[hudLabelText, { color: speakerColor, marginBottom: 2 }]}>
                        {msg.role === 'kid' ? 'YOU' : 'MENTOR'}
                      </Text>
                      <FormattedChatText
                        text={msg.text}
                        baseStyle={[bodyText, { color: theme.textPrimary }]}
                        codeBg={isPink ? 'rgba(109, 40, 217, 0.12)' : 'rgba(255, 255, 255, 0.12)'}
                      />
                    </View>
                  );
                })}
                {thinking ? (
                  <View style={{ alignSelf: 'flex-start', padding: theme.spacing.sm }}>
                    <ActivityIndicator color={theme.enchanted} />
                    <Text style={[captionText, { color: theme.textMuted, marginTop: 4 }]}>MENTOR IS THINKING...</Text>
                  </View>
                ) : null}
              </ScrollView>
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder="Type your homework question..."
                placeholderTextColor={theme.textMuted}
                style={[
                  bodyText,
                  {
                    backgroundColor: theme.slotSurface,
                    borderWidth: 2,
                    borderColor: theme.outline,
                    color: theme.textPrimary,
                    padding: theme.spacing.sm,
                    marginBottom: theme.spacing.sm,
                  },
                ]}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                  <PixelButton icon="cross" label="Close" onPress={() => setChatVisible(false)} color={theme.danger} style={{ marginBottom: 0 }} />
                </View>
                <View style={{ flex: 2 }}>
                  <PixelButton label="Send" onPress={sendQuestion} color={theme.enchanted} disabled={thinking} style={{ marginBottom: 0 }} />
                </View>
              </View>
            </PixelCard>
          </View>
          {/* Fires from the chat's SEND, so it renders inside the chat Modal. */}
          {noticeElement}
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}