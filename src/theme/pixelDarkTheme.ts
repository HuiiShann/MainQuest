/**
 * PixelDarkTheme — retro dark pixel/voxel HUD aesthetic.
 * All visual tokens live here so additional themes (e.g. 'candy_light')
 * can be added later by exporting another AppTheme object.
 */

export interface AppTheme {
  name: string;
  colors: {
    canvas: string;
    cardSurface: string;
    slotSurface: string;
    cardHighlightBorder: string;
    cardShadowBorder: string;
    slotHighlightBorder: string;
    slotShadowBorder: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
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
    overlayScrim: string;
  };
  borders: {
    bevel: number;
    slotBevel: number;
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
  colors: {
    canvas: '#121412',
    cardSurface: '#1B1F1B',
    slotSurface: '#262C26',
    cardHighlightBorder: '#333B33',
    cardShadowBorder: '#0B0D0B',
    slotHighlightBorder: '#3C453C',
    slotShadowBorder: '#171B17',
    textPrimary: '#E8EDE8',
    textSecondary: '#A8B3A8',
    textMuted: '#6E7A6E',
    emerald: '#58B947',
    emeraldDeep: '#2E6B25',
    gold: '#E8A838',
    goldDeep: '#8A5F14',
    redstone: '#D94E3B',
    redstoneDeep: '#7A2A1E',
    diamond: '#47A8BD',
    diamondDeep: '#22596A',
    enchanted: '#9B6EF3',
    enchantedDeep: '#4D3279',
    overlayScrim: 'rgba(10, 12, 10, 0.96)',
  },
  borders: {
    bevel: 2,
    slotBevel: 2,
    radius: 0,
  },
  typography: {
    mono: 'monospace',
    monoBold: 'monospace',
    hudTitle: 12,
    hudLabel: 9,
    hudValue: 18,
    body: 12,
    caption: 10,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
  },
};
