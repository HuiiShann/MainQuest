import React from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

/** Pixel "i" badge for informational notices (a "?" read as if the app were asking). */
const PALETTE: Record<string, string> = { K: '#1F3A5F', B: '#4DA3FF', b: '#2F6FB8', W: '#FFFFFF' };
const GRID = [
  '....KKKK....',
  '..KKBBBBKK..',
  '.KBBBWWBBBK.',
  '.KBBBWWBBBK.',
  'KBBBBBBBBBBK',
  'KBBBWWWBBBbK',
  'KBBBBWWBBBbK',
  'KBBBBWWBBBbK',
  '.KBBBWWBBbK.',
  '.KBBWWWWBbK.',
  '..KKbbbbKK..',
  '....KKKK....',
];

export function PixelInfoIcon({ size = 14 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 12 12" style={{ shapeRendering: 'crispEdges' } as object}>
        {GRID.flatMap((row, y) =>
          row.split('').map((ch, x) =>
            ch === '.' ? null : <Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PALETTE[ch]} />,
          ),
        )}
      </Svg>
    </View>
  );
}
