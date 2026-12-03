import React, { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { PixelSprite } from './PixelSprite';

/**
 * Animated pixel-art stat icons for the dashboard HUD. Each of the four key
 * symbols (coin, fire, hourglass, gem) is a small crisp sprite grid with a
 * lightweight Animated loop — gentle frame flip, flicker, or bob so the icons
 * feel alive without heavy continuous motion.
 */

// ---------------- Coin (spins via 2-frame flip) ----------------

const COIN_A = [
  '.....KK.....',
  '...KKYYKK...',
  '..KYYGGYYK..',
  '.KYGGGGGGYK.',
  '.KYGYGGYGYK.',
  'KYGGYGGYGGYK',
  'KYGGYGGYGGYK',
  'KYGGYYYYYGYK',
  'KYGGYGGYGGYK',
  '.KYGYGGYGYK.',
  '.KYGGGGGGYK.',
  '..KYYOOYYK..',
  '...KKOOKK...',
  '.....KK.....',
];

const COIN_B = [
  '.....KK.....',
  '...KKYYKK...',
  '..KYYWWYYK..',
  '.KYWGGGGWYK.',
  '.KWGGGGGGWK.',
  'KWGGWWWWGGWK',
  'KWGGWGGWGGWK',
  'KWGGWGGWGGWK',
  'KWGGWWWWGGWK',
  '.KWGGGGGGWK.',
  '.KYWGGGGWYK.',
  '..KYYOOYYK..',
  '...KKOOKK...',
  '.....KK.....',
];

const COIN_PALETTE = {
  K: '#0B0D0F',
  Y: '#FFE84D',
  G: '#F7B11A',
  W: '#FFF8D0',
  O: '#CC6F0A',
};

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

// ---------------- Hourglass (sand empties top → fills bottom) ----------------

const HOURGLASS_A = [
  '.KKKKKKKKKKK.',
  '.KYYYYYYYYYK.',
  '.KYYYYYYYYYK.',
  '..KYYYYYYYK..',
  '...KYYYYYK...',
  '....KYYYK....',
  '.....KYK.....',
  '......K......',
  '.....KWK.....',
  '....KWYK.....',
  '...KWKYYK....',
  '..KWWYYYYK...',
  '.KWWYYYYYYK..',
  '.KKKKKKKKKKK.',
];

const HOURGLASS_B = [
  '.KKKKKKKKKKK.',
  '.KWWWWWWWWWK.',
  '.KWYYYYYYYWK.',
  '..KWYYYYYYK..',
  '...KWYYYYK...',
  '....KWYYK....',
  '.....KYK.....',
  '......K......',
  '.....KYK.....',
  '....KYKYK....',
  '...KYKYYKK...',
  '..KYKYYKYK...',
  '.KYKYYKYYKK..',
  '.KKKKKKKKKKK.',
];

const HOURGLASS_PALETTE = {
  K: '#0B0D0F',
  Y: '#F3C623',
  W: '#E2ECFA',
};

// ---------------- Gem (sparkle: glint travels the facets) ----------------

const GEM_A = [
  '...KKKKKK...',
  '..KWWCCWWK..',
  '.KWCCCCCWCK.',
  'KWCCCCCCWCCK',
  'KWCCCWWCCCWK',
  'KWCCWWWCCCWK',
  '.KWCCWCCCCK.',
  '..KWWCCCWK..',
  '...KWCWWK...',
  '....KWWK....',
  '.....KK.....',
];

const GEM_B = [
  '...KKKKKK...',
  '..KWCCWCWK..',
  '.KWCCCWCCWK.',
  'KWCCWWCCCWCK',
  'KWCWCCCCCCWK',
  'KWCCWCWCCCWK',
  '.KWCCCCCCCK.',
  '..KWCWCCWK..',
  '...KCCWKK...',
  '....KCWK....',
  '.....KK.....',
];

const GEM_PALETTE = {
  K: '#0B0D0F',
  C: '#4FC3F7',
  W: '#B8E8FF',
};

/** Shared 2-frame flip loop — swaps frames every `ms` (GIF-like). */
function useFrameFlip(ms: number): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFrame((f) => 1 - f), ms);
    return () => clearInterval(id);
  }, [ms]);
  return frame;
}

interface StatIconProps {
  size?: number;
  style?: object;
}

/** Animated spinning gold coin (2-frame flip at ~420ms). */
export function AnimatedPixelCoin({ size = 24, style }: StatIconProps) {
  const frame = useFrameFlip(420);
  return (
    <PixelSprite
      rows={frame === 0 ? COIN_A : COIN_B}
      palette={COIN_PALETTE}
      cellSize={size / 12}
      style={style}
    />
  );
}

/** Animated flickering fire (streak). */
export function AnimatedPixelFire({ size = 24, style }: StatIconProps) {
  const frame = useFrameFlip(260);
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
  const frame = useFrameFlip(700);
  return (
    <PixelSprite
      rows={frame === 0 ? HOURGLASS_A : HOURGLASS_B}
      palette={HOURGLASS_PALETTE}
      cellSize={size / 14}
      style={style}
    />
  );
}

/** Animated gem with a traveling glint (quests/rewards). */
export function AnimatedPixelGem({ size = 24, style }: StatIconProps) {
  const frame = useFrameFlip(520);
  return (
    <PixelSprite
      rows={frame === 0 ? GEM_A : GEM_B}
      palette={GEM_PALETTE}
      cellSize={size / 11}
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
