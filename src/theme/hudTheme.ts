/**
 * Game HUD theme tokens — deep-blue sci-fi HUD design system.
 * All colors, fonts, sizes and spacing for the restyle live here; screens
 * and components import from this module (no hard-coded hex elsewhere).
 */

export const colors = {
  bgTop: '#0B1736',
  bgBottom: '#060C20',
  panel: '#0E1A38',
  panelDeep: '#081028', // inner border line & nav bar
  slot: '#091230',
  slotDeep: '#050B1E',
  border: '#2F57A3',
  borderSoft: '#16295A', // dividers
  barBorder: '#223F7C',
  barTrack: '#050B1E',
  text: '#E8EEFB',
  textHeading: '#CFE0FF',
  textMuted: '#9DB3DB',
  white: '#FFFFFF',

  cyan: '#38BDF8',
  cyanLight: '#7DD3FC',
  emerald: '#34D399',
  emeraldDark: '#0B7A52',
  emeraldInk: '#052313',
  indigo: '#818CF8',
  gold: '#FBBF24',
  goldText: '#FCD34D',
  danger: '#F87171',
  navActiveBg: '#12296A',
  avatarBg: '#E9EDF5',

  redstone: '#F87171',
  redstoneDeep: '#7A2A1E',
  diamond: '#38BDF8',
  diamondDeep: '#0369A1',
  enchanted: '#818CF8',
  enchantedDeep: '#4C3F8F',
  overlayScrim: 'rgba(4, 8, 22, 0.9)',
  onAccent: '#04132B',

  // subject tags: text / border / background
  math: { fg: '#7DD3FC', border: '#1E5B86', bg: 'rgba(56,189,248,0.10)' },
  science: { fg: '#6EE7B7', border: '#1B6B52', bg: 'rgba(16,185,129,0.10)' },
  english: { fg: '#C4B5FD', border: '#4C3F8F', bg: 'rgba(139,92,246,0.12)' },
  general: { fg: '#FCD34D', border: '#B8860B', bg: 'rgba(251,191,36,0.10)' },
} as const;

export const fonts = {
  // Chakra Petch: crisp game-tech face for HUD headings/numbers/labels —
  // far more legible than a bitmap-style pixel font at small sizes.
  px: 'ChakraPetch_500Medium',
  pxBold: 'ChakraPetch_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
} as const;

export const type = {
  greeting: { fontFamily: fonts.pxBold, fontSize: 22, color: colors.white },
  sectionTitle: {
    fontFamily: fonts.pxBold,
    fontSize: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase' as const,
    color: colors.textHeading,
  },
  statNumber: { fontFamily: fonts.pxBold, fontSize: 22, lineHeight: 24, color: colors.text },
  level: { fontFamily: fonts.pxBold, fontSize: 18, color: colors.cyanLight },
  coins: { fontFamily: fonts.pxBold, fontSize: 13, color: colors.goldText },
  muted: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted },
  questTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text },
  // Action buttons read as body text — Inter 600 for maximum legibility.
  button: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  nav: { fontFamily: fonts.px, fontSize: 11 },
} as const;

export const space = { screenX: 14, gap: 12, panelPad: 14 } as const;
