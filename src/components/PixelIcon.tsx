import React from 'react';
import { Image, ImageRequireSource, ImageStyle, Platform } from 'react-native';

/**
 * 14×14 pixel-art sprite from assets/, rendered at a crisp size.
 * `size` is the rendered pixel size; on web, `imageRendering: pixelated`
 * (applied as a raw style) keeps scaled sprites from blurring.
 */

// Static require calls — Metro resolves these at bundle time.
const SPRITES = {
  coins: require('../../assets/UI_emoji/coins.png'),
  sword: require('../../assets/UI_emoji/sword.png'),
  controller: require('../../assets/UI_emoji/controller.png'),
  fire: require('../../assets/UI_emoji/fire.png'),
  timer: require('../../assets/UI_emoji/timer.png'),
  camera: require('../../assets/UI_emoji/camera.png'),
  photo: require('../../assets/UI_emoji/photo.png'),
  question_mark: require('../../assets/UI_emoji/question_mark.png'),
  map: require('../../assets/UI_emoji/map.png'),
  present: require('../../assets/UI_emoji/present.png'),
  old_script: require('../../assets/UI_emoji/old_script.png'),
  abacus: require('../../assets/UI_emoji/abacus.png'),
  pixel_monster: require('../../assets/avatars/pixel_monster.png'),
  check: require('../../assets/sign_button/check.png'),
  cross: require('../../assets/sign_button/cross.png'),
  gear: require('../../assets/UI_emoji/gear.png'),
  home: require('../../assets/UI_emoji/home.png'),
  shield: require('../../assets/UI_emoji/shield.png'),
  hourglass: require('../../assets/UI_emoji/hourglass.png'),
  wizard: require('../../assets/avatars/wizard.png'),
} as const;

export type PixelIconName = keyof typeof SPRITES;

interface PixelIconProps {
  name: PixelIconName;
  /** Rendered square size in dp (default 14 = native sprite size). */
  size?: number;
  style?: ImageStyle;
}

export function PixelIcon({ name, size = 14, style }: PixelIconProps) {
  const source: ImageRequireSource = SPRITES[name];
  return (
    <Image
      source={source}
      style={[
        {
          width: size,
          height: size,
        },
        // Web-only crispness — ignored harmlessly on native.
        Platform.OS === 'web'
          ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle)
          : null,
        style,
      ]}
      accessibilityRole="image"
    />
  );
}
