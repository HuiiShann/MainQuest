import { SafeAreaView } from '../components/AppSafeArea';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, ScrollView, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { usePixelStyles, PixelButton, PixelCard, PixelSlot } from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { UserRole } from '../types/database';
import { MainQuestLogo } from '../components/MainQuestLogo';


const FULL_TAGLINE = "WHO'S PLAYING TODAY?";

interface RoleSelectionScreenProps {
  onSelectRole: (role: UserRole) => void;
  /** Open the pre-filled sample account for a role (no sign-in). Hidden when omitted. */
  onTryDemo?: (role: UserRole) => void;
}

/**
 * Entry step 2: logo starts centered (continuing from splash) and immediately
 * glides upward into place, then the tagline types out, pauses 1.5s, and the
 * role-selection card floats in.
 */
export function RoleSelectionScreen({ onSelectRole, onTryDemo }: RoleSelectionScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();

  const [logoTranslateY] = useState(() => new Animated.Value(115));
  const [contentOpacity] = useState(() => new Animated.Value(0));
  const [contentTranslateY] = useState(() => new Animated.Value(12));
  const [typedCount, setTypedCount] = useState(0);

  useEffect(() => {
    let typeTimer: ReturnType<typeof setInterval> | null = null;
    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    // 1. Logo immediately glides upward from center into its header position
    const moveUp = Animated.timing(logoTranslateY, {
      toValue: 0,
      duration: 750,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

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

    moveUp.start(({ finished }) => {
      if (!finished || cancelled) return;
      // 2. Type "WHO'S PLAYING TODAY?" one character at a time, then float in the card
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
          // 3. Short beat, then float in CHOOSE YOUR ROLE (a long pause made
          //    the buttons feel missing after logging out).
          delayTimer = setTimeout(() => {
            if (!cancelled) floatIn.start();
          }, 250);
        }
      }, 35);
    });

    return () => {
      cancelled = true;
      moveUp.stop();
      floatIn.stop();
      if (typeTimer) clearInterval(typeTimer);
      if (delayTimer) clearTimeout(delayTimer);
    };
  }, [logoTranslateY, contentOpacity, contentTranslateY]);

  const typedTagline = typedCount > 0 ? FULL_TAGLINE.slice(0, typedCount) : ' ';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
      <StatusBar style={theme.statusBar} />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <Animated.View
          style={{
            alignItems: 'center',
            marginBottom: theme.spacing.xl,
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
              icon="pixel_monster" label="Child"
              onPress={() => onSelectRole('child')}
              color={theme.success}
              textStyle={{ fontSize: 16 }}
            />
            <PixelButton
              icon="shield" label="Guardian"
              onPress={() => onSelectRole('parent')}
              color={theme.enchanted}
              textStyle={{ fontSize: 16 }}
            />
          </PixelCard>

          {onTryDemo ? (
            <PixelCard title="TRY DEMO" badge="NO SIGN-IN" badgeColor={theme.diamond}>
              <PixelSlot>
                <Text style={hudLabelText}>
                  Explore a ready-made account with sample quests, rewards and a story map. Nothing is saved to your real account.
                </Text>
              </PixelSlot>
              <PixelButton
                icon="pixel_monster" label="Demo Hero"
                onPress={() => onTryDemo('child')}
                color={theme.diamond}
                textStyle={{ fontSize: 16 }}
              />
              <PixelButton
                icon="shield" label="Demo Guardian"
                onPress={() => onTryDemo('parent')}
                color={theme.diamond}
                textStyle={{ fontSize: 16 }}
              />
            </PixelCard>
          ) : null}

          <Text style={[hudLabelText, { textAlign: 'center', marginTop: theme.spacing.sm, letterSpacing: 1 }]}>
            MAINQUEST · ANTI-GAMING-ADDICTION COMPANION
          </Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
