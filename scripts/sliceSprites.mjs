/**
 * sliceSprites.mjs — cleans, auto-slices, and foot-aligns the 4x4 male & female
 * character sprite sheets into 32 transparent PNG frames under:
 *   assets/sprites/female/{down,left,right,up}_{0,1,2,3}.png
 *   assets/sprites/male/{down,left,right,up}_{0,1,2,3}.png
 *
 * Pipeline per sheet (4 rows x 4 cols):
 *   Row 0: down  | Row 1: left  | Row 2: right  | Row 3: up
 *   1. Edge/border BFS flood-fill removes exterior white background while
 *      preserving enclosed white shirts/socks inside dark character outlines.
 *   2. Two gentle exterior-fringe passes clean JPEG light-gray halo artifacts
 *      bordering the transparent background without touching enclosed whites.
 *   3. Tight bounding box is detected per frame and every frame is placed into
 *      a uniform square PNG centered horizontally and anchored to a consistent
 *      bottom-foot baseline so animations & direction changes never jitter.
 *
 * Run: node scripts/sliceSprites.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Jimp = require('jimp-compact');
const { PNG } = require('pngjs');

const ROOT = process.cwd();
const DIRECTIONS = ['down', 'left', 'right', 'up'];
const COLS = 4;
const ROWS = 4;
const BOTTOM_PAD = 8;

const SHEETS = [
  {
    variant: 'male',
    src: path.join(ROOT, 'scripts', 'sprite-sources', 'male.jpg'),
    outDir: path.join(ROOT, 'assets', 'sprites', 'male'),
  },
  {
    variant: 'female',
    src: path.join(ROOT, 'scripts', 'sprite-sources', 'female.jpg'),
    outDir: path.join(ROOT, 'assets', 'sprites', 'female'),
  },
];

function isExteriorBackgroundPixel(r, g, b) {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const lum = (r + g + b) / 3;
  // Bright near-white / pale gray background outside the dark character outline.
  return lum >= 220 && maxC - minC <= 32;
}

function isHaloFringePixel(r, g, b) {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const lum = (r + g + b) / 3;
  // Faint JPEG gray/white halo immediately touching already-transparent background.
  return lum >= 175 && maxC - minC <= 36;
}

/**
 * Extract one cell (x0, y0, cellW, cellH), run border flood-fill background
 * removal + exterior fringe cleanup, and return its tight cropped RGBA buffer.
 */
function cleanCell(bitmap, x0, y0, cellW, cellH) {
  const rgba = new Uint8Array(cellW * cellH * 4);
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const srcIdx = ((y0 + y) * bitmap.width + (x0 + x)) * 4;
      const dstIdx = (y * cellW + x) * 4;
      rgba[dstIdx] = bitmap.data[srcIdx];
      rgba[dstIdx + 1] = bitmap.data[srcIdx + 1];
      rgba[dstIdx + 2] = bitmap.data[srcIdx + 2];
      rgba[dstIdx + 3] = 255;
    }
  }

  // Step 1: BFS flood-fill from all 4 border edges of the cell.
  const bg = new Uint8Array(cellW * cellH);
  const queue = new Int32Array(cellW * cellH);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const idx = y * cellW + x;
    if (bg[idx]) return;
    const p = idx * 4;
    if (isExteriorBackgroundPixel(rgba[p], rgba[p + 1], rgba[p + 2])) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < cellW; x++) {
    trySeed(x, 0);
    trySeed(x, cellH - 1);
  }
  for (let y = 0; y < cellH; y++) {
    trySeed(0, y);
    trySeed(cellW - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % cellW;
    const cy = (cur - cx) / cellW;

    const neighbors = [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= cellW || ny >= cellH) continue;
      const nIdx = ny * cellW + nx;
      if (bg[nIdx]) continue;
      const p = nIdx * 4;
      if (isExteriorBackgroundPixel(rgba[p], rgba[p + 1], rgba[p + 2])) {
        bg[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Step 2: Two exterior halo-cleanup passes (only touches pixels adjacent to `bg`).
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        const idx = y * cellW + x;
        if (bg[idx]) continue;
        const hasBgNeighbor =
          (x > 0 && bg[idx - 1]) ||
          (x + 1 < cellW && bg[idx + 1]) ||
          (y > 0 && bg[idx - cellW]) ||
          (y + 1 < cellH && bg[idx + cellW]);
        if (!hasBgNeighbor) continue;
        const p = idx * 4;
        if (isHaloFringePixel(rgba[p], rgba[p + 1], rgba[p + 2])) {
          toClear.push(idx);
        }
      }
    }
    for (const idx of toClear) {
      bg[idx] = 1;
    }
  }

  // Apply transparency and drop tiny stray isolated specks on the outer margin.
  for (let i = 0; i < bg.length; i++) {
    if (bg[i]) {
      rgba[i * 4 + 3] = 0;
    }
  }

  // Step 3: Keep only the main connected character component (drops any stray 1-2px edge noise).
  const visited = new Uint8Array(cellW * cellH);
  let bestComp = null;
  for (let i = 0; i < cellW * cellH; i++) {
    if (visited[i] || rgba[i * 4 + 3] === 0) continue;
    const comp = [];
    let qHead = 0;
    comp.push(i);
    visited[i] = 1;
    while (qHead < comp.length) {
      const cur = comp[qHead++];
      const cx = cur % cellW;
      const cy = (cur - cx) / cellW;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cellW || ny >= cellH) continue;
          const nIdx = ny * cellW + nx;
          if (visited[nIdx] || rgba[nIdx * 4 + 3] === 0) continue;
          visited[nIdx] = 1;
          comp.push(nIdx);
        }
      }
    }
    if (!bestComp || comp.length > bestComp.length) {
      bestComp = comp;
    }
  }

  const keep = new Uint8Array(cellW * cellH);
  if (bestComp) {
    for (const idx of bestComp) keep[idx] = 1;
  }

  // Compute tight bounding box of the character component.
  let minX = cellW;
  let minY = cellH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const idx = y * cellW + x;
      if (!keep[idx]) {
        rgba[idx * 4 + 3] = 0;
        continue;
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`Empty sprite detected at cell (${x0}, ${y0})`);
  }

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const cropped = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const srcIdx = ((minY + y) * cellW + (minX + x)) * 4;
      const dstIdx = (y * w + x) * 4;
      cropped[dstIdx] = rgba[srcIdx];
      cropped[dstIdx + 1] = rgba[srcIdx + 1];
      cropped[dstIdx + 2] = rgba[srcIdx + 2];
      cropped[dstIdx + 3] = rgba[srcIdx + 3];
    }
  }

  return { w, h, data: cropped };
}

function writeAlignedPng(sprite, frameSize, outPath) {
  const png = new PNG({ width: frameSize, height: frameSize });
  png.data.fill(0);

  // Center horizontally, anchor feet strictly to bottom baseline (frameSize - BOTTOM_PAD).
  const destX = Math.round((frameSize - sprite.w) / 2);
  const destY = Math.max(0, frameSize - BOTTOM_PAD - sprite.h);

  for (let y = 0; y < sprite.h; y++) {
    const ty = destY + y;
    if (ty < 0 || ty >= frameSize) continue;
    for (let x = 0; x < sprite.w; x++) {
      const tx = destX + x;
      if (tx < 0 || tx >= frameSize) continue;
      const sIdx = (y * sprite.w + x) * 4;
      const dIdx = (ty * frameSize + tx) * 4;
      png.data[dIdx] = sprite.data[sIdx];
      png.data[dIdx + 1] = sprite.data[sIdx + 1];
      png.data[dIdx + 2] = sprite.data[sIdx + 2];
      png.data[dIdx + 3] = sprite.data[sIdx + 3];
    }
  }

  const buffer = PNG.sync.write(png);
  fs.writeFileSync(outPath, buffer);
}

async function main() {
  const allExtracted = [];
  let maxW = 0;
  let maxH = 0;

  for (const sheet of SHEETS) {
    const image = await Jimp.read(sheet.src);
    const { width, height } = image.bitmap;
    const cellW = Math.floor(width / COLS);
    const cellH = Math.floor(height / ROWS);
    console.log(`Loaded ${sheet.variant}: ${width}x${height} (cell ${cellW}x${cellH})`);

    const frames = [];
    for (let row = 0; row < ROWS; row++) {
      const dir = DIRECTIONS[row];
      for (let col = 0; col < COLS; col++) {
        const sprite = cleanCell(image.bitmap, col * cellW, row * cellH, cellW, cellH);
        if (sprite.w > maxW) maxW = sprite.w;
        if (sprite.h > maxH) maxH = sprite.h;
        frames.push({ dir, col, sprite });
      }
    }
    allExtracted.push({ sheet, frames });
  }

  // Uniform square frame box shared across all 32 frames (male + female match scale!).
  const frameSize = Math.ceil((Math.max(maxW, maxH) + BOTTOM_PAD * 2) / 8) * 8;
  console.log(`Max tight sprite bbox: ${maxW}x${maxH} -> uniform square frame: ${frameSize}x${frameSize}`);

  for (const { sheet, frames } of allExtracted) {
    fs.mkdirSync(sheet.outDir, { recursive: true });
    for (const { dir, col, sprite } of frames) {
      const fileName = `${dir}_${col}.png`;
      const outPath = path.join(sheet.outDir, fileName);
      writeAlignedPng(sprite, frameSize, outPath);
    }
    console.log(`Wrote 16 aligned PNG frames to ${path.relative(ROOT, sheet.outDir)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
