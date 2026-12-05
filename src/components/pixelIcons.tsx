import React from 'react';
import { Image, ImageStyle, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeContext';

const S = ({ size = 24, children }: { size?: number; children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16" style={{ shapeRendering: 'crispEdges' } as object}>
    {children}
  </Svg>
);

/**
 * Theme-paired PNG sprite (one file per theme). Rendered through the same
 * Image layer as PixelIcon so PNG and SVG glyphs sit identically in the UI.
 */
const PngGlyph = ({ source, size }: { source: number; size: number }) => (
  <Image
    source={source}
    style={[
      { width: size, height: size },
      Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle) : null,
    ]}
    accessibilityRole="image"
  />
);

/** "All subjects" glyph: stacked sheets — blue/pink pairs match the theme. */
export const IconSubjectAll = (p: { size?: number }) => {
  const theme = useAppTheme();
  const source =
    theme.name === 'pink'
      ? require('../../assets/UI_emoji/subject_all_pink.png')
      : require('../../assets/UI_emoji/subject_all_blue.png');
  return <PngGlyph source={source} size={p.size ?? 22} />;
};

/** "General" glyph: idea light-bulb — amber reads as gold in both themes. */
export const IconSubjectGeneral = (p: { size?: number }) => {
  const theme = useAppTheme();
  const source =
    theme.name === 'pink'
      ? require('../../assets/UI_emoji/subject_general_pink.png')
      : require('../../assets/UI_emoji/subject_general_blue.png');
  return <PngGlyph source={source} size={p.size ?? 22} />;
};

/** Theme-aware pixel icons — main + highlight colors come from the palette. */
export const IconGem = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.gem;
  return (
    <S {...p}>
      <Path d="M8 1l5 5-5 9-5-9z" fill={a} />
      <Path d="M8 1l2 5H6z" fill={b} />
    </S>
  );
};

/** Legacy alias for IconGem. */
export const IconCrystal = IconGem;

export const IconHourglass = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.hourglass;
  return (
    <S {...p}>
      <Path d="M3 1h10v2l-4 5 4 5v2H3v-2l4-5-4-5z" fill={a} />
      <Path d="M5 3h6l-3 4zM6 13l2-3 2 3z" fill={b} />
    </S>
  );
};

export const IconFlame = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.flame;
  return (
    <S {...p}>
      <Path d="M8 1c1 3 4 4 4 8a4 4 0 01-8 0c0-2 1-3 2-4 0 2 1 2 1 1 0-2 0-3 1-5z" fill={a} />
      <Path d="M8 8c1 1 2 2 2 3a2 2 0 01-4 0c0-1 1-2 2-3z" fill={b} />
    </S>
  );
};

export const IconCoin = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.coin;
  return (
    <S {...p}>
      <Path d="M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2z" fill={a} />
      <Path d="M6 5h4v1H7v4h3v1H6z" fill={b} />
    </S>
  );
};

export const IconBook = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.book;
  return (
    <S {...p}>
      <Path d="M2 3h5v10H2zM9 3h5v10H9z" fill={a} />
      <Path d="M3 4h3v8H3zM10 4h3v8h-3z" fill={b} />
    </S>
  );
};

/** Math subject icon: a tile with + − × = (reads as math at a glance). */
export const IconMath = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.book;
  return (
    <S {...p}>
      <Path d="M2 1h12v1h1v12h-1v1H2v-1H1V2h1z" fill={a} />
      {/* + */}
      <Path d="M2 4h5v1H2zM4 2h1v5H4z" fill={b} />
      {/* − */}
      <Path d="M9 4h5v1H9z" fill={b} />
      {/* × */}
      <Path d="M2 9h1v1H2zM3 10h1v1H3zM4 11h1v1H4zM5 12h1v1H5zM6 13h1v1H6zM6 9h1v1H6zM5 10h1v1H5zM3 12h1v1H3zM2 13h1v1H2z" fill={b} />
      {/* = */}
      <Path d="M9 10h5v1H9zM9 12h5v1H9z" fill={b} />
    </S>
  );
};

export const IconFlask = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.flask;
  return (
    <S {...p}>
      <Path d="M6 1h4v1H9v4l4 7v2H3v-2l4-7V2H6z" fill={a} />
      <Path d="M5 11h6l2 3H3z" fill={b} />
    </S>
  );
};

export const IconScroll = (p: { size?: number }) => {
  const [a, b] = useAppTheme().icons.scroll;
  return (
    <S {...p}>
      <Path d="M3 2h10v10H5v2H3z" fill={a} />
      <Path d="M5 4h6v1H5zM5 7h6v1H5z" fill={b} />
    </S>
  );
};
