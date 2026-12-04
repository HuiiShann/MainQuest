import React from 'react';
import { Text, View } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { makeType } from '../theme/hudTheme';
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
 * Cute pixel-art student hero portrait in a HUD avatar frame (86x98 style
 * from the reference: radius 9, 3px cyan border, light avatar background).
 */
export function StudentAvatar({ variant = 'male', size = 108, level = 1, showBadge = true }: StudentAvatarProps) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  const rows = AVATAR_SPRITES[variant];
  // Portrait box ratio 86:98 → height slightly taller than width.
  const height = Math.round(size * 1.14);
  const cellSize = size / 17;

  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height,
          borderRadius: 9,
          borderWidth: 3,
          borderColor: theme.avatarBorder,
          backgroundColor: theme.avatarBg,
          overflow: 'hidden',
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
            gap: 6,
            marginTop: 6,
          }}
        >
          <Text style={typeStyles.level}>Lv {level}</Text>
          <Text style={typeStyles.muted}>Sprout</Text>
        </View>
      ) : null}
    </View>
  );
}
