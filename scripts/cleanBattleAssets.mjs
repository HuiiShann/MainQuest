/**
 * cleanBattleAssets.mjs — processes two battle assets:
 * 1. Cleans `assets/avatars/13_wizard_front_view.png` -> `assets/sprites/wizard_front_clean.png`
 *    removing all exterior white background AND the trapped white/light-gray
 *    gap between the wooden staff/wand and the wizard's purple robe while
 *    preserving the white beard and glowing blue crystal orb intact.
 * 2. Generates `assets/UI_emoji/heart_empty.png` from `assets/UI_emoji/heart_icon.png`, keeping
 *    ONLY the crisp black pixel outline so lost hearts appear as empty outlines.
 *
 * Run: node scripts/cleanBattleAssets.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

const ROOT = process.cwd();

function cleanWizardFront() {
  const srcPath = path.join(ROOT, 'assets', 'avatars', '13_wizard_front_view.png');
  const outDir = path.join(ROOT, 'assets', 'sprites');
  const outPath = path.join(outDir, 'wizard_front_clean.png');

  const png = PNG.sync.read(fs.readFileSync(srcPath));
  const { width, height, data } = png;

  const isBgLike = (x, y) => {
    const p = (y * width + x) * 4;
    const a = data[p + 3];
    if (a < 25) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const lum = (r + g + b) / 3;
    return lum >= 195 && maxC - minC <= 38;
  };

  // BFS flood-fill starting from all 4 edges AND every already-transparent pixel.
  const clear = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const seed = (x, y) => {
    const idx = y * width + x;
    if (clear[idx]) return;
    if (isBgLike(x, y)) {
      clear[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    seed(x, 0);
    seed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    seed(0, y);
    seed(width - 1, y);
  }
  // Also seed from any existing transparent pixels (handles enclosed cutouts open to alpha=0).
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (data[p + 3] < 25) {
        seed(x, y);
      }
    }
  }
  // Explicitly seed inside the lower wand-to-robe gap (x: 19%..38%, y: 60%..97%)
  // in case the staff & robe outline touch at the bottom edge.
  const gapX0 = Math.floor(width * 0.19);
  const gapX1 = Math.floor(width * 0.38);
  const gapY0 = Math.floor(height * 0.6);
  const gapY1 = Math.floor(height * 0.98);
  for (let y = gapY0; y <= gapY1; y++) {
    for (let x = gapX0; x <= gapX1; x++) {
      seed(x, y);
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const dirs = [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ];
    for (const [nx, ny] of dirs) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (clear[nIdx]) continue;
      if (isBgLike(nx, ny)) {
        clear[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Two gentle fringe passes to strip pale gray anti-alias speckles bordering `clear`.
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (clear[idx]) continue;
        const touchesClear =
          (x > 0 && clear[idx - 1]) ||
          (x + 1 < width && clear[idx + 1]) ||
          (y > 0 && clear[idx - width]) ||
          (y + 1 < height && clear[idx + width]);
        if (!touchesClear) continue;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        if (lum >= 160 && maxC - minC <= 40) {
          toClear.push(idx);
        }
      }
    }
    for (const idx of toClear) clear[idx] = 1;
  }

  for (let i = 0; i < clear.length; i++) {
    if (clear[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Keep only the largest connected component (drops stray isolated edge dust).
  const visited = new Uint8Array(width * height);
  let best = null;
  for (let i = 0; i < width * height; i++) {
    if (visited[i] || data[i * 4 + 3] === 0) continue;
    const comp = [];
    let qh = 0;
    comp.push(i);
    visited[i] = 1;
    while (qh < comp.length) {
      const cur = comp[qh++];
      const cx = cur % width;
      const cy = (cur - cx) / width;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (visited[nIdx] || data[nIdx * 4 + 3] === 0) continue;
          visited[nIdx] = 1;
          comp.push(nIdx);
        }
      }
    }
    if (!best || comp.length > best.length) best = comp;
  }
  const keep = new Uint8Array(width * height);
  if (best) for (const idx of best) keep[idx] = 1;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!keep[idx]) {
        data[idx * 4 + 3] = 0;
      } else {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const outW = maxX - minX + 1;
  const outH = maxY - minY + 1;
  const outPng = new PNG({ width: outW, height: outH });
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const s = ((minY + y) * width + (minX + x)) * 4;
      const d = (y * outW + x) * 4;
      outPng.data[d] = data[s];
      outPng.data[d + 1] = data[s + 1];
      outPng.data[d + 2] = data[s + 2];
      outPng.data[d + 3] = data[s + 3];
    }
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outPath, PNG.sync.write(outPng));
  console.log(`Cleaned wizard sprite -> ${path.relative(ROOT, outPath)} (${outW}x${outH})`);
}

function generateEmptyHeartOutline() {
  const srcPath = path.join(ROOT, 'assets', 'UI_emoji', 'heart_icon.png');
  const outPath = path.join(ROOT, 'assets', 'UI_emoji', 'heart_empty.png');

  const png = PNG.sync.read(fs.readFileSync(srcPath));
  const { width, height, data } = png;
  const out = new PNG({ width, height });
  out.data.fill(0);

  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];
    // Preserve ONLY the crisp dark/black outer pixel border of heart_icon.png.
    const lum = (r + g + b) / 3;
    if (a > 140 && lum < 65) {
      out.data[p] = r;
      out.data[p + 1] = g;
      out.data[p + 2] = b;
      out.data[p + 3] = a;
    }
  }

  fs.writeFileSync(outPath, PNG.sync.write(out));
  console.log(`Generated empty heart outline -> ${path.relative(ROOT, outPath)} (${width}x${height})`);
}

function cleanMultiComponentScene(srcFile, outFile, gapBoxes) {
  const srcPath = path.join(ROOT, 'assets', 'avatars', srcFile);
  const outDir = path.join(ROOT, 'assets', 'sprites');
  const outPath = path.join(outDir, outFile);

  const png = PNG.sync.read(fs.readFileSync(srcPath));
  const { width, height, data } = png;

  const isBgLike = (x, y) => {
    const p = (y * width + x) * 4;
    const a = data[p + 3];
    if (a < 25) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const lum = (r + g + b) / 3;
    return lum >= 185 && maxC - minC <= 40;
  };

  const clear = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const seed = (x, y) => {
    const idx = y * width + x;
    if (clear[idx]) return;
    if (isBgLike(x, y)) {
      clear[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    seed(x, 0);
    seed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    seed(0, y);
    seed(width - 1, y);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 25) seed(x, y);
    }
  }
  // Seed explicitly inside each target trapped gap (e.g. between legs / between wand and robe).
  for (const box of gapBoxes) {
    const x0 = Math.floor(width * box.x0);
    const x1 = Math.floor(width * box.x1);
    const y0 = Math.floor(height * box.y0);
    const y1 = Math.floor(height * box.y1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        seed(x, y);
      }
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const dirs = [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ];
    for (const [nx, ny] of dirs) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (clear[nIdx]) continue;
      if (isBgLike(nx, ny)) {
        clear[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Two gentle exterior fringe passes to strip pale gray anti-alias edges touching `clear`.
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (clear[idx]) continue;
        const touchesClear =
          (x > 0 && clear[idx - 1]) ||
          (x + 1 < width && clear[idx + 1]) ||
          (y > 0 && clear[idx - width]) ||
          (y + 1 < height && clear[idx + width]);
        if (!touchesClear) continue;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        if (lum >= 165 && maxC - minC <= 40) {
          toClear.push(idx);
        }
      }
    }
    for (const idx of toClear) clear[idx] = 1;
  }

  for (let i = 0; i < clear.length; i++) {
    if (clear[i]) data[i * 4 + 3] = 0;
  }

  // Drop tiny dust specks (< 35 pixels) while keeping ALL real art elements
  // (both characters, yellow celebration bursts, purple gloom bars, dizzy squiggle).
  const visited = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    if (visited[i] || data[i * 4 + 3] === 0) continue;
    const comp = [];
    let qh = 0;
    comp.push(i);
    visited[i] = 1;
    while (qh < comp.length) {
      const cur = comp[qh++];
      const cx = cur % width;
      const cy = (cur - cx) / width;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (visited[nIdx] || data[nIdx * 4 + 3] === 0) continue;
          visited[nIdx] = 1;
          comp.push(nIdx);
        }
      }
    }
    if (comp.length < 35) {
      for (const idx of comp) data[idx * 4 + 3] = 0;
    }
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outPath, PNG.sync.write(png));
  console.log(`Cleaned battle scene -> ${path.relative(ROOT, outPath)} (${width}x${height})`);
}

cleanWizardFront();
generateEmptyHeartOutline();
cleanMultiComponentScene('17_male_wins_wizard_defeated.png', 'male_wins_clean.png', [
  // Gap between the boy's legs & under shoes
  { x0: 0.16, x1: 0.34, y0: 0.78, y1: 0.99 },
  // Gap between wizard staff and purple robe
  { x0: 0.56, x1: 0.68, y0: 0.68, y1: 0.97 },
]);
cleanMultiComponentScene('18_wizard_wins_male_defeated.png', 'wizard_wins_clean.png', [
  // Trapped white gap between wizard's wand/staff and purple robe
  { x0: 0.15, x1: 0.27, y0: 0.56, y1: 0.96 },
]);
