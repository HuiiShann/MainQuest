/**
 * Game HUD theme tokens — two palettes (Deep Blue + Light Pink) sharing one
 * token structure. All colors for the restyle live here; screens and
 * components read them through ThemeContext (no hard-coded hex elsewhere).
 * Deep Blue is the dark default; Light Pink is a light theme (dark text).
 */

export type Tone = { fg: string; border: string; bg: string };
export type IconPair = readonly [string, string]; // [main, highlight]

/** Spec HUD tokens plus legacy AppTheme aliases so old components keep working. */
export interface PaletteColors {
  bgTop: string;
  bgBottom: string;
  panel: string;
  panelInner: string;
  bevel: string;
  slot: string;
  slotEdge: string;
  border: string;
  borderSoft: string;
  barBorder: string;
  barTrack: string;
  text: string;
  textHeading: string;
  textMuted: string;
  greeting: string;
  primary: string;
  primaryEdge: string;
  primaryInk: string;
  levelText: string;
  barXp: string;
  barQuests: string;
  barTime: string;
  barStreak: string;
  success: string;
  successEdge: string;
  successInk: string;
  /** Green for TEXT on panels; `success` is a fill color and too light for text on Light Pink. */
  successText: string;
  /** Semantic status surfaces: warn = watch this, danger = over limit / problem. */
  warn: string;
  warnBg: string;
  warnBorder: string;
  dangerBg: string;
  dangerBorder: string;
  successBg: string;
  successBorder: string;
  gold: string;
  goldText: string;
  goldBg: string;
  goldBorder: string;
  goldEdge: string;
  danger: string;
  dangerEdge: string;
  /** Label color on a `danger` fill. */
  dangerInk: string;
  /** Label color on an `enchanted` fill. */
  enchantedInk: string;
  navBg: string;
  navActiveBg: string;
  navActiveFg: string;
  secondaryBg: string;
  secondaryEdge: string;
  avatarBg: string;
  avatarBorder: string;
  math: Tone;
  science: Tone;
  english: Tone;
  general: Tone;
  icons: { gem: IconPair; hourglass: IconPair; flame: IconPair; coin: IconPair; book: IconPair; flask: IconPair; scroll: IconPair };

  // ---- legacy AppTheme token names (map onto the HUD tokens above) ----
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
  onAccent: string;
  emerald: string;
  emeraldDeep: string;
  goldDeep: string;
  redstone: string;
  redstoneDeep: string;
  diamond: string;
  diamondDeep: string;
  enchanted: string;
  enchantedDeep: string;
  overlayScrim: string;
}

export type Palette = PaletteColors & {
  name: 'blue' | 'pink';
  label: string;
  statusBar: 'light' | 'dark';
};

const blueSpec: Omit<PaletteColors, 'canvas' | 'cardSurface' | 'slotSurface' | 'cardHighlightBorder' | 'cardShadowBorder' | 'slotHighlightBorder' | 'slotShadowBorder' | 'outline' | 'textPrimary' | 'textSecondary' | 'onAccent' | 'emerald' | 'emeraldDeep' | 'goldDeep' | 'redstone' | 'redstoneDeep' | 'diamond' | 'diamondDeep' | 'enchanted' | 'enchantedDeep' | 'overlayScrim'> = {
  bgTop: '#0B1736',
  bgBottom: '#060C20',
  panel: '#0E1A38',
  panelInner: '#081028',
  bevel: 'rgba(130,180,255,0.10)',
  slot: '#091230',
  slotEdge: '#1D3A75',
  border: '#2F57A3',
  borderSoft: '#16295A',
  barBorder: '#223F7C',
  barTrack: '#050B1E',
  text: '#E8EEFB',
  textHeading: '#CFE0FF',
  textMuted: '#9DB3DB',
  greeting: '#FFFFFF',
  primary: '#38BDF8',
  primaryEdge: '#0369A1',
  primaryInk: '#04132B',
  levelText: '#7DD3FC',
  barXp: '#38BDF8',
  barQuests: '#34D399',
  barTime: '#818CF8',
  barStreak: '#FBBF24',
  success: '#34D399',
  successEdge: '#0B7A52',
  successInk: '#052313',
  successText: '#34D399',
  warn: '#FBBF24',
  warnBg: 'rgba(251,191,36,0.12)',
  warnBorder: '#B8860B',
  dangerBg: 'rgba(248,113,113,0.12)',
  dangerBorder: '#B84B4B',
  successBg: 'rgba(52,211,153,0.12)',
  successBorder: '#1B6B52',
  gold: '#FBBF24',
  goldText: '#FCD34D',
  goldBg: 'rgba(251,191,36,0.12)',
  goldBorder: '#B8860B',
  goldEdge: '#6B4E08',
  danger: '#F87171',
  dangerEdge: '#7A2A1E',
  dangerInk: '#04132B',
  enchantedInk: '#04132B',
  navBg: '#081028',
  navActiveBg: '#12296A',
  navActiveFg: '#7DD3FC',
  secondaryBg: '#0A1534',
  secondaryEdge: '#050B1E',
  avatarBg: '#E9EDF5',
  avatarBorder: '#38BDF8',
  math: { fg: '#7DD3FC', border: '#1E5B86', bg: 'rgba(56,189,248,0.10)' },
  science: { fg: '#6EE7B7', border: '#1B6B52', bg: 'rgba(16,185,129,0.10)' },
  english: { fg: '#C4B5FD', border: '#4C3F8F', bg: 'rgba(139,92,246,0.12)' },
  general: { fg: '#FCD34D', border: '#B8860B', bg: 'rgba(251,191,36,0.10)' },
  icons: {
    gem: ['#22D3EE', '#A5F3FC'],
    hourglass: ['#818CF8', '#C7D2FE'],
    flame: ['#FBBF24', '#FDE68A'],
    coin: ['#F59E0B', '#FEF3C7'],
    book: ['#38BDF8', '#E0F2FE'],
    flask: ['#34D399', '#A7F3D0'],
    scroll: ['#A78BFA', '#EDE9FE'],
  },
};

const pinkSpec: Omit<PaletteColors, 'canvas' | 'cardSurface' | 'slotSurface' | 'cardHighlightBorder' | 'cardShadowBorder' | 'slotHighlightBorder' | 'slotShadowBorder' | 'outline' | 'textPrimary' | 'textSecondary' | 'onAccent' | 'emerald' | 'emeraldDeep' | 'goldDeep' | 'redstone' | 'redstoneDeep' | 'diamond' | 'diamondDeep' | 'enchanted' | 'enchantedDeep' | 'overlayScrim'> = {
  bgTop: '#FFE6F2',
  bgBottom: '#FFF8FC',
  panel: '#FFFFFF',
  panelInner: '#FFD3E8',
  bevel: 'rgba(255,255,255,0.9)',
  slot: '#FFE3F0',
  slotEdge: '#F2A6CB',
  border: '#E86AA6',
  borderSoft: '#F6CFE2',
  barBorder: '#E58AB7',
  barTrack: '#FFE0EE',
  text: '#4A1A3A',
  textHeading: '#7A2459',
  textMuted: '#7A4A6A',
  greeting: '#4A1A3A',
  primary: '#BE185D',
  primaryEdge: '#9D174D',
  primaryInk: '#FFFFFF',
  levelText: '#BE185D',
  barXp: '#EC4899',
  barQuests: '#EC4899',
  barTime: '#A78BFA',
  barStreak: '#F59E0B',
  success: '#059669',
  successEdge: '#1F9D70',
  successInk: '#02160C',
  successText: '#065F46',
  warn: '#B45309',
  warnBg: '#FFF1D6',
  warnBorder: '#E0A82E',
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
  dangerBorder: '#F87171',
  successBg: '#DCFCE7',
  successBorder: '#86D8B8',
  gold: '#F59E0B',
  goldText: '#92400E',
  goldBg: 'rgba(251,191,36,0.18)',
  goldBorder: '#D99A06',
  goldEdge: '#E0A82E',
  dangerEdge: '#9F1239',
  dangerInk: '#FFFFFF',
  enchantedInk: '#FFFFFF',
  navBg: '#FFF0F7',
  navActiveBg: '#FFD6EA',
  navActiveFg: '#BE185D',
  secondaryBg: '#FFF0F7',
  secondaryEdge: '#F2A6CB',
  avatarBg: '#F3EEF4',
  avatarBorder: '#BE185D',
  math: { fg: '#BE185D', border: '#F5A3C8', bg: 'rgba(236,72,153,0.10)' },
  science: { fg: '#047857', border: '#86D8B8', bg: 'rgba(16,185,129,0.12)' },
  english: { fg: '#6D28D9', border: '#C4B0F5', bg: 'rgba(139,92,246,0.10)' },
  general: { fg: '#92400E', border: '#D99A06', bg: 'rgba(251,191,36,0.18)' },
  icons: {
    gem: ['#EC4899', '#FBCFE8'],
    hourglass: ['#A78BFA', '#EDE9FE'],
    flame: ['#F59E0B', '#FDE68A'],
    coin: ['#F59E0B', '#FEF3C7'],
    book: ['#F472B6', '#FCE7F3'],
    flask: ['#10B981', '#A7F3D0'],
    scroll: ['#8B5CF6', '#EDE9FE'],
  },
};

/** Deep Blue — the dark reference look (default). */
export const blue: Palette = {
  ...blueSpec,
  name: 'blue',
  label: 'Deep Blue',
  statusBar: 'light',
  // legacy aliases
  canvas: blueSpec.bgTop,
  cardSurface: blueSpec.panel,
  slotSurface: blueSpec.slot,
  cardHighlightBorder: blueSpec.border,
  cardShadowBorder: blueSpec.panelInner,
  slotHighlightBorder: blueSpec.border,
  slotShadowBorder: blueSpec.slotEdge,
  outline: blueSpec.border,
  textPrimary: blueSpec.text,
  textSecondary: blueSpec.textHeading,
  onAccent: blueSpec.primaryInk,
  emerald: blueSpec.success,
  emeraldDeep: blueSpec.successEdge,
  goldDeep: blueSpec.goldText,
  redstone: blueSpec.danger,
  redstoneDeep: blueSpec.dangerEdge,
  diamond: blueSpec.primary,
  diamondDeep: blueSpec.primaryEdge,
  enchanted: blueSpec.barTime,
  enchantedDeep: '#4C3F8F',
  overlayScrim: 'rgba(4, 8, 22, 0.9)',
};

/** Light Pink — light theme: light panels, dark text. */
export const pink: Palette = {
  ...pinkSpec,
  name: 'pink',
  label: 'Light Pink',
  statusBar: 'dark',
  // legacy aliases
  canvas: pinkSpec.bgTop,
  cardSurface: pinkSpec.panel,
  slotSurface: pinkSpec.slot,
  cardHighlightBorder: pinkSpec.border,
  cardShadowBorder: pinkSpec.panelInner,
  slotHighlightBorder: pinkSpec.border,
  slotShadowBorder: pinkSpec.slotEdge,
  outline: pinkSpec.border,
  textPrimary: pinkSpec.text,
  textSecondary: pinkSpec.textHeading,
  onAccent: pinkSpec.primaryInk,
  emerald: pinkSpec.success,
  emeraldDeep: pinkSpec.successEdge,
  goldDeep: pinkSpec.goldText,
  redstone: pinkSpec.danger,
  redstoneDeep: pinkSpec.dangerEdge,
  diamond: pinkSpec.primary,
  diamondDeep: pinkSpec.primaryEdge,
  enchanted: '#6D28D9',
  enchantedDeep: '#5B21B6',
  overlayScrim: 'rgba(255, 248, 252, 0.95)',
};

export const themes = { blue, pink };

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Contrast ratio between two #RRGGBB colors (WCAG 2.x). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Text color for a label on a solid `bg` fill: white or a near-black ink,
 * whichever reads better. Non-hex colors (rgba, names) fall back to white.
 */
export function readableInk(bg: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(bg)) return '#FFFFFF';
  return contrastRatio('#FFFFFF', bg) >= contrastRatio('#04132B', bg) ? '#FFFFFF' : '#04132B';
}

export const fonts = {
  // Chakra Petch: crisp geometric tech-game HUD face for headings, numbers,
  // level text, chips, buttons and nav labels. Inter for readable body copy.
  px: 'ChakraPetch_600SemiBold',
  pxBold: 'ChakraPetch_700Bold',
  body: 'Inter_400Regular',
  bodyItalic: 'Inter_400Regular_Italic',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  bodyBoldItalic: 'Inter_700Bold_Italic',
} as const;

export const makeType = (t: Palette) => ({
  greeting: { fontFamily: fonts.pxBold, fontSize: 24, color: t.greeting },
  sectionTitle: { fontFamily: fonts.px, fontSize: 15, letterSpacing: 0.6, textTransform: 'uppercase' as const, color: t.textHeading },
  statNumber: { fontFamily: fonts.pxBold, fontSize: 24, lineHeight: 24, color: t.text },
  level: { fontFamily: fonts.pxBold, fontSize: 20, color: t.levelText },
  coins: { fontFamily: fonts.px, fontSize: 13, color: t.goldText },
  muted: { fontFamily: fonts.body, fontSize: 12, color: t.textMuted },
  questTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: t.text },
  button: { fontFamily: fonts.px, fontSize: 14 },
  nav: { fontFamily: fonts.px, fontSize: 11 },
});

export const space = { screenX: 14, gap: 12, panelPad: 14 } as const;
