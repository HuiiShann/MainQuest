import React from 'react';
import { Text, View } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

/** Visual tier of a milestone chest — each tier renders a bigger sprite. */
export type ChestTier = 'small' | 'medium' | 'large' | 'grand';

/** Locked (gray wood), ready (gold highlight), or claimed (dimmed + check). */
export type ChestStatus = 'locked' | 'ready' | 'claimed';

const CHEST_SPRITES: Record<ChestTier, string[]> = {
  // 10x8 small chest
  small: [
    '..KKKKKK..',
    '.KLLLLLLK.',
    'KLMMLMMMLK',
    'KWWWWWWWWK',
    'KWWKGGKWWK',
    'KWWKGGKWWK',
    'KWWWWWWWWK',
    '.KKKKKKKK.',
  ],
  // 12x9 medium chest
  medium: [
    '..KKKKKKKK..',
    '.KLLLLLLLLK.',
    'KLMMLMMMMLK',
    'KWWWWWWWWWWK',
    'KWWKGGGGKWWK',
    'KWWKGGGGKWWK',
    'KWWKKKKKKWWK',
    'KWWWWWWWWWWK',
    '.KKKKKKKKKK.',
  ],
  // 14x10 large chest
  large: [
    '...KKKKKKKK...',
    '..KLLLLLLLLK..',
    '.KLLLLLLLLLLK.',
    'KLMMLMMMMMMLK',
    'KWWWWWWWWWWWWK',
    'KWWKGGGGGGKWWK',
    'KWWKGYGGYGKWWK',
    'KWWKKKKKKKKWWK',
    'KWWWWWWWWWWWWK',
    '.KKKKKKKKKKKK.',
  ],
  // 16x12 grand chest with crown gem
  grand: [
    '.....KKKK.....',
    '...KKYYYYKK...',
    '....KYGGYK....',
    '..KKKKKKKKKK..',
    '.KLLLLLLLLLLK.',
    'KLLLLLLLLLLLLK',
    'KLMMLMMMMMMLK.',
    'KWWWWWWWWWWWWK',
    'KWWKGGYYGGYKWK',
    'KWWKGYGGGGYKWK',
    'KWWKKKKKKKKWWK',
    '.KKKKKKKKKKKK.',
  ],
};

const CHEST_PALETTE = {
  K: '#0B0D0F', // outline
  L: '#7A4A1E', // lid wood
  M: '#5C3617', // lid shading
  W: '#C98A3A', // body wood
  G: '#FFE84D', // gold banding
  Y: '#FFFFFF', // gem glints
};

interface PixelChestProps {
  tier: ChestTier;
  status: ChestStatus;
  /** Rendered height in dp; width follows the sprite ratio. */
  size?: number;
}

/**
 * Pixel-art treasure chest for check-in milestones. Locked chests render in
 * muted wood, ready-to-claim chests get a gold glow frame, and claimed
 * chests dim with a check mark.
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
          opacity: claimed ? 0.5 : 1,
        }}
      >
        <PixelSprite
          rows={rows}
          palette={
            claimed || status === 'locked'
              ? { ...CHEST_PALETTE, G: status === 'locked' ? '#8A6A2A' : '#B8933A', Y: '#B8B8B8' }
              : CHEST_PALETTE
          }
          cellSize={cellSize}
        />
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
