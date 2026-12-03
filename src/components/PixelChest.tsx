import React from 'react';
import { Text, View } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

/** Visual tier of a milestone chest — each tier renders a bigger sprite. */
export type ChestTier = 'small' | 'medium' | 'large' | 'grand';

/**
 * Chest milestone state. All chests render in their full-color sprite look;
 * `ready` adds a gold glow frame, `claimed` shows a check indicator.
 */
export type ChestStatus = 'locked' | 'ready' | 'claimed';

// Milestone chest sprites (Image 1, top row):
//   small  — brown wood chest with silver lock (10x8)
//   medium — purple/silver chest (12x9)
//   large  — red/gold chest (14x10)
//   grand  — blue/gold grand chest with cyan diamond emblem (16x12)
const CHEST_SMALL = [
  '..KKKKKK..',
  '.KWWLLWWK.',
  'KWWLLLLWWK',
  'KPPPPPPPPK',
  'KPPSSSSPPK',
  'KPPSHHSPPK',
  'KPPSSSSPPK',
  '.KKKKKKKK.',
];

const CHEST_MEDIUM = [
  '..KKKKKKKK..',
  '.KWWLLLLWWK.',
  'KWWLLLLLLWWK',
  'KUUUUUUUUUUK',
  'KUUMMMMMMUUK',
  'KUUMSHHSMUUK',
  'KUUMMMMMMUUK',
  'KUUUUUUUUUUK',
  '.KKKKKKKKKK.',
];

const CHEST_LARGE = [
  '..KKKKKKKKKK..',
  '.KWWGGGGGGWWK.',
  'KWWGGGGGGGGWWK',
  'KRRRRRRRRRRRRK',
  'KRRGGGGGGGGRK.',
  'KRRGSSHHSSGRK.',
  'KRRGSSHHSSGRK.',
  'KRRGGGGGGGGRK.',
  'KRRRRRRRRRRRK.',
  '.KKKKKKKKKKK..',
];

const CHEST_GRAND = [
  '...KKKKKKKKKK...',
  '..KWWGGGGGGWWK..',
  '.KWWGGGGGGGGWWK.',
  'KWWGGGGGGGGGGWWK',
  'KBBBBBBBBBBBBBBK',
  'KBBGGGGGGGGGGBBK',
  'KBBGKCCPPCCKGBBK',
  'KBBGCCPPPCCGBBK.',
  'KBBGCCPPPCCGBBK.',
  'KBBGKCCPPCCKGBBK',
  'KBBGGGGGGGGGGBBK',
  'KBBBBBBBBBBBBBBK',
  '.KKKKKKKKKKKKK..',
];

const CHEST_SPRITES: Record<ChestTier, string[]> = {
  small: CHEST_SMALL,
  medium: CHEST_MEDIUM,
  large: CHEST_LARGE,
  grand: CHEST_GRAND,
};

// Base palettes per tier — locked/claimed variants are derived below.
const TIER_PALETTES: Record<ChestTier, Record<string, string>> = {
  // Brown wood chest, light trim, silver lock.
  small: {
    K: '#0B0D0F',
    W: '#9C6B33', // wood highlight
    L: '#C98A3A', // wood fill
    P: '#7A4A1E', // body wood
    S: '#D9D9D9', // silver lock plate
    H: '#4A4A4A', // keyhole
  },
  // Purple/silver chest.
  medium: {
    K: '#0B0D0F',
    W: '#D9D9D9', // silver trim
    L: '#AFAFAF', // silver band shading
    U: '#7C5CBF', // purple body
    M: '#9F83D9', // purple highlight band
    S: '#E8F4FF', // silver lock plate
    H: '#4A4A4A', // keyhole
  },
  // Red/gold chest.
  large: {
    K: '#0B0D0F',
    W: '#FFE84D', // gold trim highlight
    G: '#F7B11A', // gold bands
    R: '#D24A43', // red body
    S: '#FFD666', // gold lock plate
    H: '#8A5A08', // keyhole
  },
  // Blue/gold grand chest with cyan diamond emblem.
  grand: {
    K: '#0B0D0F',
    W: '#FFE84D', // gold trim highlight
    G: '#F7B11A', // gold bands
    B: '#2E6FD8', // blue body
    C: '#4FC3F7', // cyan diamond
    P: '#A5E8FF', // diamond light facet
  },
};

interface PixelChestProps {
  tier: ChestTier;
  status: ChestStatus;
  /** Rendered height in dp; width follows the sprite ratio. */
  size?: number;
}

/**
 * Pixel-art milestone chest for daily check-ins. Every chest renders in its
 * full-color sprite; ready-to-claim chests get a gold glow frame and a
 * "CLAIM" tag, claimed chests show a ✓ indicator.
 */
export function PixelChest({ tier, status, size = 32 }: PixelChestProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  const rows = CHEST_SPRITES[tier];
  const cellSize = size / rows.length;
  const ready = status === 'ready';
  const claimed = status === 'claimed';

  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          backgroundColor: ready ? theme.colors.goldDeep : 'transparent',
          borderWidth: ready ? 2 : 0,
          borderColor: theme.colors.gold,
          paddingHorizontal: 2,
          paddingVertical: 1,
        }}
      >
        <PixelSprite rows={rows} palette={TIER_PALETTES[tier]} cellSize={cellSize} />
      </View>
      {claimed ? (
        <Text style={[hudLabelText, { color: theme.colors.emerald, marginTop: 1 }]}>✓</Text>
      ) : null}
      {ready ? (
        <Text style={[hudLabelText, { color: theme.colors.gold, marginTop: 1 }]}>CLAIM</Text>
      ) : null}
    </View>
  );
}
