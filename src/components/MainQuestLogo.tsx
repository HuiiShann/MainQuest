import React from 'react';
import { Image, Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { usePixelStyles } from './PixelCard';

const LOGO_BLUE = require('../../assets/icon_logo/logo-blue.png');
const LOGO_PINK = require('../../assets/icon_logo/logo-pink.png');

/**
 * MainQuest logo — the "Study Console" brand mark (handheld console with
 * open-book screen + MAIN QUEST wordmark). Two variants match the app themes:
 * deep-blue on dark navy (default) and light pink on pastel pink.
 */
export function MainQuestLogo({ tagline, size = 220 }: { tagline?: string; size?: number }) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  const source = theme.name === 'pink' ? LOGO_PINK : LOGO_BLUE;
  return (
    <View style={{ alignItems: 'center' }}>
      <Image
        source={source}
        // The PNG has its own square backdrop; round it so it reads as an app tile.
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.2), overflow: 'hidden' }}
        resizeMode="contain"
        accessibilityLabel="MainQuest logo"
      />
      {tagline ? (
        <Text style={[hudLabelText, { marginTop: theme.spacing.xs, letterSpacing: 2 }]}>{tagline}</Text>
      ) : null}
    </View>
  );
}
