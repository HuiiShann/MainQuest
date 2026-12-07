/**
 * WalkableSpriteAvatar — 4-directional animated character sprite for Story
 * roadmaps & boss battles, synced to the unified avatar config (gender +
 * equipped outfit) chosen in Settings.
 */

import React from 'react';
import { ImageSourcePropType } from 'react-native';
import { AvatarGender } from '../../constants/avatarSkins';
import { StoryWalkingAvatar } from './StoryWalkingAvatar';

/** Story-map sprite variant (walk-cycle sheets in assets/sprites/{female,male}). */
export type AvatarVariant = 'male' | 'female';

/** Maps the profile gender (boy/girl) onto the walk-cycle sprite variant. */
export function genderToSpriteVariant(gender: AvatarGender): AvatarVariant {
  return gender === 'girl' ? 'female' : 'male';
}

export type SpriteDirection = 'down' | 'left' | 'right' | 'up';

export const SPRITE_FRAMES: Record<
  AvatarVariant,
  Record<SpriteDirection, readonly ImageSourcePropType[]>
> = {
  female: {
    down: [
      require('../../../assets/sprites/female/down_0.png'),
      require('../../../assets/sprites/female/down_1.png'),
      require('../../../assets/sprites/female/down_2.png'),
      require('../../../assets/sprites/female/down_3.png'),
    ],
    left: [
      require('../../../assets/sprites/female/left_0.png'),
      require('../../../assets/sprites/female/left_1.png'),
      require('../../../assets/sprites/female/left_2.png'),
      require('../../../assets/sprites/female/left_3.png'),
    ],
    right: [
      require('../../../assets/sprites/female/right_0.png'),
      require('../../../assets/sprites/female/right_1.png'),
      require('../../../assets/sprites/female/right_2.png'),
      require('../../../assets/sprites/female/right_3.png'),
    ],
    up: [
      require('../../../assets/sprites/female/up_0.png'),
      require('../../../assets/sprites/female/up_1.png'),
      require('../../../assets/sprites/female/up_2.png'),
      require('../../../assets/sprites/female/up_3.png'),
    ],
  },
  male: {
    down: [
      require('../../../assets/sprites/male/down_0.png'),
      require('../../../assets/sprites/male/down_1.png'),
      require('../../../assets/sprites/male/down_2.png'),
      require('../../../assets/sprites/male/down_3.png'),
    ],
    left: [
      require('../../../assets/sprites/male/left_0.png'),
      require('../../../assets/sprites/male/left_1.png'),
      require('../../../assets/sprites/male/left_2.png'),
      require('../../../assets/sprites/male/left_3.png'),
    ],
    right: [
      require('../../../assets/sprites/male/right_0.png'),
      require('../../../assets/sprites/male/right_1.png'),
      require('../../../assets/sprites/male/right_2.png'),
      require('../../../assets/sprites/male/right_3.png'),
    ],
    up: [
      require('../../../assets/sprites/male/up_0.png'),
      require('../../../assets/sprites/male/up_1.png'),
      require('../../../assets/sprites/male/up_2.png'),
      require('../../../assets/sprites/male/up_3.png'),
    ],
  },
};

/** Small deadzone below which joystick input holds the current idle direction. */
export const SPRITE_MOVE_DEADZONE = 0.08;

/**
 * Map a continuous analog joystick vector `(dx, dy, magnitude)` to a cardinal
 * sprite facing direction using the dominant axis, preserving `current` when
 * inside the deadzone.
 */
export function directionFromJoystick(
  dx: number,
  dy: number,
  magnitude: number,
  current: SpriteDirection,
): SpriteDirection {
  if (magnitude <= SPRITE_MOVE_DEADZONE) return current;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy < 0 ? 'up' : 'down';
}

export const WalkableSpriteAvatar = React.memo(function WalkableSpriteAvatar({
  variant = 'male',
  skinId = 'default',
  direction = 'down',
  frameIndex = 0,
  isMoving,
  size = 62,
  showShadow = true,
}: {
  variant?: AvatarVariant;
  skinId?: string;
  direction?: SpriteDirection;
  /** 0..3 frame index (0 = standing/idle). */
  frameIndex?: number;
  isMoving?: boolean;
  size?: number;
  showShadow?: boolean;
}) {
  const safeVariant: AvatarVariant = variant === 'female' ? 'female' : 'male';
  const safeFrame = ((Math.floor(frameIndex) % 4) + 4) % 4;
  const gender: AvatarGender = safeVariant === 'female' ? 'girl' : 'boy';

  return (
    <StoryWalkingAvatar
      gender={gender}
      skinId={skinId}
      direction={direction}
      isMoving={isMoving ?? safeFrame !== 0}
      size={size}
      showShadow={showShadow}
    />
  );
});
