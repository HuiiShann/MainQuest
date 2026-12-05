import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

/** QR scan icon. Same style as the nav icons: 24 grid, stroke 2, round caps. */
export const IconQrScan = ({ size = 22, color = '#9DB3DB' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
    <Rect x={7} y={7} width={3.5} height={3.5} rx={0.8} />
    <Rect x={13.5} y={7} width={3.5} height={3.5} rx={0.8} />
    <Rect x={7} y={13.5} width={3.5} height={3.5} rx={0.8} />
    <Path d="M14 14h.01M17 14h.01M14 17h.01M17 17h.01" />
  </Svg>
);
