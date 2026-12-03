import React from 'react';
import { Text, View } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';

// 16x16 pixel-art student boy: neat brown hair, friendly eyes, collar shirt
// with tie, and a backpack strap over one shoulder.
const AVATAR_ROWS = [
  '.....KKKKKK.....',
  '....KHHHHHHK....',
  '...KHHHHHHHHK...',
  '..KHHHHHHHHHHK..',
  '..KHHSSSSSSHHK..',
  '..KHSSSSSSSSHK..',
  '..KHSSSSSSSSHK..',
  '..KHSSSSSSSSHK..',
  '..KHSWKSSWKSHK..',
  '..KHSWKSSWKSHK..',
  '..KHSSSSSSSSHK..',
  '...KHSSMMSSHK...',
  '....KSSSSSSK....',
  '....KCCTCCBK....',
  '...KCCTTTTCK....',
  '...KCCTTTTCB....',
];
const AVATAR_PALETTE = {
  K: '#0B0D0F', // crisp outline
  H: '#6B3E1E', // neat brown hair
  S: '#F5C99B', // skin
  W: '#FFFFFF', // eye white
  M: '#C2503F', // smiling mouth
  C: '#E8ECF2', // white school collar
  T: '#B03A3A', // red tie
  B: '#2E5FA3', // backpack strap
};

interface StudentAvatarProps {
  /** Overall square box size in dp; the sprite scales to fit. */
  size?: number;
  level?: number;
}

/**
 * Cute pixel-art student boy hero portrait in a framed square box with a
 * HERO / LVL badge underneath.
 */
export function StudentAvatar({ size = 108, level = 1 }: StudentAvatarProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  // 16px sprite inside a framed box: frame border 2 + 6dp padding each side.
  const inner = size - 16;
  const cellSize = inner / 16;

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
        <PixelSprite rows={AVATAR_ROWS} palette={AVATAR_PALETTE} cellSize={cellSize} />
      </View>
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
    </View>
  );
}
