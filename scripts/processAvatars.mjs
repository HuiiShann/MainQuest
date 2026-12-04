/**
 * processAvatars.mjs — automated batch background removal & alignment for
 * assets/avatars/.
 *
 * Pipeline per PNG:
 *   1. Backup the untouched original into .avatar_backup/ (never committed).
 *   2. Skip background removal when the image already has a transparent
 *      border ring (real alpha channel background).
 *   3. Otherwise flood-fill from the image borders, removing only the
 *      EXTERIOR background connected to the edges (color tolerance vs the
 *      border color), so interior whites (eyes, collars, spacesuits) survive.
 *   4. Binarize alpha to hard 0/255 edges (GPT images have noisy
 *      semi-transparent fringes) — thresholds at 128.
 *   5. Trim transparent margins, then center-pad onto a uniform 512x512
 *      transparent canvas scaled to a consistent content height (uniform
 *      baseline: characters keep the same height and bottom anchor, so
 *      switching outfits never jumps). Scaling is nearest-neighbor (crisp).
 *
 * Usage: node scripts/processAvatars.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const SRC_DIR = 'assets/avatars';
const BACKUP_DIR = '.avatar_backup';
const OUT_SIZE = 512;
/** All characters are normalized to this content height inside the square. */
const CONTENT_HEIGHT = 460;
const BG_TOLERANCE = 18; // per-channel tolerance from border color
const ALPHA_HARD_THRESHOLD = 128;

function loadPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function savePng(png, file) {
  fs.writeFileSync(file, PNG.sync.write(png));
}

/** Average color of the border ring (2px thick). */
function borderRingColor(png) {
  const { width, height, data } = png;
  let r = 0, g = 0, b = 0, n = 0;
  for (let x = 0; x < width; x++) {
    for (const y of [0, 1, height - 2, height - 1]) {
      const i = (y * width + x) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
  }
  for (let y = 0; y < height; y++) {
    for (const x of [0, 1, width - 2, width - 1]) {
      const i = (y * width + x) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
  }
  return [r / n, g / n, b / n];
}

/** True when >=95% of the border ring is (near-)transparent. */
function hasTransparentBorder(png) {
  const { width, height, data } = png;
  let transparent = 0, n = 0;
  for (let x = 0; x < width; x++) {
    for (const y of [0, 1, height - 2, height - 1]) {
      n++;
      if (data[(y * width + x) * 4 + 3] < 16) transparent++;
    }
  }
  for (let y = 0; y < height; y++) {
    for (const x of [0, 1, width - 2, width - 1]) {
      n++;
      if (data[(y * width + x) * 4 + 3] < 16) transparent++;
    }
  }
  return transparent / n >= 0.95;
}

/**
 * Remove only the exterior background: BFS flood-fill from every border
 * pixel whose color is within tolerance of the background color. Interior
 * pixels of the same color are only removed when connected to the border
 * through background pixels — eyes/collars/spacesuits stay intact.
 */
function removeExteriorBackground(png) {
  const { width, height, data } = png;
  const [br, bg, bb] = borderRingColor(png);
  const visited = new Uint8Array(width * height);
  const queue = [];
  const push = (x, y) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const i = idx * 4;
    const isBg =
      Math.abs(data[i] - br) <= BG_TOLERANCE &&
      Math.abs(data[i + 1] - bg) <= BG_TOLERANCE &&
      Math.abs(data[i + 2] - bb) <= BG_TOLERANCE;
    if (!isBg) return;
    visited[idx] = 1;
    queue.push(idx);
  };
  for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1); }
  for (let y = 0; y < height; y++) { push(y, 0); push(y, width - 1); }
  let removed = 0;
  while (queue.length) {
    const idx = queue.pop();
    data[idx * 4 + 3] = 0;
    removed++;
    const x = idx % width, y = (idx - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
  return removed;
}

/** Snap alpha to hard 0/255 (kills semi-transparent AI fringes). */
function binarizeAlpha(png) {
  const { width, height, data } = png;
  let changed = 0;
  for (let i = 0; i < width * height; i++) {
    const a = data[i * 4 + 3];
    const hard = a >= ALPHA_HARD_THRESHOLD ? 255 : 0;
    if (a !== hard) { data[i * 4 + 3] = hard; changed++; }
  }
  return changed;
}

/** Opaque-content bounding box (alpha >= 128). */
function contentBBox(png) {
  const { width, height, data } = png;
  let minx = width, maxx = -1, miny = height, maxy = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= ALPHA_HARD_THRESHOLD) {
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
    }
  }
  if (maxx < 0) return null;
  return { x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1 };
}

/** Nearest-neighbor resize of an RGBA buffer region. */
function nearestScale(src, sx, sy, sw, sh, dw, dh) {
  const out = Buffer.alloc(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const syy = sy + Math.min(sh - 1, Math.floor((y * sh) / dh));
    for (let x = 0; x < dw; x++) {
      const sxx = sx + Math.min(sw - 1, Math.floor((x * sw) / dw));
      const si = (syy * src.width + sxx) * 4;
      const di = (y * dw + x) * 4;
      out[di] = src.data[si]; out[di + 1] = src.data[si + 1];
      out[di + 2] = src.data[si + 2]; out[di + 3] = src.data[si + 3];
    }
  }
  return { data: out, width: dw, height: dh };
}

/**
 * Normalize: trim to content, scale to CONTENT_HEIGHT, and center-pad onto
 * OUT_SIZE x OUT_SIZE transparent. Bottom-aligned within a small margin so
 * feet share one baseline; horizontally centered.
 */
function normalizeToSquare(png) {
  const bbox = contentBBox(png);
  if (!bbox) throw new Error('no opaque content found');
  const dw = Math.max(1, Math.round((bbox.w * CONTENT_HEIGHT) / bbox.h));
  const scaled = nearestScale(png, bbox.x, bbox.y, bbox.w, bbox.h, dw, CONTENT_HEIGHT);
  const out = new PNG({ width: OUT_SIZE, height: OUT_SIZE });
  const baselineMargin = OUT_SIZE - CONTENT_HEIGHT; // split: keep feet near bottom
  const top = Math.round(baselineMargin * 0.45); // slight optical centering
  const left = Math.floor((OUT_SIZE - dw) / 2);
  for (let y = 0; y < scaled.height; y++) {
    for (let x = 0; x < scaled.width; x++) {
      const si = (y * scaled.width + x) * 4;
      const a = scaled.data[si + 3];
      if (a === 0) continue;
      const di = ((y + top) * OUT_SIZE + (x + left)) * 4;
      out.data[di] = scaled.data[si]; out.data[di + 1] = scaled.data[si + 1];
      out.data[di + 2] = scaled.data[si + 2]; out.data[di + 3] = a;
    }
  }
  return out;
}

// ---------------- Main ----------------
fs.mkdirSync(BACKUP_DIR, { recursive: true });
const files = fs.readdirSync(SRC_DIR).filter((f) => f.endsWith('.png')).sort();
const report = [];
for (const file of files) {
  const srcPath = path.join(SRC_DIR, file);
  const backupPath = path.join(BACKUP_DIR, file);
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(srcPath, backupPath);
  }
  // Always reprocess from the pristine backup so the script is idempotent.
  const png = loadPng(backupPath);
  const alreadyTransparent = hasTransparentBorder(png);
  let bgRemoved = 0;
  if (!alreadyTransparent) {
    bgRemoved = removeExteriorBackground(png);
  }
  const binarized = binarizeAlpha(png);
  const normalized = normalizeToSquare(png);
  savePng(normalized, srcPath);
  report.push({
    file,
    hadTransparentBg: alreadyTransparent,
    bgPixelsRemoved: bgRemoved,
    alphaBinarized: binarized,
    out: `${OUT_SIZE}x${OUT_SIZE}`,
  });
}
console.table(report);
const failures = report.filter((r) => r.hadTransparentBg === false && r.bgPixelsRemoved === 0);
if (failures.length) {
  console.error('WARNING: opaque images where flood-fill removed nothing:', failures.map((f) => f.file));
  process.exit(1);
}
console.log('Done: ' + report.length + ' avatars processed into ' + OUT_SIZE + 'x' + OUT_SIZE + ' transparent squares.');
