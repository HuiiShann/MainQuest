import React, { useEffect, useState } from 'react';
import { Animated, Easing, SafeAreaView, ScrollView, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { usePixelStyles, PixelButton, PixelCard, PixelSlot } from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { UserRole } from '../types/database';
import { MainQuestLogo } from '../components/MainQuestLogo';


const FULL_TAGLINE = "WHO'S PLAYING TODAY?";

interface RoleSelectionScreenProps {
  onSelectRole: (role: UserRole) => void;
}

/**
 * Entry step 2: logo gently fades in centered, glides upward into place, then
 * the tagline types out character-by-character as the role card floats in.
 */
export function RoleSelectionScreen({ onSelectRole }: RoleSelectionScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();

  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoTranslateY] = useState(() => new Animated.Value(115));
  const [contentOpacity] = useState(() => new Animated.Value(0));
  const [contentTranslateY] = useState(() => new Animated.Value(12));
  const [typedCount, setTypedCount] = useState(0);

  useEffect(() => {
    let typeTimer: ReturnType<typeof setInterval> | null = null;
    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const anim = Animated.sequence([
      // 1. Logo slowly fades in (渐显) at the middle of the screen
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 850,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.delay(450),
      // 2. Logo glides upward into its header position
      Animated.timing(logoTranslateY, {
        toValue: 0,
        duration: 750,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(120),
    ]);

    const floatIn = Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslateY, {
        toValue: 0,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (!finished || cancelled) return;
      // 3. Type "WHO'S PLAYING TODAY?" one character at a time, wait 1s, then float in the card
      let count = 0;
      typeTimer = setInterval(() => {
        if (cancelled) return;
        count += 1;
        setTypedCount(count);
        if (count >= FULL_TAGLINE.length) {
          if (typeTimer) {
            clearInterval(typeTimer);
            typeTimer = null;
          }
          // 4. Pause 1.5 seconds before floating in CHOOSE YOUR ROLE
          delayTimer = setTimeout(() => {
            if (!cancelled) floatIn.start();
          }, 1500);
        }
      }, 55);
    });

    return () => {
      cancelled = true;
      anim.stop();
      floatIn.stop();
      if (typeTimer) clearInterval(typeTimer);
      if (delayTimer) clearTimeout(delayTimer);
    };
  }, [logoOpacity, logoTranslateY, contentOpacity, contentTranslateY]);

  const typedTagline = typedCount > 0 ? FULL_TAGLINE.slice(0, typedCount) : ' ';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
      <StatusBar style={theme.statusBar} />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <Animated.View
          style={{
            alignItems: 'center',
            marginBottom: theme.spacing.xl,
            opacity: logoOpacity,
            transform: [{ translateY: logoTranslateY }],
          }}
        >
          <MainQuestLogo tagline={typedTagline} />
        </Animated.View>

        <Animated.View
          style={{
            opacity: contentOpacity,
            transform: [{ translateY: contentTranslateY }],
          }}
        >
          <PixelCard title="CHOOSE YOUR ROLE" badge="START" badgeColor={theme.gold}>
            <PixelSlot>
              <Text style={hudLabelText}>Turn homework into RPG quests, earn game minutes.</Text>
            </PixelSlot>
            <PixelButton
              icon="pixel_monster" label="CHILD"
              onPress={() => onSelectRole('child')}
              color={theme.emerald}
              textStyle={{ fontSize: 16 }}
            />
            <PixelButton
              icon="shield" label="PARENT"
              onPress={() => onSelectRole('parent')}
              color={theme.enchanted}
              textStyle={{ fontSize: 16 }}
            />
          </PixelCard>

          <Text style={[hudLabelText, { textAlign: 'center', marginTop: theme.spacing.sm, letterSpacing: 1 }]}>
            MAINQUEST · ANTI-GAMING-ADDICTION COMPANION
          </Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
