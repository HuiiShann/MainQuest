import React from 'react';
import { Image, ImageStyle, Platform, Text, View } from 'react-native';
import { makeType } from '../theme/hudTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { AvatarGender, AvatarVariant, skinSource } from '../constants/avatarSkins';

export type { AvatarVariant } from '../constants/avatarSkins';

interface StudentAvatarProps {
  /** Equipped skin id (defaults to the free School Uniform). */
  skinId?: string;
  /** Hero gender — picks the boy/girl version of the skin. */
  variant?: AvatarGender;
  /** Overall square box size in dp; the sprite scales to fit. */
  size?: number;
  level?: number;
  /** Show the HERO / LVL badge underneath (hidden in compact selectors). */
  showBadge?: boolean;
}

/** Crisp pixel scaling on web; ignored harmlessly on native. */
const pixelatedStyle: ImageStyle | null =
  Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle) : null;

/**
 * Pixel-art hero portrait in a HUD avatar frame, rendered from the
 * pre-composited full-skin PNGs (uniform 512x512, shared baseline).
 */
export function StudentAvatar({ skinId = 'default', variant = 'boy' as AvatarVariant, size = 108, level = 1, showBadge = true }: StudentAvatarProps) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  // Portrait box ratio 86:98 → height slightly taller than width.
  const frameHeight = Math.round(size * 1.14);
  // Square skins: fill the frame's width, keeping feet near the bottom.
  const spriteSize = Math.min(size - 4, frameHeight - 8);

  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: frameHeight,
          borderRadius: 9,
          borderWidth: 3,
          borderColor: theme.avatarBorder,
          backgroundColor: theme.avatarBg,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: 4,
        }}
      >
        <Image
          source={skinSource(skinId, variant)}
          style={{ width: spriteSize, height: spriteSize, ...pixelatedStyle }}
          accessibilityLabel="Avatar"
        />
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
