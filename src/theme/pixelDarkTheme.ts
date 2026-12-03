/**
 * PixelDarkTheme — handheld-console dark blue game aesthetic.
 * Deep navy canvas with bright game accents: gold for action/coins,
 * red for HP/overtime, blue for MP/time, green for XP/success.
 * All visual tokens live here so additional themes (e.g. 'pixel_pink')
 * can be added later by exporting another AppTheme object.
 */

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

export const PixelDarkTheme: AppTheme = {
  name: 'pixel_dark',
  statusBarStyle: 'light',
  colors: {
    // Deep navy console base — reads as a game screen, not a dashboard.
    canvas: '#0A1428',
    cardSurface: '#13223F',
    slotSurface: '#1B2D4F',
    cardHighlightBorder: '#2A4068',
    cardShadowBorder: '#050A18',
    slotHighlightBorder: '#32497A',
    slotShadowBorder: '#0C1526',
    // Strong outer outline for the chunky game-panel look.
    outline: '#3D5A96',
    textPrimary: '#EAF0FA',
    textSecondary: '#9FB2D6',
    textMuted: '#8A9CC2',
    onAccent: '#0A1428',
    // Game accents, high-chroma on navy.
    emerald: '#3FE07C',
    emeraldDeep: '#1D6B3C',
    gold: '#FFC94A',
    goldDeep: '#8A5F14',
    redstone: '#F05A50',
    redstoneDeep: '#7A2A1E',
    diamond: '#4FC3F7',
    diamondDeep: '#1E5C82',
    enchanted: '#9B6EF3',
    enchantedDeep: '#3A2A6B',
    emeraldTint: '#1D6B3C',
    diamondTint: '#1E5C82',
    enchantedTint: '#3A2A6B',
    redstoneTint: '#7A2A1E',
    overlayScrim: 'rgba(6, 10, 22, 0.96)',
  },
  borders: {
    bevel: 2,
    slotBevel: 2,
    outline: 2,
    radius: 0,
  },
  typography: {
    mono: 'monospace',
    monoBold: 'monospace',
    hudTitle: 14,
    hudLabel: 11,
    hudValue: 20,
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

/**
 * PixelPinkTheme — pastel candy-console aesthetic.
 * Same token structure as the dark theme so every component swaps cleanly:
 * cream-rose canvas, bubblegum accents, mint success, lemon gold.
 */
export const PixelPinkTheme: AppTheme = {
  name: 'pixel_pink',
  statusBarStyle: 'dark',
  colors: {
    // Soft cream-rose base — bright but easy on the eyes.
    canvas: '#FFF0F5',
    cardSurface: '#FFD9E8',
    slotSurface: '#FFC2DA',
    cardHighlightBorder: '#F8A8C8',
    cardShadowBorder: '#D988AC',
    slotHighlightBorder: '#F5B0CE',
    slotShadowBorder: '#E598B8',
    // Strong outer outline for the chunky game-panel look.
    outline: '#C96A94',
    textPrimary: '#4A2338',
    textSecondary: '#744A5E',
    textMuted: '#86596F',
    onAccent: '#FFFFFF',
    // Game accents, candy-bright on rose.
    emerald: '#13784F',
    emeraldDeep: '#0C4A32',
    gold: '#9A5800',
    goldDeep: '#5C3400',
    redstone: '#B5283F',
    redstoneDeep: '#6E1826',
    diamond: '#14708C',
    diamondDeep: '#0D4356',
    enchanted: '#7A3FB0',
    enchantedDeep: '#4A2668',
    emeraldTint: '#D4F2E3',
    diamondTint: '#D3EEF7',
    enchantedTint: '#EBDDF7',
    redstoneTint: '#FAD9DF',
    overlayScrim: 'rgba(74, 35, 56, 0.55)',
  },
  borders: {
    bevel: 2,
    slotBevel: 2,
    outline: 2,
    radius: 0,
  },
  typography: {
    mono: 'monospace',
    monoBold: 'monospace',
    hudTitle: 14,
    hudLabel: 11,
    hudValue: 20,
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
