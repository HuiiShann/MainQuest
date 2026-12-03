import React, { useEffect, useState } from 'react';
import { Animated, ViewStyle } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { PixelCoin } from './PixelCoin';

/**
 * Animated pixel-art stat icons for the dashboard HUD. Each of the four key
 * symbols (coin, fire, hourglass, gem) is a small crisp sprite grid with a
 * lightweight Animated loop — gentle frame flip, flicker, or bob so the icons
 * feel alive without heavy continuous motion.
 */

// ---------------- Fire (flicker: two flame shapes) ----------------

const FIRE_A = [
  '.....RR.....',
  '....KRRK....',
  '....KRRK....',
  '...KRRRK....',
  '..KRRRRK.K..',
  '..KRRRRKKRK.',
  '.KRRYYRRRRK.',
  '.KRYYYYRRRK.',
  'KRYYYWYYRRRK',
  'KRYWWWYYRRRK',
  'KRYWWYYRRRRK',
  '.KRWYYRRRRK.',
  '..KKRRRRKK..',
  '....KKKK....',
];

const FIRE_B = [
  '......R.....',
  '.....KRRK...',
  '....KRRK....',
  '...KRRRK....',
  '..KRRRKK....',
  '.KRRRRKRRK..',
  '.KRYYRRRRRK.',
  'KRRYYYYRRRK.',
  'KRYYYWYYRRRK',
  'KRYWWWYYRRRK',
  'KRYWWWYYRRRK',
  '.KRWWYYRRRK.',
  '..KKRRRRKK..',
  '....KKKK....',
];

const FIRE_PALETTE = {
  K: '#1A0E08',
  R: '#F0562B',
  Y: '#FFB020',
  W: '#FFE184',
};

// ---------------- Hourglass (sand drains top → fills bottom) ----------------
// Wooden caps top and bottom, light-blue glass bulbs, golden sand. 14x14 grid;
// the four frames cycle the full flow: full top → streaming → mostly drained
// → empty (reset).

const HOURGLASS_A = [
  '.BBBBBBBBBBBB.',
  '.BbbbbbbbbbbB.',
  '.KLYYYYYYYYLK.',
  '.KLYYYYYYYYLK.',
  '..KLYYYYYYLK..',
  '...KLYYYYLK...',
  '....KLYYLK....',
  '.....KLLK.....',
  '.....KLLK.....',
  '....KLLLLK....',
  '...KLLLLLLK...',
  '..KLLYYYYLLK..',
  '.BbbbbbbbbbbB.',
  '.BBBBBBBBBBBB.',
];

const HOURGLASS_B = [
  '.BBBBBBBBBBBB.',
  '.BbbbbbbbbbbB.',
  '.KLLLLLLLLLLK.',
  '.KLLYYYYYYLLK.',
  '..KLYYYYYYLK..',
  '...KLYYYYLK...',
  '....KLYYLK....',
  '.....KYYK.....',
  '.....KYYK.....',
  '....KLYYLK....',
  '...KLYYYYLK...',
  '..KLYYYYYYLK..',
  '.BbbbbbbbbbbB.',
  '.BBBBBBBBBBBB.',
];

const HOURGLASS_C = [
  '.BBBBBBBBBBBB.',
  '.BbbbbbbbbbbB.',
  '.KLLLLLLLLLLK.',
  '.KLLLLLLLLLLK.',
  '..KLLYYYYLLK..',
  '...KLLYYLLK...',
  '....KLYYLK....',
  '.....KYYK.....',
  '.....KYYK.....',
  '....KYYYYK....',
  '...KYYYYYYK...',
  '..KYYYYYYYYK..',
  '.BbbbbbbbbbbB.',
  '.BBBBBBBBBBBB.',
];

const HOURGLASS_D = [
  '.BBBBBBBBBBBB.',
  '.BbbbbbbbbbbB.',
  '.KLLLLLLLLLLK.',
  '.KLLLLLLLLLLK.',
  '..KLLLLLLLLK..',
  '...KLLLLLLK...',
  '....KLLLLK....',
  '.....KLLK.....',
  '.....KLLK.....',
  '....KYYYYK....',
  '...KYYYYYYK...',
  '..KYYYYYYYYK..',
  '.BbbbbbbbbbbB.',
  '.BBBBBBBBBBBB.',
];

const HOURGLASS_FRAMES = [HOURGLASS_A, HOURGLASS_B, HOURGLASS_C, HOURGLASS_D];

const HOURGLASS_PALETTE = {
  K: '#0B0D0F',
  B: '#6B4423', // dark wood cap
  b: '#9C6B33', // wood highlight
  L: '#9BD8F2', // blue glass
  Y: '#F3C623', // golden sand
};

// ---------------- Gem (light sweep + pixel sparkles) ----------------
// Faceted cyan diamond, 14 wide x 10 tall, crisp black outline. The four
// frames sweep a bright white highlight across the crown while pale cyan
// pixel sparkles (S) pop around the stone.

const GEM_F0 = [
  '...KKKKKKKK...',
  '..KWWLLCCCDK..',
  '.KWWLCCCCCCDK.',
  'KWWLCCCCCCCCDK',
  '.KCCCCCCCCDDK.',
  '..KCCCCCCDDK..',
  '...KCCCCDDK...',
  '....KCCDDK....',
  '.....KCDK.....',
  '......KK......',
];

const GEM_F1 = [
  'S..KKKKKKKK..S',
  'S.KLLWWWWLLK.S',
  '.KLCWWWWWWCLK.',
  'KLCWWWWWWWWCLK',
  '.KCWWWWWWWCCK.',
  '..KCWWWWWCCK..',
  '...KCWWWWCK...',
  '....KCCWCK....',
  '.....KCWK.....',
  '......KK......',
];

const GEM_F2 = [
  '...KKKKKKKK...',
  '..KDCCCLLWWK..',
  '.KDCCCCCLLWWK.',
  'KDCCCCCCCCLLWK',
  '.KCCCCCCCCWWK.',
  '..KCCCCCWWWK..',
  '...KCCCWWWK...',
  '....KCCWWK....',
  '.....KCWK.....',
  '......KK......',
];

const GEM_F3 = [
  'S..KKKKKKKK..S',
  '..KWWLLCCCDK..',
  '.KWWLCCCCCCDK.',
  'KWWLCCCCCCCCDK',
  '.KCCCCCCCCDDK.',
  'S.KCCCCCCDDK.S',
  '...KCCCCDDK...',
  '....KCCDDK....',
  '.....KCDK.....',
  'S.....KK.....S',
];

const GEM_FRAMES = [GEM_F0, GEM_F1, GEM_F2, GEM_F3];

const GEM_PALETTE = {
  K: '#0B0D0F',
  C: '#4FC3F7', // cyan facet
  D: '#1D7FB8', // dark facet edge
  L: '#A5E8FF', // light facet
  W: '#FFFFFF', // sweep highlight
  S: '#E0FBFF', // sparkle pixels
};

/** Shared N-frame loop — advances the sprite frame every `ms` (GIF-like). */
function useFrameCycle(frameCount: number, ms: number): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFrame((f) => (f + 1) % frameCount), ms);
    return () => clearInterval(id);
  }, [frameCount, ms]);
  return frame;
}

interface StatIconProps {
  size?: number;
  style?: ViewStyle;
}

/** Animated spinning gold coin — shares PixelCoin's 6-frame spin cycle. */
export function AnimatedPixelCoin({ size = 24, style }: StatIconProps) {
  return <PixelCoin size={size} style={style} />;
}

/** Animated flickering fire (streak). */
export function AnimatedPixelFire({ size = 24, style }: StatIconProps) {
  const frame = useFrameCycle(2, 260);
  return (
    <PixelSprite
      rows={frame === 0 ? FIRE_A : FIRE_B}
      palette={FIRE_PALETTE}
      cellSize={size / 14}
      style={style}
    />
  );
}

/** Animated hourglass — sand drains from top, fills the bottom bulb. */
export function AnimatedPixelHourglass({ size = 24, style }: StatIconProps) {
  const frame = useFrameCycle(HOURGLASS_FRAMES.length, 620);
  return (
    <PixelSprite
      rows={HOURGLASS_FRAMES[frame]}
      palette={HOURGLASS_PALETTE}
      cellSize={size / 14}
      style={style}
    />
  );
}

/** Animated gem with a traveling light sweep + pixel sparkles. */
export function AnimatedPixelGem({ size = 24, style }: StatIconProps) {
  const frame = useFrameCycle(GEM_FRAMES.length, 420);
  return (
    <PixelSprite
      rows={GEM_FRAMES[frame]}
      palette={GEM_PALETTE}
      cellSize={size / 14}
      style={style}
    />
  );
}

/** Gentle 2px bob loop — adds life to a static sprite container. */
export function useBob(duration = 1800, rise = 2) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: -rise, duration: duration / 2, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: duration / 2, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value, duration, rise]);
  return value;
}
