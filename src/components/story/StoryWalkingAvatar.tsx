import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, View } from 'react-native';
import { AvatarGender, skinSource } from '../../constants/avatarSkins';
import type { SpriteDirection } from './WalkableSpriteAvatar';

export interface StoryWalkingAvatarProps {
  gender: AvatarGender;
  skinId?: string;
  direction?: SpriteDirection;
  isMoving?: boolean;
  size?: number;
  showShadow?: boolean;
}

const PIXELATED_WEB =
  Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as Record<string, unknown>) : null;

/**
 * Reusable 4-direction chibi walking wrapper for `child-story`.
 * Dynamically resolves `${gender}_${equippedOutfit}.png` via `skinSource`,
 * applies horizontal flip + ±4deg forward lean on Left/Right walk, rhythmic
 * vertical hop + squash-and-stretch + dynamic shadow + trailing pixel dust
 * puffs on movement, and settles into a gentle breathing bob when idle.
 */
export const StoryWalkingAvatar = React.memo(function StoryWalkingAvatar({
  gender,
  skinId = 'default',
  direction = 'down',
  isMoving = false,
  size = 64,
  showShadow = true,
}: StoryWalkingAvatarProps) {
  const walkCycle = useRef(new Animated.Value(0)).current;
  const idleBob = useRef(new Animated.Value(0)).current;
  const dustAnim = useRef(new Animated.Value(0)).current;
  const leanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    walkCycle.stopAnimation();
    idleBob.stopAnimation();
    dustAnim.stopAnimation();

    if (isMoving) {
      walkCycle.setValue(0);
      dustAnim.setValue(0);
      const walkLoop = Animated.loop(
        Animated.timing(walkCycle, {
          toValue: 1,
          duration: 340,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      const dustLoop = Animated.loop(
        Animated.timing(dustAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      );
      walkLoop.start();
      dustLoop.start();
      return () => {
        walkLoop.stop();
        dustLoop.stop();
      };
    }

    idleBob.setValue(0);
    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(idleBob, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(idleBob, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    breathLoop.start();
    return () => {
      breathLoop.stop();
    };
  }, [isMoving, walkCycle, idleBob, dustAnim]);

  useEffect(() => {
    const targetLean = !isMoving
      ? 0
      : direction === 'left'
        ? -1
        : direction === 'right'
          ? 1
          : 0;
    Animated.timing(leanAnim, {
      toValue: targetLean,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [isMoving, direction, leanAnim]);

  const flipX = direction === 'left' ? -1 : 1;

  const walkHopY = walkCycle.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -5, 0, -4, 0],
  });
  const idleY = idleBob.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -2],
  });
  const translateY = isMoving ? walkHopY : idleY;

  const walkScaleY = walkCycle.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0.95, 1.05, 0.96, 1.04, 0.95],
  });
  const walkScaleX = walkCycle.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [1.05, 0.97, 1.04, 0.97, 1.05],
  });
  const idleScaleY = idleBob.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.025],
  });

  const rotateStr = leanAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-4deg', '0deg', '4deg'],
  });

  const shadowScale = isMoving
    ? walkCycle.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: [1.05, 0.82, 1.02, 0.84, 1.05],
      })
    : idleBob.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.95],
      });

  const dustOffsetX =
    direction === 'left' ? 14 : direction === 'right' ? -14 : 0;
  const dustOffsetY =
    direction === 'up' ? 10 : direction === 'down' ? -8 : 2;
  const dustTx = dustAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dustOffsetX],
  });
  const dustTy = dustAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dustOffsetY],
  });
  const dustOpacity = dustAnim.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0.75, 0],
  });
  const dustScale = dustAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 1.25],
  });

  const source = skinSource(skinId, gender);

  return (
    <View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'flex-end',
      }}
    >
      {showShadow ? (
        <Animated.View
          style={{
            position: 'absolute',
            bottom: Math.max(1, Math.round(size * 0.03)),
            width: Math.round(size * 0.54),
            height: Math.max(6, Math.round(size * 0.14)),
            borderRadius: Math.round(size * 0.27),
            backgroundColor: 'rgba(20,12,6,0.34)',
            transform: [{ scaleX: shadowScale }],
          }}
        />
      ) : null}

      {isMoving ? (
        <>
          <Animated.View
            style={{
              position: 'absolute',
              bottom: Math.max(4, Math.round(size * 0.08)),
              width: 6,
              height: 6,
              borderRadius: 1,
              backgroundColor: 'rgba(245, 232, 204, 0.85)',
              opacity: dustOpacity,
              transform: [{ translateX: dustTx }, { translateY: dustTy }, { scale: dustScale }],
            }}
          />
          <Animated.View
            style={{
              position: 'absolute',
              bottom: Math.max(6, Math.round(size * 0.12)),
              left: Math.round(size * 0.42),
              width: 4,
              height: 4,
              borderRadius: 1,
              backgroundColor: 'rgba(226, 210, 180, 0.75)',
              opacity: dustOpacity,
              transform: [
                { translateX: Animated.multiply(dustTx, 0.65) },
                { translateY: Animated.multiply(dustTy, 0.65) },
                { scale: dustScale },
              ],
            }}
          />
        </>
      ) : null}

      <Animated.View
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'flex-end',
          transform: [
            { translateY },
            { rotate: rotateStr },
            { scaleX: isMoving ? Animated.multiply(walkScaleX, flipX) : flipX },
            { scaleY: isMoving ? walkScaleY : idleScaleY },
          ],
        }}
      >
        <Image
          source={source}
          resizeMode="contain"
          fadeDuration={0}
          style={[
            {
              width: size,
              height: size,
            },
            PIXELATED_WEB,
          ]}
        />
      </Animated.View>
    </View>
  );
});
