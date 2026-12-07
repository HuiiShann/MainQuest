/**
 * sliceOutfitSprites.mjs — slices a 4x4 outfit walk sheet (PNG on a solid white
 * background, rows = down, left, right, up) into 16 transparent frames:
 *   assets/sprites/outfits/<skin>/<variant>/{down,left,right,up}_{0..3}.png
 *
 * All 16 frames share ONE crop box (the union of every frame) so the walk-cycle
 * bob and stride are preserved and nothing jitters between frames. The crop is
 * scaled up with nearest-neighbour to the same 248px frame size as the school
 * uniform frames and anchored to the same bottom baseline.
 *
 * Usage: node scripts/sliceOutfitSprites.mjs <skin> <variant> <sheet.png> [cells=4]
 *   e.g. node scripts/sliceOutfitSprites.mjs knight male scripts/sprite-sources/knight_walk_v3_256.png
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

const DIRECTIONS = ['down', 'left', 'right', 'up'];
const FRAME = 248;
const BOTTOM_PAD = 8;

const [skin, variant, sheetPath, cellsArg] = process.argv.slice(2);
if (!skin || !variant || !sheetPath) {
  console.error('Usage: node scripts/sliceOutfitSprites.mjs <skin> <variant> <sheet.png> [cells=4]');
  process.exit(1);
}
const CELLS = Number(cellsArg ?? 4);

const sheet = PNG.sync.read(fs.readFileSync(sheetPath));
const cell = sheet.width / CELLS;
if (!Number.isInteger(cell) || sheet.height !== sheet.width) {
  throw new Error(`Sheet must be square and divisible by ${CELLS}; got ${sheet.width}x${sheet.height}`);
}

/** Exterior white (flood-filled from the cell border) becomes transparent. */
const isWhite = (r, g, b) => r >= 250 && g >= 250 && b >= 250;

function extractCell(col, row) {
  const rgba = new Uint8Array(cell * cell * 4);
  for (let y = 0; y < cell; y++) {
    for (let x = 0; x < cell; x++) {
      const s = ((row * cell + y) * sheet.width + col * cell + x) * 4;
      const d = (y * cell + x) * 4;
      rgba[d] = sheet.data[s];
      rgba[d + 1] = sheet.data[s + 1];
      rgba[d + 2] = sheet.data[s + 2];
      rgba[d + 3] = 255;
    }
  }
  const bg = new Uint8Array(cell * cell);
  const stack = [];
  const seed = (x, y) => {
    const i = y * cell + x;
    if (bg[i] || !isWhite(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let k = 0; k < cell; k++) {
    seed(k, 0);
    seed(k, cell - 1);
    seed(0, k);
    seed(cell - 1, k);
  }
  while (stack.length) {
    const cur = stack.pop();
    const cx = cur % cell;
    const cy = (cur - cx) / cell;
    if (cx > 0) seed(cx - 1, cy);
    if (cx + 1 < cell) seed(cx + 1, cy);
    if (cy > 0) seed(cx, cy - 1);
    if (cy + 1 < cell) seed(cx, cy + 1);
  }
  for (let i = 0; i < bg.length; i++) if (bg[i]) rgba[i * 4 + 3] = 0;
  return rgba;
}

const frames = [];
let minX = cell;
let minY = cell;
let maxX = -1;
let maxY = -1;
for (let row = 0; row < CELLS; row++) {
  for (let col = 0; col < CELLS; col++) {
    const rgba = extractCell(col, row);
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        if (rgba[(y * cell + x) * 4 + 3] === 0) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    frames.push({ row, col, rgba });
  }
}

const w = maxX - minX + 1;
const h = maxY - minY + 1;
const scale = Math.max(1, Math.floor(Math.min((FRAME - 8) / w, (FRAME - BOTTOM_PAD - 4) / h)));
const outW = w * scale;
const outH = h * scale;
const destX = Math.round((FRAME - outW) / 2);
const destY = FRAME - BOTTOM_PAD - outH;

const outDir = path.join(process.cwd(), 'assets', 'sprites', 'outfits', skin, variant);
fs.mkdirSync(outDir, { recursive: true });

for (const { row, col, rgba } of frames) {
  const png = new PNG({ width: FRAME, height: FRAME });
  png.data.fill(0);
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const sx = minX + Math.floor(x / scale);
      const sy = minY + Math.floor(y / scale);
      const s = (sy * cell + sx) * 4;
      if (rgba[s + 3] === 0) continue;
      const d = ((destY + y) * FRAME + destX + x) * 4;
      png.data[d] = rgba[s];
      png.data[d + 1] = rgba[s + 1];
      png.data[d + 2] = rgba[s + 2];
      png.data[d + 3] = 255;
    }
  }
  fs.writeFileSync(path.join(outDir, `${DIRECTIONS[row]}_${col}.png`), PNG.sync.write(png));
}

console.log(`${skin}/${variant}: 16 frames, crop ${w}x${h} x${scale} -> ${outDir}`);
