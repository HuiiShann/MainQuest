import React from 'react';
import { Image, ImageRequireSource, ImageStyle, Platform, StyleProp, View, ViewStyle } from 'react-native';
import {
  PixelCameraIcon,
  PixelQuestionMarkIcon,
  PixelPhotoIcon,
  PixelControllerIcon,
  PixelSwordIcon,
  PixelMapIcon,
  PixelMonsterIcon,
  PixelAbacusIcon,
  PixelPresentIcon,
  PixelOldScriptIcon,
  PixelTimerIcon,
  PixelShieldIcon,
} from './PixelAnimatedIcons';
import {
  AnimatedPixelFire,
  AnimatedPixelCoin,
  AnimatedPixelHourglass,
} from './PixelStatIcons';
import { PixelInfoIcon } from './PixelInfoIcon';

/**
 * 14×14 pixel-art sprite from assets/, rendered at a crisp size.
 * `size` is the rendered pixel size; on web, `imageRendering: pixelated`
 * (applied as a raw style) keeps scaled sprites from blurring.
 *
 * The 13 names listed in ANIMATED are drawn from the unified animated
 * module (PixelAnimatedIcons.tsx / PixelStatIcons.tsx) instead of the
 * static PNGs — every PixelCard/PixelButton/EmptyState icon= call site
 * picks up the animation automatically with zero layout shift.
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
  info: require('../../assets/UI_emoji/question_mark.png'), // drawn by PixelInfoIcon (see ANIMATED)
  gear: require('../../assets/UI_emoji/gear.png'),
  home: require('../../assets/UI_emoji/home.png'),
  shield: require('../../assets/UI_emoji/shield.png'),
  hourglass: require('../../assets/UI_emoji/hourglass.png'),
  wizard: require('../../assets/avatars/wizard.png'),
} as const;

export type PixelIconName = keyof typeof SPRITES;

/** Names now rendered as animated pixel sprites (unified 15-icon set). */
const ANIMATED: Partial<Record<PixelIconName, React.ComponentType<{ size?: number; style?: object }>>> = {
  camera: PixelCameraIcon,
  question_mark: PixelQuestionMarkIcon,
  photo: PixelPhotoIcon,
  controller: PixelControllerIcon,
  sword: PixelSwordIcon,
  map: PixelMapIcon,
  pixel_monster: PixelMonsterIcon,
  abacus: PixelAbacusIcon,
  present: PixelPresentIcon,
  old_script: PixelOldScriptIcon,
  fire: AnimatedPixelFire,
  coins: AnimatedPixelCoin,
  // Quest-log pending status keeps the classic draining-hourglass sprite;
  // the brand-new TIMER design serves timer/countdown semantics.
  hourglass: AnimatedPixelHourglass,
  timer: PixelTimerIcon,
  shield: PixelShieldIcon,
  info: PixelInfoIcon,
};

interface PixelIconProps {
  name: PixelIconName;
  /** Rendered square size in dp (default 14 = native sprite size). */
  size?: number;
  style?: ImageStyle;
}

export function PixelIcon({ name, size = 14, style }: PixelIconProps) {
  const AnimatedIcon = ANIMATED[name];
  if (AnimatedIcon) {
    // Fire / coins / hourglass apply `style` themselves; the other animated
    // sprites ignore it, which silently dropped margins (icons touching text).
    // Wrap those in a View that carries the layout style instead.
    if (name === 'fire' || name === 'coins' || name === 'hourglass') {
      return <AnimatedIcon size={size} style={style} />;
    }
    return (
      <View style={style as StyleProp<ViewStyle>}>
        <AnimatedIcon size={size} />
      </View>
    );
  }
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
