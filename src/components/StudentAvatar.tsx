import React from 'react';
import { Text, View } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

export type AvatarVariant = 'male' | 'female';

// 16x19 pixel-art student girl: brown twin tails, green head sprout, black
// jacket with white sleeve stripes, light blue skirt, black socks and shoes.
const FEMALE_ROWS = [
  '.......KK.......',
  '......KGGK......',
  '.......GG.......',
  '..KK..KHHK..KK..',
  '.KHHK.KHHK.KHHK.',
  '.KHHKHHHHHHKHHK.',
  '.KHHSSSSSSSSHHK.',
  '.KHHSSSSSSSSHHK.',
  '.KHSWKSSWKSSHHK.',
  '.KHSWKSSWKSSHHK.',
  '.KHHSSSMMSSSHHK.',
  '..KHSSSSSSSSHK..',
  '...KJJJTTJJJK...',
  '..KJJTJJJJTJJK..',
  '..KJJJJJJJJJJK..',
  '..KUUUUUUUUUUK..',
  '..KUUUUUUUUUUK..',
  '....KBBKKBBK....',
  '...KBBBKKBBBK...',
];

// 16x17 pixel-art student boy: spiky black hair, green head sprout, black
// hoodie, black pants, black shoes with white soles.
const MALE_ROWS = [
  '.......KK.......',
  '......KGGK......',
  '.......GG.......',
  '.KK.KKKKKKKK.KK.',
  '.KBBBBBBBBBBBBK.',
  '.KBSSSSSSSSSSBK.',
  '.KBSSSSSSSSSSBK.',
  '.KBSSWKSSWKSSBK.',
  '.KBSSWKSSWKSSBK.',
  '.KBSSSSMMSSSSBK.',
  '..KBSSSSSSSSBK..',
  '...KJJJJJJJJK...',
  '..KJJJJJJJJJJK..',
  '..KJJJJJJJJJJK..',
  '..KJJJKKKKJJJK..',
  '...KJJK..KJJK...',
  '..KBBBK..KBBBK..',
  '..KWWWK..KWWWK..',
];

const AVATAR_PALETTE = {
  K: '#0B0D0F', // crisp outline
  G: '#4CAF50', // green head sprout
  H: '#6B3E1E', // brown hair (girl)
  B: '#17181D', // black hair / socks / shoes
  S: '#F5C99B', // skin
  W: '#FFFFFF', // eye highlight / white sole
  M: '#E86A8A', // pink mouth
  J: '#232733', // black jacket / hoodie
  T: '#F2F4F8', // white sleeve stripes
  U: '#7EC8E3', // light blue skirt
};

const AVATAR_SPRITES: Record<AvatarVariant, string[]> = {
  female: FEMALE_ROWS,
  male: MALE_ROWS,
};

interface StudentAvatarProps {
  variant?: AvatarVariant;
  /** Overall square box size in dp; the sprite scales to fit. */
  size?: number;
  level?: number;
  /** Show the HERO / LVL badge underneath (hidden in compact selectors). */
  showBadge?: boolean;
}

/**
 * Cute pixel-art student hero portrait in a framed square box with an
 * optional HERO / LVL badge underneath.
 */
export function StudentAvatar({ variant = 'male', size = 108, level = 1, showBadge = true }: StudentAvatarProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  const rows = AVATAR_SPRITES[variant];
  // Sprite fills the padded inner box; scale by the larger dimension so
  // taller sprites never overflow the square frame.
  const inner = size - 16;
  const cellSize = inner / Math.max(rows.length, 16);

  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          backgroundColor: theme.colors.slotSurface,
          borderWidth: 2,
          borderColor: theme.colors.outline,
          borderTopColor: theme.colors.slotHighlightBorder,
          borderLeftColor: theme.colors.slotHighlightBorder,
          borderBottomColor: theme.colors.slotShadowBorder,
          borderRightColor: theme.colors.slotShadowBorder,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <PixelSprite rows={rows} palette={AVATAR_PALETTE} cellSize={cellSize} />
      </View>
      {showBadge ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.colors.enchantedDeep,
            borderWidth: 1,
            borderColor: theme.colors.enchanted,
            paddingHorizontal: theme.spacing.xs,
            marginTop: theme.spacing.xs,
          }}
        >
          <Text style={[hudLabelText, { color: theme.colors.gold }]}>HERO</Text>
          <View style={{ width: 1, height: 10, backgroundColor: theme.colors.enchanted, marginHorizontal: theme.spacing.xs }} />
          <Text style={[hudLabelText, { color: theme.colors.textPrimary }]}>LVL {level}</Text>
        </View>
      ) : null}
    </View>
  );
}
