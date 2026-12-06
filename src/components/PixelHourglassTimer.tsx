import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeContext';

interface Props {
  /** Height of the hourglass graphic in px. */
  size: number;
  /** Fraction of the sand still in the top bulb, 0..1. */
  progress: number;
  /** Colour of the time text (accent for the current phase). */
  color: string;
  /** Big text under the glass, e.g. 24:59. */
  time: string;
  /** Small label above the glass (e.g. FOCUS). */
  label?: string;
  /** Small line under the time. */
  caption?: string;
}

/**
 * Hi-res pixel hourglass in the same language as the small hourglass icon:
 * wooden caps with grain, light-blue glass with highlight/shade, black outline,
 * golden sand with a lit surface and a dotted stream. Sand level follows the countdown.
 */
const PALETTE: Record<string, string> = {
  K: '#0B0D0F', // outline
  '1': '#4E3018', // wood darkest
  '2': '#6B4423', // wood dark
  '3': '#8A5A2B', // wood mid
  '4': '#B07A3A', // wood light
  '5': '#D49A52', // wood highlight
  L: '#9BD8F2', // glass
  H: '#E4F8FF', // glass shine
  D: '#62AED2', // glass shade
  Y: '#F3C623', // sand
  A: '#FFE580', // sand lit
  E: '#C98F12', // sand shade
};

const W = 36;
const H = 56;
const CAP = 6;
const BODY = H - CAP * 2; // 44
const HALF = BODY / 2; // 22
const NECK = 3; // half-width at the neck (incl. outline)
const MAX_HW = 14; // half-width at the widest point (incl. outline)

/** Glass half-width at distance r from the neck (0..HALF-1). */
function hwAt(r: number): number {
  const t = Math.min(1, (r / (HALF - 1)) * 1.3);
  return NECK + Math.round((MAX_HW - NECK) * (1 - Math.pow(1 - t, 1.7)));
}

function capCell(y: number, x: number, top: boolean): string | null {
  const row = top ? y : H - 1 - y; // 0 = outer edge
  if (row === 0) return x === 0 || x === W - 1 ? null : 'K';
  if (x === 0 || x === W - 1) return 'K';
  if (row === CAP - 1) return 'K'; // edge touching the glass
  // shading: lit side faces outward, dark side faces the glass
  const lit = top ? ['5', '4', '3', '2'] : ['2', '3', '4', '5'];
  const base = lit[row - 1];
  // wood grain streaks
  if ((x * 5 + row * 11) % 9 === 0 && row !== 1 && row !== CAP - 2) return top ? '2' : '3';
  if (x === 1) return top ? '4' : '3';
  if (x === W - 2) return '1';
  return base;
}

export function PixelHourglassTimer({ size, progress, color, time, label, caption }: Props) {
  const theme = useAppTheme();
  const cell = Math.max(3, Math.floor(size / H));
  const f = Math.min(1, Math.max(0, progress));
  const streaming = f > 0 && f < 1;

  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!streaming) return;
    const id = setInterval(() => setTick((t) => (t + 1) % 4), 300);
    return () => clearInterval(id);
  }, [streaming]);

  const rows = useMemo(() => {
    const cx = W / 2;
    const grid: (string | null)[][] = Array.from({ length: H }, () => Array<string | null>(W).fill(null));

    const topBase = Math.round(f * HALF);
    const amount = streaming ? Math.max(2.5, (1 - f) * HALF) : (1 - f) * HALF; // always a little sand below once it runs
    const flat = Math.round(amount * 0.5);
    const peak = amount - flat;
    const pileAt = (d: number) => Math.min(HALF - 1, flat + Math.max(0, Math.round(peak * 1.3 - d * 0.9)));
    const dipAt = (d: number) => (topBase < 4 ? 0 : d < 2 ? 2 : d < 5 ? 1 : 0);

    for (let y = 0; y < H; y++) {
      const inTopCap = y < CAP;
      const inBotCap = y >= H - CAP;
      if (inTopCap || inBotCap) {
        for (let x = 0; x < W; x++) grid[y][x] = capCell(y, x, inTopCap);
        continue;
      }
      const row = y - CAP;
      const topBulb = row < HALF;
      const r = topBulb ? HALF - 1 - row : row - HALF; // distance from neck
      const rb = topBulb ? 0 : HALF - 1 - r; // rows above the bottom cap, bottom bulb only
      const hw = hwAt(r);
      const edgeRow = topBulb ? row === 0 : row === BODY - 1;

      for (let x = 0; x < W; x++) {
        const left = x < cx;
        const d = left ? cx - 1 - x : x - cx;
        if (d >= hw) continue;
        if (d === hw - 1 || edgeRow) {
          grid[y][x] = 'K';
          continue;
        }
        // sand?
        let sand = false;
        let surface = 0; // 1 = lit top, 2 = dither row under it
        if (topBulb) {
          const lvl = topBase - dipAt(d);
          if (r < lvl) {
            sand = true;
            if (r === lvl - 1) surface = 1;
            else if (r === lvl - 2) surface = 2;
          }
        } else {
          const h = pileAt(d);
          if (f < 1 && rb < h) {
            sand = true;
            if (rb === h - 1) surface = 1;
            else if (rb === h - 2) surface = 2;
          }
        }
        if (sand) {
          let c = 'Y';
          if (surface === 1) c = 'A';
          else if (surface === 2) c = (x + y) % 2 === 0 ? 'A' : 'Y';
          else if (d >= hw - 3 && !left) c = 'E';
          else if (!topBulb && rb <= 1) c = 'E';
          else if (topBulb && r <= 1) c = 'Y';
          grid[y][x] = c;
          continue;
        }
        // glass
        let c = 'L';
        if (left && d === hw - 3 && r > 2 && r % 8 !== 7) c = 'H';
        else if (left && d === hw - 4 && r > 4 && r % 8 === 2) c = 'H';
        else if (!left && d === hw - 2) c = 'D';
        grid[y][x] = c;
      }

      // thin dotted stream: only below the neck, down to the top of the pile
      if (streaming && !topBulb) {
        const pileTop = HALF - pileAt(0);
        if (r < pileTop - 1) {
          const k = (y + tick) % 4;
          if (k === 0) grid[y][cx - 1] = 'A';
          else if (k === 2) grid[y][cx] = 'Y';
        }
      }
    }
    return grid;
  }, [f, streaming, tick]);

  return (
    <View style={{ alignItems: 'center' }}>
      {label ? (
        <Text style={{ fontFamily: theme.typography.mono, fontSize: 13, color: theme.textMuted, letterSpacing: 2, marginBottom: 8 }}>
          {label}
        </Text>
      ) : null}
      <Svg width={cell * W} height={cell * H}>
        {rows.map((row, y) => {
          const runs: React.ReactNode[] = [];
          let x = 0;
          while (x < W) {
            const c = row[x];
            if (!c) {
              x++;
              continue;
            }
            let len = 1;
            while (x + len < W && row[x + len] === c) len++;
            runs.push(<Rect key={`${y}-${x}`} x={x * cell} y={y * cell} width={len * cell} height={cell} fill={PALETTE[c]} />);
            x += len;
          }
          return runs;
        })}
      </Svg>
      <Text style={{ fontFamily: theme.typography.mono, fontSize: 40, fontWeight: '700', color, marginTop: 10 }}>{time}</Text>
      {caption ? (
        <Text style={{ fontFamily: theme.typography.mono, fontSize: 12, color: theme.textSecondary, marginTop: 2, letterSpacing: 1 }}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}
