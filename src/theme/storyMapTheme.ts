/**
 * storyMapTheme — warm fantasy-RPG palette for the Story map interfaces
 * (Choose Map, Subject Roadmap, Chapter Building), sampled from the
 * Fantasy RPG Roadmap reference. The dark pixel HUD theme stays untouched;
 * these tokens only color the maps themselves.
 */

export const FantasyMapColors = {
  // Forest canopy & border framing (warm autumn / russet trees)
  treeAmber: '#C98A3E',
  treeRusset: '#9C5A2B',
  treeBark: '#6E3B23',
  // Meadow & clearing ground (moss / sage greens)
  moss: '#7DA856',
  mossDeep: '#5E8742',
  mossLight: '#96BD68',
  // Dirt paths & trail borders
  path: '#C79B63',
  pathDeep: '#A37644',
  pathHighlight: '#D7E8B8',
  pathCream: '#F2DFB6',
  // Wooden signboards, banners & frames (parchment + carved timber)
  parchment: '#E6C28A',
  timber: '#B57C46',
  timberDeep: '#6B3E26',
  umberOutline: '#3B2216',
  signText: '#2B180E',
  // Map accents
  water: '#6CA6C1',
  goldActive: '#F0B43C',
  bossRed: '#D65A47',
} as const;
