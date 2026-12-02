import React, { useSyncExternalStore } from 'react';
import { View, ViewStyle } from 'react-native';

const PALETTE: Record<string, string | null> = {
  '.': null,
  K: '#0B0D0F', // crisp black outline
  W: '#FFFFFF', // specular white glint
  Y: '#FFE84D', // bright yellow highlight
  G: '#F7B11A', // rich gold fill
  O: '#CC6F0A', // warm amber/orange shadow
};

// 6-frame 12x12 pixel-art gold coin spin cycle (front -> 3/4 -> edge -> 3/4)
const FRAMES: string[][] = [
  [
    '....KKKK....',
    '..KKYYYYKK..',
    '.KYGGGGGGYK.',
    '.KYGOOOOGOK.',
    'KYGOYYYYOGOK',
    'KYGOYGGYOGOK',
    'KYGOYGGYOGOK',
    'KYGOYYYYOGOK',
    '.KGOOOOOGOK.',
    '.KOGGGGGOGK.',
    '..KKOOOOKK..',
    '....KKKK....',
  ],
  [
    '....KKKK....',
    '...KYYYYK...',
    '..KYGGWGYK..',
    '..KYGWGGOK..',
    '.KYGWGOOGOK.',
    '.KYWGOYYOGK.',
    '.KYGOYYOGOK.',
    '.KGOOGWGOGK.',
    '..KOGWGOGK..',
    '..KOGGGOGK..',
    '...KOOOOK...',
    '....KKKK....',
  ],
  [
    '....KKKK....',
    '....KYYK....',
    '...KYWWYK...',
    '...KYWWGK...',
    '...KYGGOK...',
    '...KYGGOK...',
    '...KYGGOK...',
    '...KYGGOK...',
    '...KOGGOK...',
    '...KOGGOK...',
    '....KOOK....',
    '....KKKK....',
  ],
  [
    '....KKKK....',
    '....KYYK....',
    '....KYYK....',
    '....KWWK....',
    '....KYYK....',
    '....KGGK....',
    '....KGGK....',
    '....KGGK....',
    '....KOOK....',
    '....KOOK....',
    '....KOOK....',
    '....KKKK....',
  ],
  [
    '....KKKK....',
    '....KYYK....',
    '...KYYWGK...',
    '...KYWWGK...',
    '...KYGGOK...',
    '...KYGGOK...',
    '...KYGGOK...',
    '...KYGGOK...',
    '...KOGGOK...',
    '...KOGGOK...',
    '....KOOK....',
    '....KKKK....',
  ],
  [
    '....KKKK....',
    '...KYYYYK...',
    '..KYGGGGYK..',
    '..KYGOOOGK..',
    '.KYGOYYWGOK.',
    '.KYGOYWGOGK.',
    '.KYGOYWGOGK.',
    '.KYGOYYOGOK.',
    '..KGOOOOGK..',
    '..KOGGGGOK..',
    '...KOOOOK...',
    '....KKKK....',
  ],
];

interface RunSegment {
  color: string | null;
  span: number;
}

const COMPILED_FRAMES: RunSegment[][][] = FRAMES.map((rows) =>
  rows.map((row) => {
    const segments: RunSegment[] = [];
    for (let i = 0; i < row.length; i++) {
      const color = PALETTE[row[i]] ?? null;
      const last = segments[segments.length - 1];
      if (last && last.color === color) {
        last.span += 1;
      } else {
        segments.push({ color, span: 1 });
      }
    }
    return segments;
  }),
);

// Single shared ticker so every visible coin rotates smoothly in sync.
let currentFrame = 0;
let intervalId: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribeFrame(listener: () => void): () => void {
  listeners.add(listener);
  if (intervalId === null) {
    intervalId = setInterval(() => {
      currentFrame = (currentFrame + 1) % COMPILED_FRAMES.length;
      listeners.forEach((cb) => cb());
    }, 135);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };
}

function getFrameSnapshot(): number {
  return currentFrame;
}

interface PixelCoinProps {
  /** Square size in dp/px (default 16). Best at multiples of 12, or any clean UI size. */
  size?: number;
  style?: ViewStyle;
}

/**
 * Animated 6-frame pixel-art spinning gold coin sprite.
 */
export function PixelCoin({ size = 16, style }: PixelCoinProps) {
  const frameIndex = useSyncExternalStore(subscribeFrame, getFrameSnapshot, getFrameSnapshot);
  const px = size / 12;
  const rows = COMPILED_FRAMES[frameIndex];

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          flexDirection: 'column',
          justifyContent: 'center',
        },
        style,
      ]}
      accessibilityLabel="Gold coin"
    >
      {rows.map((segments, rIdx) => (
        <View key={rIdx} style={{ flexDirection: 'row', height: px }}>
          {segments.map((seg, sIdx) => (
            <View
              key={sIdx}
              style={{
                width: seg.span * px,
                height: px,
                backgroundColor: seg.color ?? 'transparent',
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
