/**
 * Contrast gate for both HUD themes (WCAG 2.x, normal-size text = 4.5).
 *
 * - Text tokens (text, textHeading, textMuted, goldText, successText, danger,
 *   enchanted, levelText) on every surface they are placed on.
 * - Each HudButton variant's label on its fill.
 * - Nav active label on its pill.
 *
 * Reads the palettes from src/theme/hudTheme.ts directly: Node 22.18+/24
 * strips TypeScript types natively, so no build step is needed.
 * Exits non-zero when any pair fails, printing the offenders.
 */

import { themes, contrastRatio } from '../src/theme/hudTheme.ts';

const MIN_TEXT = 4.5;

/** Resolve '#RRGGBB' or 'rgba(r,g,b,a)' over an opaque base to '#RRGGBB'. */
function solid(color, base) {
  const m = color.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/);
  if (!m) return color;
  const b = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  const a = Number(m[4]);
  const mixed = [1, 2, 3].map((i, k) => Math.round(Number(m[i]) * a + b[k] * (1 - a)));
  return '#' + mixed.map((v) => v.toString(16).padStart(2, '0')).join('');
}

const failures = [];
const check = (theme, label, fg, bg, min = MIN_TEXT) => {
  const ratio = contrastRatio(fg, bg);
  if (ratio < min) failures.push(`${theme.name}: ${label} — ${fg} on ${bg} = ${ratio.toFixed(2)} (min ${min})`);
};

for (const t of Object.values(themes)) {
  const surfaces = { panel: t.panel, panelInner: t.panelInner, slot: t.slot, bgTop: t.bgTop, navBg: t.navBg };
  const textTokens = ['text', 'textHeading', 'textMuted', 'goldText', 'successText', 'danger', 'enchanted', 'levelText'];

  for (const [surfaceName, surface] of Object.entries(surfaces)) {
    for (const token of textTokens) check(t, `${token} on ${surfaceName}`, t[token], surface);
  }

  // HudButton variants (see src/components/hud.tsx). goldBg is translucent: drawn over a panel.
  check(t, 'verify button label', t.successInk, t.success);
  check(t, 'primary button label', t.primaryInk, t.primary);
  check(t, 'secondary button label', t.text, t.secondaryBg);
  check(t, 'gold button label', t.goldText, solid(t.goldBg, t.panel));
  check(t, 'danger button label', t.dangerInk, t.danger);
  check(t, 'enchanted button label', t.enchantedInk, t.enchanted);

  check(t, 'nav active label', t.navActiveFg, t.navActiveBg);
}

if (failures.length) {
  console.error('CONTRAST FAILURES:');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`Contrast check passed for ${Object.keys(themes).join(' and ')}.`);
