import React from 'react';
import { Text, View } from 'react-native';
import { makeType } from '../theme/hudTheme';
import { useAppTheme } from '../theme/ThemeContext';
import {
  AvatarConfig,
  AvatarSprite,
  BASE_SPRITES,
  defaultAvatarConfig,
} from './avatarItems';

export type { AvatarVariant } from './avatarItems';

interface StudentAvatarProps {
  /** Full dress-up config; defaults to the reference outfit for `variant`. */
  config?: AvatarConfig;
  /** Base gender when no config is given (renders the default outfit). */
  variant?: 'male' | 'female';
  /** Overall square box size in dp; the sprite scales to fit. */
  size?: number;
  level?: number;
  /** Show the HERO / LVL badge underneath (hidden in compact selectors). */
  showBadge?: boolean;
}

/**
 * Pixel-art student hero portrait in a HUD avatar frame, composed from the
 * reference sheet's sliced PNG layers (base body + equipped items).
 */
export function StudentAvatar({ config, variant = 'male', size = 108, level = 1, showBadge = true }: StudentAvatarProps) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  const resolved = config ?? defaultAvatarConfig(variant);
  const base = BASE_SPRITES[resolved.variant];
  // Portrait box ratio 86:98 → height slightly taller than width.
  const frameHeight = Math.round(size * 1.14);
  // Fit the whole sprite (with any overhanging hat) inside the frame.
  const spriteHeight = Math.min(frameHeight - 8, Math.round(size * 1.0));
  const spriteWidth = (base.w / base.h) * spriteHeight;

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
        <View style={{ width: spriteWidth, alignItems: 'center' }}>
          <AvatarSprite config={resolved} height={spriteHeight} />
        </View>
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
