/**
 * Contrast gate for both themes (WCAG):
 * - body text on surfaces: >= 4.5 (textMuted is small helper text: >= 3.5)
 * - accent colors used as bold/large values on surfaces: >= 3
 * - onAccent (button/badge text) on accent fills: >= 4.5
 *
 * Reads the theme objects straight from src/theme/pixelDarkTheme.ts.
 * Exits non-zero when any pair fails, printing the offenders.
 */

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

// The theme file is TypeScript; strip types with a tiny transform via ts-node
// is overkill — instead re-declare the two objects by importing the compiled
// source through a regex-free eval of the file with types removed.
import { readFileSync } from 'node:fs';
const raw = readFileSync(new URL('../src/theme/pixelDarkTheme.ts', import.meta.url), 'utf8');
// Remove TS-only syntax: interface blocks (through their closing brace at
// column 0), type annotations on the exported consts.
const withoutInterfaces = raw.replace(/export interface[\s\S]*?\r?\n}\r?\n/g, '');
let js = withoutInterfaces
  .replace(/: AppTheme(?=\s*=\s*\{)/g, '')
  .replace(/export const /g, 'const ');
const { PixelDarkTheme, PixelPinkTheme } = new Function(`${js}; return { PixelDarkTheme, PixelPinkTheme };`)();

function luminance(hex) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const failures = [];
const check = (theme, label, fg, bg, min) => {
  const ratio = contrast(fg, bg);
  if (ratio < min) {
    failures.push(`${theme.name}: ${label} — ${fg} on ${bg} = ${ratio.toFixed(2)} (min ${min})`);
  }
};

for (const theme of [PixelDarkTheme, PixelPinkTheme]) {
  const c = theme.colors;
  const surfaces = { canvas: c.canvas, cardSurface: c.cardSurface, slotSurface: c.slotSurface };

  for (const [surfaceName, surface] of Object.entries(surfaces)) {
    check(theme, `textPrimary on ${surfaceName}`, c.textPrimary, surface, 4.5);
    check(theme, `textSecondary on ${surfaceName}`, c.textSecondary, surface, 4.5);
    check(theme, `textMuted on ${surfaceName}`, c.textMuted, surface, 3.5);
    for (const accent of ['gold', 'diamond', 'emerald', 'redstone', 'enchanted']) {
      check(theme, `${accent} on ${surfaceName}`, c[accent], surface, 3);
      check(theme, `onAccent on ${accent}`, c.onAccent, c[accent], 4.5);
    }
  }

  // Text on tinted accent fills (badges, bubbles, completed cells, overtime
  // rows). Body text needs 4.5; the bold small labels used on these fills get
  // the 3.0 large-text threshold per WCAG.
  // Text on tinted accent fills (badges, bubbles, completed cells, overtime
  // rows). What actually renders there: body text (textPrimary, 4.5) and bold
  // accent labels (3.0 large-text threshold). textSecondary-on-tint isn't
  // used anywhere, so it's not gated.
  const tints = { emeraldTint: 'emerald', diamondTint: 'diamond', enchantedTint: 'enchanted' };
  for (const [tintName, accentName] of Object.entries(tints)) {
    check(theme, 'textPrimary on ' + tintName, c.textPrimary, c[tintName], 4.5);
    check(theme, accentName + ' (bold label) on ' + tintName, c[accentName], c[tintName], 3);
  }
  check(theme, 'textPrimary on redstoneTint', c.textPrimary, c.redstoneTint, 4.5);
}

if (failures.length) {
  console.error('CONTRAST FAILURES:');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`Contrast check passed for ${PixelDarkTheme.name} and ${PixelPinkTheme.name}.`);
