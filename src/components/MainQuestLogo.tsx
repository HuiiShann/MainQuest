import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { usePixelStyles } from './PixelCard';


/**
 * MainQuestLogo — PLACEHOLDER LOGO.
 *
 * Replace the <PixelEmblem> below with an <Image source={...}> when the
 * custom logo asset is ready; keep the "MAINQUEST" title + tagline block
 * or move it into the image as needed.
 */

interface PixelEmblemProps {
  cellSize?: number;
}

/** 9x9 pixel gem/badge emblem built from plain Views (no image asset). */
function PixelEmblem({ cellSize = 18 }: PixelEmblemProps) {
  const theme = useAppTheme();
  const size = 9;
  const half = 4;
  const cells: { key: string; color: string }[] = [];
  for (let row = 0; row < size; row++) {
    const reach = row <= half ? row : size - 1 - row; // diamond shape
    for (let col = 0; col < size; col++) {
      if (Math.abs(col - half) > reach) continue;
      const lightEdge = row <= 1 && col <= half; // top-left facet highlight
      const darkEdge = row >= half + 2;
      const color = lightEdge ? '#7FD4E8' : darkEdge ? theme.colors.diamondDeep : theme.colors.diamond;
      cells.push({ key: `${row}-${col}`, color });
    }
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: size * cellSize, height: size * cellSize }}>
      {cells.map(({ key, color }) => (
        <View
          key={key}
          style={{
            width: cellSize,
            height: cellSize,
            backgroundColor: color,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,0.25)',
            borderBottomWidth: 1,
            borderBottomColor: 'rgba(0,0,0,0.35)',
          }}
        />
      ))}
    </View>
  );
}

export function MainQuestLogo({ tagline = 'DEFEAT HOMEWORK · EARN PLAY' }: { tagline?: string }) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  return (
    <View style={{ alignItems: 'center' }}>
      <PixelEmblem />
      <Text
        style={{
          fontFamily: theme.typography.mono,
          fontSize: 28,
          fontWeight: '700',
          letterSpacing: 4,
          color: theme.colors.textPrimary,
          marginTop: theme.spacing.lg,
        }}
      >
        MAINQUEST
      </Text>
      <Text style={[hudLabelText, { marginTop: theme.spacing.xs, letterSpacing: 2 }]}>{tagline}</Text>
    </View>
  );
}
