import React, { useEffect, useState } from 'react';
import { Animated, Text } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { useAppTheme } from '../theme/ThemeContext';
import { MainQuestLogo } from '../components/MainQuestLogo';
import { usePixelStyles } from '../components/PixelCard';

const SPLASH_MS = 2000;

interface LogoSplashScreenProps {
  onFinished: () => void;
}

/**
 * First entry screen: centered MainQuest logo on the canvas background,
 * then a 500ms fade-out into role selection.
 */
export function LogoSplashScreen({ onFinished }: LogoSplashScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  // Animated.Value is a stable imperative handle — lazy useState keeps it
  // out of refs while still creating it exactly once.
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onFinished();
      });
    }, SPLASH_MS);
    return () => clearTimeout(timer);
  }, [opacity, onFinished]);

  return (
    <Animated.View
      style={{
        flex: 1,
        backgroundColor: theme.colors.canvas,
        justifyContent: 'center',
        alignItems: 'center',
        opacity,
      }}
    >
      <ExpoStatusBar style={theme.statusBarStyle} />
      <MainQuestLogo />
      <Text style={[hudLabelText, { marginTop: theme.spacing.xl, letterSpacing: 2, color: theme.colors.textMuted }]}>
        LOADING QUEST...
      </Text>
    </Animated.View>
  );
}
