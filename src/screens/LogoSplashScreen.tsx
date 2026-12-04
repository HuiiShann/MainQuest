import React, { useEffect, useState } from 'react';
import { Animated, Easing, Text } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { useAppTheme } from '../theme/ThemeContext';
import { MainQuestLogo } from '../components/MainQuestLogo';
import { usePixelStyles } from '../components/PixelCard';

const HOLD_MS = 1200;

interface LogoSplashScreenProps {
  onFinished: () => void;
}

/**
 * First entry screen: centered MainQuest logo fades in smoothly on the canvas
 * background, holds briefly, then fades out into role selection.
 */
export function LogoSplashScreen({ onFinished }: LogoSplashScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.94));

  useEffect(() => {
    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 750,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 750,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(HOLD_MS),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 450,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (finished) onFinished();
    });

    return () => anim.stop();
  }, [opacity, scale, onFinished]);

  return (
    <Animated.View
      style={{
        flex: 1,
        backgroundColor: theme.canvas,
        justifyContent: 'center',
        alignItems: 'center',
        opacity,
        transform: [{ scale }],
      }}
    >
      <ExpoStatusBar style={theme.statusBar} />
      <MainQuestLogo />
      <Text style={[hudLabelText, { marginTop: theme.spacing.xl, letterSpacing: 2, color: theme.textMuted }]}>
        LOADING QUEST...
      </Text>
    </Animated.View>
  );
}
