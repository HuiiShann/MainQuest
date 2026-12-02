import React from 'react';
import { Image, ImageRequireSource, ImageStyle, Platform } from 'react-native';

/**
 * 14×14 pixel-art sprite from assets/, rendered at a crisp size.
 * `size` is the rendered pixel size; on web, `imageRendering: pixelated`
 * (applied as a raw style) keeps scaled sprites from blurring.
 */

// Static require calls — Metro resolves these at bundle time.
const SPRITES = {
  coins: require('../../assets/coins.png'),
  sword: require('../../assets/sword.png'),
  controller: require('../../assets/controller.png'),
  fire: require('../../assets/fire.png'),
  timer: require('../../assets/timer.png'),
  camera: require('../../assets/camera.png'),
  photo: require('../../assets/photo.png'),
  question_mark: require('../../assets/question_mark.png'),
  map: require('../../assets/map.png'),
  present: require('../../assets/present.png'),
  old_script: require('../../assets/old_script.png'),
  abacus: require('../../assets/abacus.png'),
  pixel_monster: require('../../assets/pixel_monster.png'),
  check: require('../../assets/check.png'),
  cross: require('../../assets/cross.png'),
  gear: require('../../assets/gear.png'),
  home: require('../../assets/home.png'),
  shield: require('../../assets/shield.png'),
  hourglass: require('../../assets/hourglass.png'),
  wizard: require('../../assets/wizard.png'),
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
