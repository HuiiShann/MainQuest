/**
 * Composite-test item layering on the new base sprites. Renders base +
 * one item per row at the given anchors/scales for visual calibration.
 * Usage: node scripts/compositeTest.js
 */
const fs = require('fs');
const { PNG } = require('pngjs');

const ITEM_DIR = 'assets/avatar/items/';

const VARIANTS = {
  male: {
    base: 'assets/avatar/base/base_male.png',
    faceCx: 89,
    anchors: { head: 0, face: 98, top: 160, bottom: 205, shoes: 234 },
    scale: { head: 1.0, face: 0.8, top: 0.62, bottom: 0.5, shoes: 0.5 },
  },
  female: {
    base: 'assets/avatar/base/base_female.png',
    faceCx: 84,
    anchors: { head: 0, face: 100, top: 146, bottom: 182, shoes: 202 },
    scale: { head: 0.95, face: 0.75, top: 0.55, bottom: 0.55, shoes: 0.5 },
  },
};

// [category, itemId] pairs to test
const TEST_ITEMS = [
  ['head', 'cap'],
  ['head', 'witch_hat'],
  ['face', 'glasses_round'],
  ['top', 'hoodie_black'],
  ['bottom', 'pants_black'],
  ['shoes', 'shoes_black'],
];

function load(p) { return PNG.sync.read(fs.readFileSync(p)); }

/** Downscale a PNG by scale factor (nearest-neighbor). */
function scalePng(png, sx, sy) {
  const w = Math.max(1, Math.round(png.width * sx));
  const h = Math.max(1, Math.round(png.height * sy));
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (Math.min(png.height - 1, Math.round(y / sy)) * png.width + Math.min(png.width - 1, Math.round(x / sx))) * 4;
      const di = (y * w + x) * 4;
      out.data[di] = png.data[si]; out.data[di + 1] = png.data[si + 1];
      out.data[di + 2] = png.data[si + 2]; out.data[di + 3] = png.data[si + 3];
    }
  }
  return out;
}

function composite(base, item, left, top) {
  const out = new PNG({ width: base.width, height: base.height });
  out.data.set(base.data);
  for (let y = 0; y < item.height; y++) {
    for (let x = 0; x < item.width; x++) {
      const ty = top + y, tx = left + x;
      if (ty < 0 || ty >= base.height || tx < 0 || tx >= base.width) continue;
      const si = (y * item.width + x) * 4, di = (ty * base.width + tx) * 4;
      const a = item.data[si + 3];
      if (a > 160) {
        out.data[di] = item.data[si]; out.data[di + 1] = item.data[si + 1];
        out.data[di + 2] = item.data[si + 2]; out.data[di + 3] = 255;
      }
    }
  }
  return out;
}

function upscale(png, S) {
  const out = new PNG({ width: png.width * S, height: png.height * S });
  for (let i = 0; i < out.width * out.height; i++) { out.data[i * 4] = 255; out.data[i * 4 + 1] = 255; out.data[i * 4 + 2] = 255; out.data[i * 4 + 3] = 255; }
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      if (png.data[i + 3] < 10) continue;
      for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
        const oi = ((y * S + dy) * out.width + (x * S + dx)) * 4;
        out.data[oi] = png.data[i]; out.data[oi + 1] = png.data[i + 1]; out.data[oi + 2] = png.data[i + 2]; out.data[oi + 3] = 255;
      }
    }
  }
  return out;
}

for (const [variant, cfg] of Object.entries(VARIANTS)) {
  const base = load(cfg.base);
  const rows = TEST_ITEMS.map(([cat, id]) => {
    const raw = load(ITEM_DIR + id + '.png');
    const s = cfg.scale[cat];
    const item = scalePng(raw, s, s);
    const left = cfg.faceCx - Math.round(item.width / 2);
    const top = cfg.anchors[cat];
    const comp = composite(base, item, left, top);
    return upscale(comp, 3);
  });
  // tile horizontally
  const W = rows.reduce((a, r) => a + r.width + 20, 0);
  const H = Math.max(...rows.map((r) => r.height));
  const sheet = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) { sheet.data[i * 4] = 255; sheet.data[i * 4 + 1] = 255; sheet.data[i * 4 + 2] = 255; sheet.data[i * 4 + 3] = 255; }
  let ox = 0;
  for (const r of rows) {
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) {
      const si = (y * r.width + x) * 4, di = (y * W + ox + x) * 4;
      sheet.data[di] = r.data[si]; sheet.data[di + 1] = r.data[si + 1]; sheet.data[di + 2] = r.data[si + 2]; sheet.data[di + 3] = 255;
    }
    ox += r.width + 20;
  }
  fs.writeFileSync('scripts/_composite_' + variant + '.png', PNG.sync.write(sheet));
  console.log(variant, 'sheet written', W + 'x' + H, '(order: ' + TEST_ITEMS.map(([c, i]) => c + ':' + i).join(', ') + ')');
}
