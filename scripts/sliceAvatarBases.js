/**
 * Slice the two school-uniform characters from the reference sheet
 * (transparent PNG, ~3x pixel-art) into clean 1x art sprites for
 * assets/avatar/base/ and assets/avatar/defaults/.
 *
 * Usage: node scripts/sliceAvatarBases.js <source.png>
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const SOURCE = process.argv[2] || 'C:/Users/User/Downloads/transparent_background_pixel_art_image_clean_png.png';
const SCALE = 3;
// Opaque content bounding boxes (physical px) found by analysis:
//   male:   x 217-746, y 103-862
//   female: x 803-1313, y 166-863
const CHARS = {
  male: { x0: 217, x1: 746, y0: 103, y1: 862 },
  female: { x0: 803, x1: 1313, y0: 166, y1: 863 },
};

const png = PNG.sync.read(fs.readFileSync(SOURCE));
const { width, data } = png;

function getPixel(x, y) {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
}

/**
 * Downsample a block of SCALE x SCALE physical pixels to one art pixel.
 * A block is opaque when at least half its pixels are opaque (a >= 128);
 * its color is the average over the opaque pixels (snaps anti-aliased
 * edge blocks to their dominant side). Keeps hard pixel edges.
 */
function voteBlock(bx, by) {
  let rSum = 0, gSum = 0, bSum = 0, n = 0;
  for (let dy = 0; dy < SCALE; dy++) {
    for (let dx = 0; dx < SCALE; dx++) {
      const [r, g, b, a] = getPixel(bx + dx, by + dy);
      if (a >= 128) { rSum += r; gSum += g; bSum += b; n++; }
    }
  }
  if (n * 2 < SCALE * SCALE) return [0, 0, 0, 0];
  return [Math.round(rSum / n), Math.round(gSum / n), Math.round(bSum / n), 255];
}

/** Build a flat palette from the (noisy) opaque pixels: greedy clustering
 *  by frequency with a distance threshold, then map every pixel to its
 *  nearest palette color so the output has crisp, uniform art pixels. */
function quantize(pixels) {
  const counts = new Map();
  for (const [r, g, b, a] of pixels) {
    if (a === 0) continue;
    const key = (r >> 3) + ',' + (g >> 3) + ',' + (b >> 3);
    const cur = counts.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    cur.r += r; cur.g += g; cur.b += b; cur.n++;
    counts.set(key, cur);
  }
  const candidates = [...counts.values()]
    .map((c) => ({ r: Math.round(c.r / c.n), g: Math.round(c.g / c.n), b: Math.round(c.b / c.n), n: c.n }))
    .sort((a, b) => b.n - a.n);
  const THRESH = 28; // absorb noise, keep distinct art colors apart
  const palette = [];
  for (const cand of candidates) {
    let absorbed = false;
    for (const pal of palette) {
      const d = Math.abs(pal.r - cand.r) + Math.abs(pal.g - cand.g) + Math.abs(pal.b - cand.b);
      if (d < THRESH) { absorbed = true; break; }
    }
    if (!absorbed) palette.push(cand);
  }
  const map = new Map();
  for (const [r, g, b, a] of pixels) {
    if (a === 0) { map.set(r + ',' + g + ',' + b + ',' + a, [0, 0, 0, 0]); continue; }
    let best = palette[0], bestD = Infinity;
    for (const pal of palette) {
      const d = Math.abs(pal.r - r) + Math.abs(pal.g - g) + Math.abs(pal.b - b);
      if (d < bestD) { bestD = d; best = pal; }
    }
    map.set(r + ',' + g + ',' + b + ',' + a, [best.r, best.g, best.b, 255]);
  }
  return map;
}

function slice(charKey, outPath) {
  const { x0, x1, y0, y1 } = CHARS[charKey];
  // Work in block coordinates aligned to the art grid. Align grid so that
  // block boundaries fall on clean art-pixel edges: choose phase so the
  // character bbox edges land inside blocks (they were measured on opaque
  // pixels, so edges are at art-pixel boundaries up to +/-SCALE).
  const artW = Math.round((x1 - x0 + 1) / SCALE);
  const artH = Math.round((y1 - y0 + 1) / SCALE);
  const pixels = [];
  for (let by = 0; by < artH; by++) {
    for (let bx = 0; bx < artW; bx++) {
      pixels.push(voteBlock(x0 + bx * SCALE, y0 + by * SCALE));
    }
  }
  // (bx, by are art-grid coordinates; x0/y0 already anchor the grid)
  const lut = quantize(pixels);
  const out = new PNG({ width: artW, height: artH });
  for (let by = 0; by < artH; by++) {
    for (let bx = 0; bx < artW; bx++) {
      const px = pixels[by * artW + bx];
      const [r, g, b, a] = lut.get(px.join(','));
      const i = (by * artW + bx) * 4;
      out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = b; out.data[i + 3] = a;
    }
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, PNG.sync.write(out));
  console.log(charKey, '->', outPath, artW + 'x' + artH, 'palette', lut.size);
  return { artW, artH };
}

const male = slice('male', 'assets/avatar/base/base_male.png');
const female = slice('female', 'assets/avatar/base/base_female.png');

// Defaults: same art, written to defaults/ (rendered when no items equipped).
fs.copyFileSync('assets/avatar/base/base_male.png', 'assets/avatar/defaults/default_male.png');
fs.copyFileSync('assets/avatar/base/base_female.png', 'assets/avatar/defaults/default_female.png');
console.log('defaults copied');
console.log('male art size:', male, 'female art size:', female);
