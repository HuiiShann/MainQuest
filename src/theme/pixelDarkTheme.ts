/**
 * AppTheme = HUD palette + shared structure. Both themes keep the same token
 * structure so every component swaps cleanly via ThemeContext; the visual
 * language is deep-blue/light-pink sci-fi HUD: notched panels, recessed slots,
 * segmented bars, Pixelify Sans headings + Inter body.
 */

import { blue, pink, fonts, Palette, PaletteColors } from './hudTheme';

export interface AppTheme extends Palette {
  borders: {
    bevel: number;
    slotBevel: number;
    outline: number;
    radius: number;
  };
  typography: {
    mono: string;
    monoBold: string;
    hudTitle: number;
    hudLabel: number;
    hudValue: number;
    body: number;
    caption: number;
    micro: number;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
}

/** Shared HUD structure — only the palette differs between themes. */
const baseTheme = {
  borders: {
    bevel: 2,
    slotBevel: 2,
    outline: 2,
    radius: 8,
  },
  typography: {
    mono: fonts.px, // Pixelify Sans for headings/numbers/labels
    monoBold: fonts.pxBold,
    hudTitle: 15,
    hudLabel: 12,
    hudValue: 24,
    body: 14,
    caption: 12,
    micro: 10,
  },
  spacing: {
    xs: 5,
    sm: 10,
    md: 14,
    lg: 18,
    xl: 28,
  },
};

/** Deep-blue sci-fi HUD theme (the reference look). */
export const PixelDarkTheme: AppTheme = { ...blue, ...baseTheme };

/** Light-pink HUD theme — same structure, warm sakura palette. */
export const PixelPinkTheme: AppTheme = { ...pink, ...baseTheme };

export type { Palette, PaletteColors };
