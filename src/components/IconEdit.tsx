import React from 'react';
import Svg, { Path } from 'react-native-svg';

/** Edit (pencil) icon. Same style as the nav icons: 24 grid, stroke 2, round caps. */
export const IconEdit = ({ size = 22, color = '#9DB3DB' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M4 20l1.2-4.6L16.6 4a2 2 0 0 1 2.8 0l1.6 1.6a2 2 0 0 1 0 2.8L9.6 19.8z" />
    <Path d="M14.4 6.2l3.4 3.4M5.2 15.4l3.4 3.4" />
    <Path d="M14 21h7" />
  </Svg>
);
