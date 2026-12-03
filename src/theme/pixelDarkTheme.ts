/**
 * AppTheme tokens remapped to the "Game HUD" design system. Both themes keep
 * the same token structure so every component swaps cleanly via ThemeContext;
 * the visual language is now deep-blue sci-fi HUD: notched panels, recessed
 * slots, segmented bars, Pixelify Sans headings + Inter body.
 */

import { colors, fonts, type } from './hudTheme';

export interface AppTheme {
  name: string;
  /** Expo StatusBar style: 'light' icons for dark canvases, 'dark' for light. */
  statusBarStyle: 'light' | 'dark';
  colors: {
    canvas: string;
    cardSurface: string;
    slotSurface: string;
    cardHighlightBorder: string;
    cardShadowBorder: string;
    slotHighlightBorder: string;
    slotShadowBorder: string;
    outline: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    /** Text color placed ON bright accent fills (buttons, badges). */
    onAccent: string;
    emerald: string;
    emeraldDeep: string;
    gold: string;
    goldDeep: string;
    redstone: string;
    redstoneDeep: string;
    diamond: string;
    diamondDeep: string;
    enchanted: string;
    enchantedDeep: string;
    /** Light accent-tinted fills (badges, bubbles, completed cells). Dark: same as Deep. */
    emeraldTint: string;
    diamondTint: string;
    enchantedTint: string;
    redstoneTint: string;
    overlayScrim: string;
  };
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
export const PixelDarkTheme: AppTheme = {
  name: 'pixel_dark',
  statusBarStyle: 'light',
  colors: {
    canvas: colors.bgTop,
    cardSurface: colors.panel,
    slotSurface: colors.slot,
    cardHighlightBorder: colors.border,
    cardShadowBorder: colors.panelDeep,
    slotHighlightBorder: colors.border,
    slotShadowBorder: colors.slotDeep,
    outline: colors.border,
    textPrimary: colors.text,
    textSecondary: colors.textHeading,
    textMuted: colors.textMuted,
    onAccent: colors.onAccent,
    emerald: colors.emerald,
    emeraldDeep: colors.emeraldDark,
    gold: colors.gold,
    goldDeep: colors.goldText,
    redstone: colors.redstone,
    redstoneDeep: colors.redstoneDeep,
    diamond: colors.cyan,
    diamondDeep: colors.diamondDeep,
    enchanted: colors.indigo,
    enchantedDeep: colors.enchantedDeep,
    emeraldTint: colors.emeraldDark,
    diamondTint: colors.diamondDeep,
    enchantedTint: colors.enchantedDeep,
    redstoneTint: colors.redstoneDeep,
    overlayScrim: colors.overlayScrim,
  },
  ...baseTheme,
};

/** Pink-candy HUD theme — same structure, warm sakura palette. */
export const PixelPinkTheme: AppTheme = {
  name: 'pixel_pink',
  statusBarStyle: 'dark',
  colors: {
    canvas: '#FFF0F5',
    cardSurface: '#FFD9E8',
    slotSurface: '#FFC2DA',
    cardHighlightBorder: '#F8A8C8',
    cardShadowBorder: '#D988AC',
    slotHighlightBorder: '#F5B0CE',
    slotShadowBorder: '#E598B8',
    outline: '#C96A94',
    textPrimary: '#4A2338',
    textSecondary: '#8A5A70',
    textMuted: '#B88CA0',
    onAccent: '#4A2338',
    emerald: '#2EC48A',
    emeraldDeep: '#1A8A5E',
    gold: '#F5A623',
    goldDeep: '#B0730E',
    redstone: '#E8566F',
    redstoneDeep: '#A03048',
    diamond: '#3FB8D8',
    diamondDeep: '#1E7898',
    enchanted: '#B36BE0',
    enchantedDeep: '#7A3FA8',
    emeraldTint: '#D4F2E3',
    diamondTint: '#D3EEF7',
    enchantedTint: '#EBDDF7',
    redstoneTint: '#FAD9DF',
    overlayScrim: 'rgba(255, 240, 245, 0.94)',
  },
  ...baseTheme,
};

// Re-export the HUD style presets so screens can use the shared type ramp.
export { type };
