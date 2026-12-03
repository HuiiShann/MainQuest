import React from 'react';
import Svg, { Path } from 'react-native-svg';

const S = ({ size = 24, children }: { size?: number; children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16" style={{ shapeRendering: 'crispEdges' } as object}>
    {children}
  </Svg>
);

export const IconCrystal = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M8 1l5 5-5 9-5-9z" fill="#22D3EE" />
    <Path d="M8 1l2 5H6z" fill="#A5F3FC" />
  </S>
);

export const IconHourglass = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M3 1h10v2l-4 5 4 5v2H3v-2l4-5-4-5z" fill="#818CF8" />
    <Path d="M5 3h6l-3 4zM6 13l2-3 2 3z" fill="#C7D2FE" />
  </S>
);

export const IconFlame = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M8 1c1 3 4 4 4 8a4 4 0 01-8 0c0-2 1-3 2-4 0 2 1 2 1 1 0-2 0-3 1-5z" fill="#FBBF24" />
    <Path d="M8 8c1 1 2 2 2 3a2 2 0 01-4 0c0-1 1-2 2-3z" fill="#FDE68A" />
  </S>
);

export const IconCoin = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2z" fill="#F59E0B" />
    <Path d="M6 5h4v1H7v4h3v1H6z" fill="#FEF3C7" />
  </S>
);

export const IconBook = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M2 3h5v10H2zM9 3h5v10H9z" fill="#38BDF8" />
    <Path d="M3 4h3v8H3zM10 4h3v8h-3z" fill="#E0F2FE" />
  </S>
);

export const IconFlask = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M6 1h4v1H9v4l4 7v2H3v-2l4-7V2H6z" fill="#34D399" />
    <Path d="M5 11h6l2 3H3z" fill="#A7F3D0" />
  </S>
);

export const IconScroll = (p: { size?: number }) => (
  <S {...p}>
    <Path d="M3 2h10v10H5v2H3z" fill="#A78BFA" />
    <Path d="M5 4h6v1H5zM5 7h6v1H5z" fill="#EDE9FE" />
  </S>
);
