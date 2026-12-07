import React from 'react';
import { Image, ImageStyle, Platform, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { PixelIcon, PixelIconName } from '../PixelIcon';
import { IconSubjectGeneral } from '../pixelIcons';

/**
 * Pixel-art glyphs for the story screens — they replace system emoji (which
 * render as glossy, off-style bitmaps). New glyphs are hand-drawn 12x12 grids;
 * the rest reuse the existing sprite set so everything shares one look.
 */

const PALETTE: Record<string, string> = {
  K: '#3B2216', // outline
  Y: '#F0B43C', // gold
  y: '#B97A1E', // dark gold
  W: '#FFF2D0', // cream
  R: '#C8402B', // red
  G: '#9AA0A6', // steel
};

const GRIDS = {
  lock: [
    '...KKKKKK...',
    '..KGGGGGGK..',
    '..KG....GK..',
    '..KG....GK..',
    '.KKKKKKKKKK.',
    '.KYYYYYYYYK.',
    '.KYYYKKYYYK.',
    '.KYYYKKYYYK.',
    '.KYYYYKYYYK.',
    '.KyyyyyyyyK.',
    '.KKKKKKKKKK.',
    '............',
  ],
  plus: [
    '....KKKK....',
    '....KWWK....',
    '....KWWK....',
    'KKKKKWWKKKKK',
    'KWWWWWWWWWWK',
    'KWWWWWWWWWWK',
    'KKKKKWWKKKKK',
    '....KWWK....',
    '....KWWK....',
    '....KKKK....',
    '............',
    '............',
  ],
  warn: [
    '.....KK.....',
    '....KYYK....',
    '...KYYYYK...',
    '...KYKKYK...',
    '..KYYKKYYK..',
    '..KYYKKYYK..',
    '.KYYYKKYYYK.',
    '.KYYYYYYYYK.',
    'KYYYYKKYYYYK',
    'KYYYYKKYYYYK',
    'KKKKKKKKKKKK',
    '............',
  ],
  sparkle: [
    '.....yy.....',
    '....yYYy....',
    '....yYYy....',
    'yyyyYWWYyyyy',
    'yYYYWWWWYYYy',
    'yYYYWWWWYYYy',
    'yyyyYWWYyyyy',
    '....yYYy....',
    '....yYYy....',
    '.....yy.....',
    '............',
    '............',
  ],
  pin: [
    '...KKKKKK...',
    '..KRRRRRRK..',
    '..KRWRRRRK..',
    '..KRRRRRRK..',
    '...KRRRRK...',
    '....KRRK....',
    '.....KK.....',
    '.....GK.....',
    '.....GK.....',
    '.....K......',
    '............',
    '............',
  ],
} as const;

type GridName = keyof typeof GRIDS;
type SpriteName = Extract<PixelIconName, 'sword' | 'old_script' | 'controller' | 'check' | 'cross'>;

export type PixelGlyphName = GridName | SpriteName | 'crown' | 'bulb';

const CROWN = require('../../../assets/UI_emoji/01_crown.png');

export function PixelGlyph({
  name,
  size = 16,
  style,
}: {
  name: PixelGlyphName;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  if (name in GRIDS) {
    const grid = GRIDS[name as GridName];
    return (
      <View style={[{ width: size, height: size }, style]}>
        <Svg width={size} height={size} viewBox="0 0 12 12" style={{ shapeRendering: 'crispEdges' } as object}>
          {grid.flatMap((row, y) =>
            row.split('').map((ch, x) =>
              ch === '.' ? null : <Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PALETTE[ch]} />,
            ),
          )}
        </Svg>
      </View>
    );
  }
  if (name === 'crown') {
    return (
      <Image
        source={CROWN}
        style={[
          { width: size, height: size },
          Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle) : null,
          style as StyleProp<ImageStyle>,
        ]}
      />
    );
  }
  if (name === 'bulb') {
    return (
      <View style={style}>
        <IconSubjectGeneral size={size} />
      </View>
    );
  }
  return (
    <View style={style}>
      <PixelIcon name={name as SpriteName} size={size} />
    </View>
  );
}
