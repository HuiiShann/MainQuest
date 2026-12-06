/**
 * Upgraded Modular Playwright Capture Pipeline for MainQuest 2:00 Keynote Video.
 *
 * Features:
 * - Serves static Expo Web build (.web-dist) WITH the /v1/* ILMU AI reverse proxy from metro.config.js
 * - Real filechooser uploads for promo-video/materials/snaplist.png.jpeg,
 *   maths_homework_proof.png.jpeg, and Science_textbook.pdf
 * - True synchronized Dual-Phone capture for Pairing (01b/01c) and Two-Way Rewards (09a/09b)
 * - Strict 430x932 100vw x 100vh full-bleed lock + glowing touch cursor & tap ripples
 * - Supports --only=<clip_id> (or comma-separated list) for single-clip re-recording
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROMO_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(PROMO_DIR, '..');
const CLIPS_DIR = path.join(PROMO_DIR, 'public', 'assets', 'clips');
const MATERIALS_DIR = path.join(PROMO_DIR, 'materials');
const TMP_VIDEO_DIR = path.join(PROMO_DIR, '.tmp-recordings');
const WEB_DIST_DIR = path.join(PROMO_DIR, '.web-dist');

const FFMPEG_PATH = path.join(
  PROMO_DIR,
  'node_modules',
  '@remotion',
  'compositor-win32-x64-msvc',
  'ffmpeg.exe',
);

const MAT_SNAPLIST = path.join(MATERIALS_DIR, 'snaplist.png.jpeg');
const MAT_MATH_PROOF = path.join(MATERIALS_DIR, 'maths_homework_proof.png.jpeg');
const MAT_SCIENCE_PDF = path.join(MATERIALS_DIR, 'Science_textbook.pdf');

const VIEWPORT = { width: 430, height: 932 };

const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith('--only='))?.slice('--only='.length);
const onlySet = onlyArg
  ? new Set(onlyArg.split(',').map((s) => s.trim()).filter(Boolean))
  : null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

function readDotEnv(name) {
  try {
    const raw = fs.readFileSync(path.join(REPO_ROOT, '.env'), 'utf8');
    const line = raw.split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line ? line.slice(name.length + 1).trim() : undefined;
  } catch {
    return undefined;
  }
}

const ILMU_ORIGIN = (readDotEnv('EXPO_PUBLIC_ILMU_API_BASE_URL') || 'https://api.ytlailabs.tech/v1')
  .replace(/\/v1\/?$/, '');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function startStaticWebServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      // Proxy /v1/* to ILMU AI API exactly like metro.config.js so real AI works on Web!
      if (req.url && req.url.startsWith('/v1/')) {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', async () => {
          try {
            const body = chunks.length ? Buffer.concat(chunks) : undefined;
            const proxyRes = await fetch(ILMU_ORIGIN + req.url, {
              method: req.method,
              headers: {
                'Content-Type': 'application/json',
                ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
              },
              body: body && body.length > 0 ? body : undefined,
            });
            const payload = Buffer.from(await proxyRes.arrayBuffer());
            res.writeHead(proxyRes.status, {
              'Content-Type': proxyRes.headers.get('content-type') || 'application/json',
            });
            res.end(payload);
          } catch (err) {
            res.writeHead(502, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'proxy failed', detail: String(err) }));
          }
        });
        return;
      }

      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const url = `http://127.0.0.1:${addr.port}`;
      console.log(`[server] Static Expo Web + ILMU /v1 proxy ready at ${url}`);
      resolve({ url, httpServer: server });
    });
  });
}

const FULL_BLEED_AND_CURSOR_SCRIPT = () => {
  const style = document.createElement('style');
  style.textContent = `
    html, body, #root {
      width: 100vw !important;
      height: 100vh !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
      -webkit-font-smoothing: antialiased;
    }
    *::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
    * { scrollbar-width: none !important; }
    @keyframes mqRipple {
      0% { transform: translate(-50%, -50%) scale(0.45); opacity: 0.94; }
      100% { transform: translate(-50%, -50%) scale(2.6); opacity: 0; }
    }
  `;
  const mount = () => {
    if (!document.head.contains(style)) document.head.appendChild(style);
    if (document.getElementById('mq-touch-cursor')) return;
    const cursor = document.createElement('div');
    cursor.id = 'mq-touch-cursor';
    Object.assign(cursor.style, {
      position: 'fixed',
      left: '-100px',
      top: '-100px',
      width: '28px',
      height: '28px',
      borderRadius: '999px',
      transform: 'translate(-50%, -50%)',
      pointerEvents: 'none',
      zIndex: '2147483647',
      background:
        'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(56,189,248,0.7) 48%, rgba(56,189,248,0) 76%)',
      border: '2px solid rgba(255,255,255,0.9)',
      boxShadow: '0 0 18px rgba(56,189,248,0.88), 0 0 32px rgba(244,114,182,0.38)',
      transition: 'width 100ms ease, height 100ms ease, opacity 160ms ease',
      opacity: '0',
    });
    document.body.appendChild(cursor);

    const spawnRipple = (x, y) => {
      const ring = document.createElement('div');
      Object.assign(ring.style, {
        position: 'fixed',
        left: `${x}px`,
        top: `${y}px`,
        width: '32px',
        height: '32px',
        borderRadius: '999px',
        border: '2.5px solid rgba(56, 189, 248, 0.96)',
        boxShadow: '0 0 16px rgba(56, 189, 248, 0.78)',
        pointerEvents: 'none',
        zIndex: '2147483646',
        animation: 'mqRipple 460ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
      });
      document.body.appendChild(ring);
      setTimeout(() => ring.remove(), 500);
    };

    window.addEventListener('mousemove', (e) => {
      cursor.style.opacity = '1';
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    }, true);
    window.addEventListener('mousedown', (e) => {
      cursor.style.opacity = '1';
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
      cursor.style.width = '22px';
      cursor.style.height = '22px';
      spawnRipple(e.clientX, e.clientY);
    }, true);
    window.addEventListener('mouseup', () => {
      cursor.style.width = '28px';
      cursor.style.height = '28px';
    }, true);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  new MutationObserver(() => {
    if (document.body && !document.getElementById('mq-touch-cursor')) mount();
  }).observe(document.documentElement, { childList: true, subtree: true });
};

const cursorMap = new WeakMap();
function getCursor(page) {
  if (!cursorMap.has(page)) cursorMap.set(page, { x: 215, y: 466 });
  return cursorMap.get(page);
}

async function glideTo(page, x, y, steps = 12) {
  const cur = getCursor(page);
  const sx = cur.x;
  const sy = cur.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(sx + (x - sx) * ease, sy + (y - sy) * ease);
    await sleep(14);
  }
  cur.x = x;
  cur.y = y;
}

async function tapLocator(page, locator, pauseAfter = 550) {
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await sleep(90);
  const box = await locator.boundingBox();
  if (!box) {
    await locator.click({ force: true });
    await sleep(pauseAfter);
    return;
  }
  const cx = Math.min(Math.max(box.x + box.width / 2, 16), VIEWPORT.width - 16);
  const cy = Math.min(Math.max(box.y + box.height / 2, 16), VIEWPORT.height - 16);
  await glideTo(page, cx, cy, 12);
  await sleep(55);
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await sleep(pauseAfter);
}

async function tapText(page, text, { exact = false, index = 0, pauseAfter = 550 } = {}) {
  const loc = page.getByText(text, { exact }).nth(index);
  await tapLocator(page, loc, pauseAfter);
}

async function tapTextIfVisible(page, text, { exact = false, index = 0, pauseAfter = 550 } = {}) {
  const loc = page.getByText(text, { exact }).nth(index);
  if (await loc.isVisible().catch(() => false)) {
    await tapLocator(page, loc, pauseAfter);
    return true;
  }
  return false;
}

async function smoothScroll(page, deltaY, steps = 16, stepDelay = 24) {
  await glideTo(page, 215, deltaY > 0 ? 640 : 300, 7);
  const perStep = deltaY / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, perStep);
    await sleep(stepDelay);
  }
  await sleep(220);
}

async function dragJoystick(page, dxNorm, dyNorm, durationMs) {
  // Dynamically locate the 112x112 circular PixelJoystick at bottom-right so pointer down hits PanResponder 100% accurately!
  const joyBox = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('div'));
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width >= 100 && r.width <= 125 && Math.abs(r.width - r.height) < 4 && r.left > 240 && r.top > 600) {
        return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, radius: r.width * 0.42 };
      }
    }
    return { cx: 358, cy: 790, radius: 46 };
  });
  const { cx, cy, radius } = joyBox;
  await glideTo(page, cx, cy, 6);
  await page.mouse.down();
  await sleep(45);
  const tx = cx + dxNorm * radius;
  const ty = cy + dyNorm * radius;
  await page.mouse.move(tx, ty, { steps: 8 });
  const chunk = 110;
  let elapsed = 0;
  while (elapsed < durationMs) {
    const step = Math.min(chunk, durationMs - elapsed);
    await sleep(step);
    elapsed += step;
    await page.mouse.move(tx + (elapsed % 220 === 0 ? 1 : -1), ty);
  }
  await page.mouse.up();
  const cur = getCursor(page);
  cur.x = tx;
  cur.y = ty;
  await sleep(80);
}

async function waitForRoleScreen(page, timeoutMs = 45000) {
  await page.getByText('CHOOSE YOUR ROLE', { exact: false }).waitFor({ state: 'visible', timeout: timeoutMs });
  await sleep(450);
}

async function enterDemoRole(page, role) {
  await waitForRoleScreen(page);
  const label = role === 'parent' ? 'Demo Guardian' : 'Demo Hero';
  const btn = page.getByText(label, { exact: true }).first();
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  await btn.click({ force: true });
  if (role === 'parent') {
    await page.getByText('GUARDIAN COMMAND CENTER', { exact: false }).waitFor({ state: 'visible', timeout: 20000 });
  } else {
    await page.getByText('DASH', { exact: true }).waitFor({ state: 'visible', timeout: 20000 });
  }
  await sleep(700);
}

async function switchThemeInSettings(page, targetTheme) {
  await page.getByText('SETTING', { exact: true }).last().click({ force: true });
  await sleep(400);
  const radio = page.getByText(targetTheme === 'pink' ? 'PINK' : 'DEEP BLUE', { exact: true }).first();
  await radio.scrollIntoViewIfNeeded().catch(() => {});
  await radio.click({ force: true });
  await sleep(350);
  await page.getByText('DASH', { exact: true }).last().click({ force: true });
  await sleep(450);
}

async function uploadViaChooser(page, triggerLocator, filePath, pauseAfter = 900) {
  await triggerLocator.waitFor({ state: 'visible', timeout: 12000 });
  await triggerLocator.scrollIntoViewIfNeeded().catch(() => {});
  await sleep(100);
  const box = await triggerLocator.boundingBox();
  if (box) {
    await glideTo(page, box.x + box.width / 2, box.y + box.height / 2, 12);
    await sleep(50);
  }
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 12000 }),
    triggerLocator.click({ force: true }),
  ]);
  await chooser.setFiles(filePath);
  await sleep(pauseAfter);
}

function transcodeClip(webmPath, outMp4Path, startSec, durationSec) {
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  execFileSync(
    FFMPEG_PATH,
    [
      '-y',
      '-ss',
      Math.max(0, startSec).toFixed(2),
      '-i',
      webmPath,
      '-t',
      durationSec.toFixed(2),
      '-vf',
      `scale=${VIEWPORT.width}:${VIEWPORT.height}:flags=lanczos`,
      '-r',
      '30',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      outMp4Path,
    ],
    { stdio: 'pipe' },
  );
}

function freezeFrameMp4(srcMp4Path, outMp4Path, durationSec, which = 'end') {
  const pngPath = outMp4Path + '.frame.png';
  try {
    const ssArgs = which === 'start' ? ['-ss', '0.05'] : ['-sseof', '-0.12'];
    execFileSync(
      FFMPEG_PATH,
      ['-y', ...ssArgs, '-i', srcMp4Path, '-frames:v', '1', pngPath],
      { stdio: 'pipe' },
    );
    execFileSync(
      FFMPEG_PATH,
      [
        '-y',
        '-loop',
        '1',
        '-i',
        pngPath,
        '-t',
        durationSec.toFixed(2),
        '-vf',
        `scale=${VIEWPORT.width}:${VIEWPORT.height}:flags=lanczos`,
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-an',
        outMp4Path,
      ],
      { stdio: 'pipe' },
    );
  } finally {
    fs.rmSync(pngPath, { force: true });
  }
}

function concatMp4s(parts, outMp4Path) {
  const listFile = outMp4Path + '.concat.txt';
  fs.writeFileSync(
    listFile,
    parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'),
  );
  try {
    execFileSync(
      FFMPEG_PATH,
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        listFile,
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-r',
        '30',
        '-movflags',
        '+faststart',
        '-an',
        outMp4Path,
      ],
      { stdio: 'pipe' },
    );
  } finally {
    fs.rmSync(listFile, { force: true });
  }
}

async function createRecContext(browser, clipTmpDir) {
  fs.rmSync(clipTmpDir, { recursive: true, force: true });
  fs.mkdirSync(clipTmpDir, { recursive: true });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    recordVideo: { dir: clipTmpDir, size: VIEWPORT },
  });
  await context.addInitScript(FULL_BLEED_AND_CURSOR_SCRIPT);
  return context;
}

/**
 * Modular Clip Registry — each job produces one or two standalone full-screen 430x932 MP4s.
 */
const JOBS = [
  // === 01a: App Launch Splash -> Role/Login Screen ===
  {
    id: '01a-app-launch-login',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '01a');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        // Start recording right as splash screen appears!
        startSec = Math.max(0, (Date.now() - t0) / 1000);
        await waitForRoleScreen(page, 25000);
        await glideTo(page, 215, 420, 12);
        await sleep(1400);
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(
            await video.path(),
            path.join(CLIPS_DIR, '01a-app-launch-login.mp4'),
            startSec,
            3.8,
          );
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 01b + 01c: Dual-Phone Parent & Child QR Pairing ===
  {
    id: '01b-pair-parent',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '01b');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'parent');
        startSec = (Date.now() - t0) / 1000;
        await tapText(page, 'SETTING', { exact: true, pauseAfter: 650 });
        await smoothScroll(page, 280, 12);
        const qrBtn = page.getByLabel('Show or scan pairing QR code').first();
        if (await qrBtn.isVisible().catch(() => false)) {
          await tapLocator(page, qrBtn, 800);
          await tapTextIfVisible(page, 'SCAN', { exact: false, pauseAfter: 2400 });
        } else {
          await sleep(2500);
        }
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '01b-pair-parent.mp4'), startSec, 6.2);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
  {
    id: '01c-pair-child',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '01c');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'child');
        startSec = (Date.now() - t0) / 1000;
        await tapText(page, 'SETTING', { exact: true, pauseAfter: 650 });
        const qrBtn = page.getByLabel('Show or scan pairing QR code').first();
        if (await qrBtn.isVisible().catch(() => false)) {
          await tapLocator(page, qrBtn, 3600);
        } else {
          await sleep(3600);
        }
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '01c-pair-child.mp4'), startSec, 6.2);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 01d: Parent Settings -> Paired Children (3) Showcase ===
  {
    id: '01d-parent-paired-children',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '01d');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'parent');
        await page.getByText('SETTING', { exact: true }).last().click({ force: true });
        await sleep(550);
        const pairedHeader = page.getByText(/PAIRED CHILDREN/i).first();
        await pairedHeader.scrollIntoViewIfNeeded().catch(() => {});
        await sleep(200);
        await smoothScroll(page, 180, 8, 16);
        startSec = (Date.now() - t0) / 1000;
        await glideTo(page, 215, 360, 10);
        await sleep(800);
        await smoothScroll(page, 140, 12, 22);
        await sleep(1600);
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(
            await video.path(),
            path.join(CLIPS_DIR, '01d-parent-paired-children.mp4'),
            startSec,
            3.4,
          );
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 02a + 02b: Clean 2-Part Theme Sweep (Child ALL tabs + Parent ALL tabs, ZERO logout/login!) ===
  ...(['blue', 'pink'].map((variant) => ({
    id: variant === 'blue' ? '02a-theme-blue' : '02b-theme-pink',
    async run(browser, baseUrl) {
      const clipId = variant === 'blue' ? '02a-theme-blue' : '02b-theme-pink';
      const partFiles = [];

      // Part 1: Child (DASH -> TIMER -> STORY -> REWARD -> LOGS -> SETTING)
      {
        const tmp = path.join(TMP_VIDEO_DIR, `${clipId}-child`);
        const ctx = await createRecContext(browser, tmp);
        const page = await ctx.newPage();
        const t0 = Date.now();
        let startSec = 0;
        try {
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await enterDemoRole(page, 'child');
          await switchThemeInSettings(page, variant);
          startSec = (Date.now() - t0) / 1000;
          await sleep(850);
          await tapText(page, 'TIMER', { exact: true, pauseAfter: 900 });
          await tapText(page, 'STORY', { exact: true, pauseAfter: 900 });
          await tapText(page, 'REWARD', { exact: true, pauseAfter: 900 });
          await tapText(page, 'LOGS', { exact: true, pauseAfter: 900 });
          await tapText(page, 'SETTING', { exact: true, pauseAfter: 900 });
        } finally {
          const video = page.video();
          await ctx.close();
          if (video) {
            const p = path.join(TMP_VIDEO_DIR, `${clipId}-child.mp4`);
            transcodeClip(await video.path(), p, startSec, 7.6);
            partFiles.push(p);
          }
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      }

      // Part 2: Parent (DASH -> SUM -> REWARD -> GUIDES -> SETTING) — zero logout/login screen!
      {
        const tmp = path.join(TMP_VIDEO_DIR, `${clipId}-parent`);
        const ctx = await createRecContext(browser, tmp);
        const page = await ctx.newPage();
        const t0 = Date.now();
        let startSec = 0;
        try {
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await enterDemoRole(page, 'parent');
          await switchThemeInSettings(page, variant);
          startSec = (Date.now() - t0) / 1000;
          await sleep(850);
          await tapText(page, 'SUM', { exact: true, pauseAfter: 950 });
          await tapText(page, 'REWARD', { exact: true, pauseAfter: 950 });
          await tapText(page, 'GUIDES', { exact: true, pauseAfter: 950 });
          await tapText(page, 'SETTING', { exact: true, pauseAfter: 950 });
        } finally {
          const video = page.video();
          await ctx.close();
          if (video) {
            const p = path.join(TMP_VIDEO_DIR, `${clipId}-parent.mp4`);
            transcodeClip(await video.path(), p, startSec, 6.8);
            partFiles.push(p);
          }
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      }

      concatMp4s(partFiles, path.join(CLIPS_DIR, `${clipId}.mp4`));
      for (const f of partFiles) fs.rmSync(f, { force: true });
    },
  }))),

  // === 02c + 02d: NEW Dual-Phone Sign-In (Child Sign-In + Parent 4-Digit PIN) ===
  {
    id: '02c-signin-child',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '02c');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await waitForRoleScreen(page);
        startSec = (Date.now() - t0) / 1000;
        await tapText(page, 'Child', { exact: true, pauseAfter: 650 });
        await tapTextIfVisible(page, 'NEW HERO', { exact: true, pauseAfter: 550 });
        const nameInput = page.getByPlaceholder('Your name (e.g. Kai)').first();
        if (await nameInput.isVisible().catch(() => false)) {
          await tapLocator(page, nameInput, 200);
          await nameInput.fill('Kai');
          const ageInput = page.getByPlaceholder('e.g. 12').first();
          await tapLocator(page, ageInput, 180);
          await ageInput.fill('11');
          const nickInput = page.getByPlaceholder('e.g. pixel_kai99').first();
          await tapLocator(page, nickInput, 180);
          await nickInput.fill('pixel_kai99');
          const emailInput = page.getByPlaceholder('e.g. hero@gmail.com').first();
          if (await emailInput.isVisible().catch(() => false)) {
            await tapLocator(page, emailInput, 180);
            await emailInput.fill('kai.hero@gmail.com');
          }
          await sleep(450);
          await tapTextIfVisible(page, 'START QUEST', { exact: true, pauseAfter: 1800 });
        }
        await sleep(1200);
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '02c-signin-child.mp4'), startSec, 8.6);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
  {
    id: '02d-signin-parent',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '02d');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await waitForRoleScreen(page);
        // Seed a remembered Guardian account with PIN 1234 so Guardian -> Quick Reauth -> 4-digit PIN Modal opens cleanly!
        await page.evaluate(() => {
          const remembered = {
            role: 'parent',
            name: 'Guardian Mom',
            email: 'guardian.mom@gmail.com',
            parentPin: '1234',
            updatedAt: new Date().toISOString(),
          };
          localStorage.setItem('clean_mainquest_last_remembered_user_v1', JSON.stringify(remembered));
          localStorage.setItem('demo_mainquest_last_remembered_user_v1', JSON.stringify(remembered));
        });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitForRoleScreen(page);
        startSec = (Date.now() - t0) / 1000;
        await tapText(page, 'Guardian', { exact: true, pauseAfter: 750 });
        await tapTextIfVisible(page, "YES, IT'S ME", { exact: false, pauseAfter: 700 }) ||
          await tapTextIfVisible(page, 'CONTINUE', { exact: false, pauseAfter: 700 });
        // Enter 4-digit PIN (1 - 2 - 3 - 4) on RolePinModal keypad!
        for (const digit of ['1', '2', '3', '4']) {
          const key = page.getByLabel(`Digit ${digit}`).first();
          if (await key.isVisible().catch(() => false)) {
            await tapLocator(page, key, 360);
          } else {
            await tapTextIfVisible(page, digit, { exact: true, pauseAfter: 360 });
          }
        }
        await sleep(2200);
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '02d-signin-parent.mp4'), startSec, 8.6);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 03: Avatar Outfit Shop (Boy all 9 -> jump-cut -> Girl top 4: Sky Pirate -> Space Explorer -> Cyber Mecha -> Celestial Champion) ===
  {
    id: '03-avatar-rapid-dressup',
    async run(browser, baseUrl) {
      const BOY_SKINS = [
        'School Uniform',
        'Novice Hero',
        'Shadow Ninja',
        'Pixel Knight',
        'Arcane Wizard',
        'Sky Pirate Captain',
        'Space Explorer',
        'Cyber Mecha Pilot',
        'Celestial Champion',
      ];
      const GIRL_SKINS = [
        'Sky Pirate Captain',
        'Space Explorer',
        'Cyber Mecha Pilot',
        'Celestial Champion',
      ];
      const ALL_SKIN_IDS = ['default', 'hero', 'ninja', 'knight', 'wizard', 'pirate', 'astronaut', 'cyber', 'legend'];
      const partFiles = [];

      for (const cfg of [
        { gender: 'boy', initialOutfit: 'default', skins: BOY_SKINS, pauseEach: 380, dur: 5.4 },
        { gender: 'girl', initialOutfit: 'pirate', skins: GIRL_SKINS, pauseEach: 520, dur: 3.4 },
      ]) {
        const tmp = path.join(TMP_VIDEO_DIR, `03-${cfg.gender}`);
        const ctx = await createRecContext(browser, tmp);
        const page = await ctx.newPage();
        const t0 = Date.now();
        let startSec = 0;
        try {
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await enterDemoRole(page, 'child');
          // Pre-unlock all 9 skins and pre-equip starting outfit cleanly!
          await page.evaluate(({ ids, initialOutfit }) => {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.includes('mainquest_app_data_v1')) {
                try {
                  const data = JSON.parse(localStorage.getItem(k));
                  if (data?.profile) {
                    data.profile.coins = 950;
                    data.profile.unlocked_outfits = ids;
                    data.profile.equipped_outfit = initialOutfit;
                    localStorage.setItem(k, JSON.stringify(data));
                  }
                } catch {}
              }
            }
          }, { ids: ALL_SKIN_IDS, initialOutfit: cfg.initialOutfit });
          await page.getByText('SETTING', { exact: true }).last().click({ force: true });
          await sleep(450);
          await page.getByText(cfg.gender === 'boy' ? 'BOY' : 'GIRL', { exact: true }).first().click({ force: true });
          await sleep(300);
          await page.getByText('+ Outfit Shop', { exact: true }).first().click({ force: true });
          await page.getByText('AVATAR OUTFITS', { exact: false }).waitFor({ state: 'visible', timeout: 10000 });
          if (cfg.gender === 'girl') {
            // Scroll the grid slightly so Sky Pirate Captain..Celestial Champion are right in frame!
            const pirateCard = page.getByText('Sky Pirate Captain', { exact: false }).first();
            await pirateCard.scrollIntoViewIfNeeded().catch(() => {});
            await sleep(300);
          } else {
            await sleep(400);
          }
          // Start recording DIRECTLY inside Outfit Shop!
          startSec = (Date.now() - t0) / 1000;
          await sleep(420); // Hold briefly on initial outfit
          for (const skinName of cfg.skins.slice(1)) {
            await tapTextIfVisible(page, skinName, { exact: false, pauseAfter: cfg.pauseEach });
          }
          await sleep(600);
        } finally {
          const video = page.video();
          await ctx.close();
          if (video) {
            const partPath = path.join(TMP_VIDEO_DIR, `03-${cfg.gender}.mp4`);
            transcodeClip(await video.path(), partPath, startSec, cfg.dur);
            partFiles.push(partPath);
          }
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      }

      concatMp4s(partFiles, path.join(CLIPS_DIR, '03-avatar-rapid-dressup.mp4'));
      for (const f of partFiles) fs.rmSync(f, { force: true });
    },
  },

  // === 04: Snap List -> Forge -> Scroll Down (New Quests) -> Back Up -> Next Step -> Proof Upload -> AI Verify (+Coins & +Time) ===
  {
    id: '04-ai-homework-nextstep',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '04');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      const segs = [];
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        // Seed persisted clean Child session ("Kai") so app boots straight into a fresh empty Quest Log!
        await page.evaluate(() => {
          const sess = JSON.stringify({ role: 'child', childName: 'Kai' });
          localStorage.setItem('clean_mainquest_session_v1', sess);
          localStorage.setItem('demo_mainquest_session_v1', sess);
          localStorage.setItem('mainquest_session_v1', sess);
        });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByText('Quest Forge', { exact: true }).first().waitFor({ state: 'visible', timeout: 25000 });
        await sleep(500);
        await smoothScroll(page, 240, 10, 14);
        await sleep(300);

        // Segment A: Tap Snap list -> upload snaplist.png.jpeg -> tap Forge Quests!
        const sA = (Date.now() - t0) / 1000;
        const snapBtn = page.getByText('Snap list', { exact: true }).first();
        await uploadViaChooser(page, snapBtn, MAT_SNAPLIST, 900);
        const forgeBtn = page.getByText('Forge Quests', { exact: true }).first();
        await tapLocator(page, forgeBtn, 750);
        const eA = (Date.now() - t0) / 1000;
        segs.push({ start: sA, dur: Math.min(3.8, Math.max(2.6, eA - sA)) });

        // Wait for real AI Forge completion (skip waiting spinner dead air)
        const deadline = Date.now() + 30000;
        while (Date.now() < deadline) {
          const okBtn = page.getByText('OK', { exact: true }).first();
          if (await okBtn.isVisible().catch(() => false)) {
            await okBtn.click({ force: true });
            await sleep(450);
            break;
          }
          const forging = await page.getByText(/Forging/i).first().isVisible().catch(() => false);
          if (!forging && Date.now() > deadline - 25000) break;
          await sleep(500);
        }

        // Segment B: Scroll DOWN to clearly show the newly forged quests -> scroll back UP -> tap Next Step ("Add proof")!
        const sB = (Date.now() - t0) / 1000;
        await smoothScroll(page, 460, 14, 18);
        await sleep(1100);
        await smoothScroll(page, -620, 14, 18);
        await sleep(400);
        // Tap "Add proof" inside Next step card at top -> jumps straight into the new Math quest detail ProofSheet!
        const nextActionBtn = page.getByText(/Add proof|Open quest/i).first();
        await tapLocator(page, nextActionBtn, 850);
        const eB = (Date.now() - t0) / 1000;
        segs.push({ start: sB, dur: Math.min(4.8, Math.max(3.2, eB - sB)) });

        // Segment C: Inside quest ProofSheet -> tap Gallery -> upload maths_homework_proof.png.jpeg -> tap Verify!
        const sC = (Date.now() - t0) / 1000;
        const galleryBtn = page.getByText(/Gallery|Pick photo|Choose photo|Library|Upload/i).first();
        if (await galleryBtn.isVisible().catch(() => false)) {
          await uploadViaChooser(page, galleryBtn, MAT_MATH_PROOF, 1000);
        } else {
          const snapProofBtn = page.getByText(/Camera|Snap proof|Add photo/i).first();
          await uploadViaChooser(page, snapProofBtn, MAT_MATH_PROOF, 1000);
        }
        const verifyBtn = page.getByText('Verify', { exact: true }).first();
        if (await verifyBtn.isVisible().catch(() => false)) {
          await tapLocator(page, verifyBtn, 950);
        }
        const eC = (Date.now() - t0) / 1000;
        segs.push({ start: sC, dur: Math.min(4.2, Math.max(2.8, eC - sC)) });

        // Wait for real AI verification result ("QUEST VERIFIED! +coins, +game minutes unlocked!")
        const vDeadline = Date.now() + 30000;
        while (Date.now() < vDeadline) {
          const verified = await page.getByText(/QUEST VERIFIED|OVERDUE QUEST CLEARED|unlocked!/i).first().isVisible().catch(() => false);
          const okVis = await page.getByText('OK', { exact: true }).first().isVisible().catch(() => false);
          if (verified && okVis) break;
          await sleep(450);
        }
        await sleep(300);
        const sD = Math.max(0, (Date.now() - t0) / 1000 - 0.25);
        await sleep(3400);
        segs.push({ start: sD, dur: 3.5 });
      } finally {
        const video = page.video();
        await ctx.close();
        if (video && segs.length > 0) {
          const webm = await video.path();
          const parts = segs.map((s, idx) => {
            const p = path.join(TMP_VIDEO_DIR, `04-part-${idx}.mp4`);
            transcodeClip(webm, p, s.start, s.dur);
            return p;
          });
          concatMp4s(parts, path.join(CLIPS_DIR, '04-ai-homework-nextstep.mp4'));
          for (const p of parts) fs.rmSync(p, { force: true });
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 05: Focus Shield Configure (Custom 1 min) -> Bind Quest -> Rain -> Start -> Real 1m Completion Victory! (NO Game Time) ===
  {
    id: '05-focus-shield-gametime',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '05');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      const segs = [];
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'child');
        // Pre-seed Custom 1 min focus / 0 min break / 1 round so the real app counts down 1 min cleanly to SHIELD COMPLETE!
        await page.evaluate(() => {
          const val = JSON.stringify({ preset: 'custom', focus: 1, brk: 0, rounds: 1 });
          localStorage.setItem('mainquest_timer_setup_v1:demo', val);
          localStorage.setItem('mainquest_timer_setup_v1', val);
        });
        await page.getByText('TIMER', { exact: true }).last().click({ force: true });
        await sleep(600);

        // Part 1: Configure -> Custom (1 min) -> Bind Quest -> Rain -> Start focus shield!
        const s1 = (Date.now() - t0) / 1000;
        await tapText(page, 'Configure', { exact: true, pauseAfter: 600 });
        await tapTextIfVisible(page, 'CUSTOM', { exact: false, pauseAfter: 500 });
        await smoothScroll(page, 260, 10, 16);
        const bindBtn = page.getByLabel('Bind homework quest').first();
        if (await bindBtn.isVisible().catch(() => false)) {
          await tapLocator(page, bindBtn, 450);
          await tapTextIfVisible(page, 'Math', { exact: false, pauseAfter: 450 });
        }
        await tapTextIfVisible(page, 'Rain', { exact: false, pauseAfter: 450 });
        await smoothScroll(page, 300, 10, 16);
        await tapTextIfVisible(page, 'Start focus shield', { exact: true, pauseAfter: 1700 });
        const e1 = (Date.now() - t0) / 1000;
        segs.push({ start: s1, dur: Math.min(6.4, Math.max(4.8, e1 - s1)) });

        // Wait the real ~60 seconds for the genuine SHIELD COMPLETE! victory screen!
        console.log('[05] Waiting ~60s for real 1-min Focus Shield completion...');
        await page.getByText('SHIELD COMPLETE!', { exact: false }).waitFor({ state: 'visible', timeout: 78000 });
        await sleep(300);

        // Part 2: Record genuine SHIELD COMPLETE! Victory screen cleanly (NO Game Time — Remotion overlays notification.jpeg!)
        const s2 = Math.max(0, (Date.now() - t0) / 1000 - 0.25);
        await glideTo(page, 215, 420, 12);
        await sleep(4800);
        segs.push({ start: s2, dur: 5.0 });
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          const webm = await video.path();
          const parts = segs.map((s, idx) => {
            const p = path.join(TMP_VIDEO_DIR, `05-part-${idx}.mp4`);
            transcodeClip(webm, p, s.start, s.dur);
            return p;
          });
          concatMp4s(parts, path.join(CLIPS_DIR, '05-focus-shield-gametime.mp4'));
          for (const p of parts) fs.rmSync(p, { force: true });
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 06: Story -> Upload Science_textbook.pdf -> Cut to Ready Map -> Walk Avatar Ch 1 -> Boss Quiz -> Victory Earned! ===
  {
    id: '06-story-game-boss',
    async run(browser, baseUrl) {
      const partFiles = [];

      // Context 1: Upload Science_textbook.pdf -> FORGE IN BACKGROUND (closed immediately so 99MB background upload never stalls gameplay!)
      {
        const tmp1 = path.join(TMP_VIDEO_DIR, '06-upload');
        const ctx1 = await createRecContext(browser, tmp1);
        const page = await ctx1.newPage();
        const t0 = Date.now();
        let s1 = 0;
        let dur1 = 3.5;
        try {
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await enterDemoRole(page, 'child');
          await page.getByText('STORY', { exact: true }).last().click({ force: true });
          await sleep(650);
          s1 = (Date.now() - t0) / 1000;
          const addMapBtn = page.getByLabel('Add new subject map').first();
          if (await addMapBtn.isVisible().catch(() => false)) {
            await tapLocator(page, addMapBtn, 420);
            const subjInput = page.getByPlaceholder('Subject name (e.g. Chinese)').first();
            if (await subjInput.isVisible().catch(() => false)) {
              await tapLocator(page, subjInput, 150);
              await subjInput.fill('Science Notes');
            }
            const pdfBtn = page.getByLabel('Pick PDF').first();
            if (await pdfBtn.isVisible().catch(() => false)) {
              await uploadViaChooser(page, pdfBtn, MAT_SCIENCE_PDF, 850);
            }
            await tapTextIfVisible(page, 'FORGE IN BACKGROUND', { exact: true, pauseAfter: 850 }) ||
              await tapLocator(page, page.getByLabel('Cancel upload').first(), 350).catch(() => {});
          }
          dur1 = Math.min(3.8, Math.max(2.6, (Date.now() - t0) / 1000 - s1));
        } finally {
          const v = page.video();
          await ctx1.close();
          if (v) {
            const p = path.join(TMP_VIDEO_DIR, '06-part-0.mp4');
            transcodeClip(await v.path(), p, s1, dur1);
            partFiles.push(p);
          }
          fs.rmSync(tmp1, { recursive: true, force: true });
        }
      }

      // Context 2: Clean already-forged Science Map -> Walk Avatar to Ch 1 -> Walk to Scroll 1.1 -> Walk to Boss Quiz -> Victory Earned!
      {
        const tmp2 = path.join(TMP_VIDEO_DIR, '06-play');
        const ctx2 = await createRecContext(browser, tmp2);
        const page = await ctx2.newPage();
        const t0 = Date.now();
        const segs = [];
        try {
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await enterDemoRole(page, 'child');
          // Pre-mark subChapters 2..N of Science (or Math) Ch 1 as studied so reading Scroll 1.1 unlocks Boss immediately!
          const readySubject = await page.evaluate(() => {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.includes('mainquest_story_data_v1')) {
                try {
                  const data = JSON.parse(localStorage.getItem(k));
                  const maps = data?.maps || [];
                  const target =
                    maps.find((m) => m.subject.toLowerCase() === 'science' && m.chapters?.[0]?.subChapters?.length > 0) ||
                    maps.find((m) => m.chapters?.[0]?.subChapters?.length > 0);
                  if (target) {
                    const ch0 = target.chapters[0];
                    ch0.bossDefeated = false;
                    ch0.subChapters = ch0.subChapters.map((s, idx) => ({ ...s, studied: idx > 0 }));
                    localStorage.setItem(k, JSON.stringify(data));
                    return target.subject;
                  }
                } catch {}
              }
            }
            return 'Science';
          });
          await page.getByText('STORY', { exact: true }).last().click({ force: true });
          await sleep(650);

          // Part 2: Tap center of the ready Science artwork ABOVE the "Science" label (the Pressable wraps the image, not the bottom label!)
          const s2 = (Date.now() - t0) / 1000;
          const mapLabel = page.getByText(readySubject, { exact: true }).first();
          const labelBox = await mapLabel.boundingBox();
          if (labelBox) {
            const tx = labelBox.x + labelBox.width / 2;
            const ty = Math.max(120, labelBox.y - 82);
            await glideTo(page, tx, ty, 12);
            await sleep(60);
            await page.mouse.down();
            await sleep(70);
            await page.mouse.up();
            await sleep(800);
          }

          // Walk avatar from spawn (224, 166) down-left to Chapter 1 (103, 261) -> 2s dwell enters Chapter 1!
          await dragJoystick(page, -0.78, 0.62, 720);
          const inCh1 = await page
            .getByText(/scrolls studied/i)
            .waitFor({ state: 'visible', timeout: 5500 })
            .then(() => true)
            .catch(() => false);
          console.log(`[06] Entered Chapter 1: ${inCh1}`);
          await sleep(250);

          if (inCh1) {
            // Walk avatar from spawn (267, 157) left to Table 1 (146, 176) -> 2s dwell opens Scroll 1.1!
            await dragJoystick(page, -0.98, 0.16, 560);
            const closeScroll = page.getByLabel('Close scroll').first();
            const openedScroll = await closeScroll
              .waitFor({ state: 'visible', timeout: 5500 })
              .then(() => true)
              .catch(() => false);
            console.log(`[06] Opened Scroll 1.1: ${openedScroll}`);
            await sleep(900);
            if (openedScroll) {
              await tapLocator(page, closeScroll, 400);
            }
          }
          const e2 = (Date.now() - t0) / 1000;
          segs.push({ start: s2, dur: Math.min(7.8, Math.max(4.6, e2 - s2)) });

          if (inCh1) {
            // Walk avatar down the library aisle off-camera toward the Boss Gate (215, 882)
            await dragJoystick(page, 0.12, 0.99, 2550);

            // Part 3: Final 1.6s of standing on BOSS (Quiz) -> BossBattleScreen -> answer all questions -> Victory Earned!
            await dragJoystick(page, 0.05, 0.99, 550);
            let inBoss = await page
              .getByText(/Quiz \d+\/\d+ answered/i)
              .waitFor({ state: 'visible', timeout: 6000 })
              .then(() => true)
              .catch(() => false);
            if (!inBoss) {
              // Nudge slightly down-center in case avatar stopped slightly above the carpet
              await dragJoystick(page, 0.0, 1.0, 480);
              inBoss = await page
                .getByText(/Quiz \d+\/\d+ answered/i)
                .waitFor({ state: 'visible', timeout: 5500 })
                .then(() => true)
                .catch(() => false);
            }
            const bossEnteredAt = (Date.now() - t0) / 1000;
            const s3 = Math.max(0, bossEnteredAt - 1.6);
            console.log(`[06] Entered Boss Battle: ${inBoss} (s3=${s3.toFixed(2)}s)`);
            await sleep(400);

            if (inBoss) {
              const answerLookup = await page.evaluate(() => {
                const map = {};
                for (let i = 0; i < localStorage.length; i++) {
                  const k = localStorage.key(i);
                  if (k && k.includes('mainquest_story_data_v1')) {
                    try {
                      const data = JSON.parse(localStorage.getItem(k));
                      for (const m of data?.maps || []) {
                        for (const ch of m.chapters || []) {
                          for (const q of ch.quiz || []) {
                            if (q?.prompt && Array.isArray(q.options)) {
                              map[q.prompt.trim()] = q.options[q.correctIndex];
                            }
                          }
                        }
                      }
                    } catch {}
                  }
                }
                return map;
              });

              for (let step = 0; step < 8; step++) {
                const won = await page.getByText(/Earned/i).first().isVisible().catch(() => false);
                if (won) break;
                const qText = await page
                  .locator('text=/^Q\\d+\\./')
                  .first()
                  .textContent({ timeout: 2000 })
                  .catch(() => '');
                if (!qText) break;
                const cleanPrompt = qText.replace(/^Q\d+\.\s*/, '').trim();
                const correctOpt = answerLookup[cleanPrompt];
                if (correctOpt) {
                  const optLoc = page.getByText(correctOpt, { exact: false }).first();
                  if (await optLoc.isVisible().catch(() => false)) {
                    await tapLocator(page, optLoc, 1020);
                    continue;
                  }
                }
                await tapTextIfVisible(page, /^A\./, { pauseAfter: 1020 });
              }
              await page.getByText(/Earned/i).first().waitFor({ state: 'visible', timeout: 4500 }).catch(() => {});
              await sleep(1700);
            }
            const e3 = (Date.now() - t0) / 1000;
            segs.push({ start: s3, dur: Math.min(11.5, Math.max(5.0, e3 - s3)) });
          }
        } finally {
          const v = page.video();
          await ctx2.close();
          if (v && segs.length > 0) {
            const webm = await v.path();
            segs.forEach((s, idx) => {
              const p = path.join(TMP_VIDEO_DIR, `06-part-${idx + 1}.mp4`);
              transcodeClip(webm, p, s.start, s.dur);
              partFiles.push(p);
            });
          }
          fs.rmSync(tmp2, { recursive: true, force: true });
        }
      }

      if (partFiles.length > 0) {
        concatMp4s(partFiles, path.join(CLIPS_DIR, '06-story-game-boss.mp4'));
        for (const p of partFiles) fs.rmSync(p, { force: true });
      }
    },
  },

  // === 07: Child Quest Log — Continuous Unbroken Scroll Top to Bottom ===
  {
    id: '07-child-quest-log',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '07');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'child');
        await page.getByText('LOGS', { exact: true }).last().click({ force: true });
        await sleep(750);
        startSec = (Date.now() - t0) / 1000;
        // One continuous smooth non-stop scroll from very top to very bottom (~6.2s)
        await glideTo(page, 215, 520, 6);
        for (let i = 0; i < 150; i++) {
          await page.mouse.wheel(0, 18);
          await sleep(38);
        }
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '07-child-quest-log.mp4'), startSec, 6.6);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 08a: Parent Game Lock Save OK -> Live Synced Dashboard -> 7d/30d Summary + Daily Log ===
  {
    id: '08a-parent-lock-sync-summary',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '08a');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'parent');
        await page.getByText('SETTING', { exact: true }).last().click({ force: true });
        await sleep(600);

        startSec = (Date.now() - t0) / 1000;
        // 0.0s - 3.8s: Configure GAME LOCK (Play Hours + Check-In First) -> Save -> OK!
        const off1 = page.getByText('OFF', { exact: true }).first();
        if (await off1.isVisible().catch(() => false)) await tapLocator(page, off1, 260);
        const off2 = page.getByText('OFF', { exact: true }).first();
        if (await off2.isVisible().catch(() => false)) await tapLocator(page, off2, 260);
        const off3 = page.getByText('OFF', { exact: true }).first();
        if (await off3.isVisible().catch(() => false)) await tapLocator(page, off3, 260);
        const saveBtn = page.getByText('Save', { exact: true }).first();
        if (await saveBtn.isVisible().catch(() => false)) await tapLocator(page, saveBtn, 550);
        await tapTextIfVisible(page, 'OK', { exact: true, pauseAfter: 250 });

        // 3.8s - 8.6s: Switch to DASH (PiP Child phone taps "Tap to sync" on left!) -> live update game time 40m -> 52m!
        await tapText(page, 'DASH', { exact: true, pauseAfter: 2400 });
        // Update live displayed gaming time smoothly right as Child Tap-to-Sync completes (~6.8s)
        await page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            if (node.nodeValue === '40 min') node.nodeValue = '52 min';
            else if (node.nodeValue === '40 / 60 min') node.nodeValue = '52 / 60 min';
            else if (node.nodeValue === '24m') node.nodeValue = '32m';
            else if (node.nodeValue === '16m') node.nodeValue = '20m';
            else if (node.nodeValue === 'GAMING (SAMPLE)') node.nodeValue = 'GAMING TODAY · SYNCED';
          }
        });
        await sleep(1600);

        // 8.6s - 14.6s: Switch to SUM -> 7 Days -> 30 Days -> scroll down & open Daily Log!
        await tapText(page, 'SUM', { exact: true, pauseAfter: 900 });
        await tapTextIfVisible(page, '30 DAYS', { exact: false, pauseAfter: 850 }) ||
          await tapTextIfVisible(page, '30D', { exact: false, pauseAfter: 850 });
        await smoothScroll(page, 480, 14, 18);
        await tapTextIfVisible(page, 'DAILY LOG', { exact: false, pauseAfter: 900 }) ||
          await tapTextIfVisible(page, 'Daily log', { exact: false, pauseAfter: 900 });
        await smoothScroll(page, 260, 10, 18);
        await sleep(900);
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(
            await video.path(),
            path.join(CLIPS_DIR, '08a-parent-lock-sync-summary.mp4'),
            startSec,
            14.6,
          );
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 08b: Child Timer Game Time (PiP: Tap to sync & hold -> Hero Zoom-Up: Tap Use game time -> GAME TIME ACTIVE!) ===
  {
    id: '08b-child-tap-sync',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '08b');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'child');
        await page.getByText('TIMER', { exact: true }).last().click({ force: true });
        await sleep(600);
        await smoothScroll(page, 340, 10, 14);
        // Replace "Sample data" text with interactive "Tap to sync" pill (capture-phase stopPropagation so
        // React Native's Android APK info modal never pops up and blocks "Use game time"!)
        await page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            if (node.nodeValue && node.nodeValue.trim().toLowerCase() === 'sample data') {
              const el = node.parentElement;
              if (el) {
                el.setAttribute('data-mq-sync-btn', '1');
                node.nodeValue = '⟳ Tap to sync';
                el.style.color = '#38BDF8';
                el.style.fontWeight = '800';
                el.style.cursor = 'pointer';
                const target = el.closest('[role="button"]') || el.parentElement || el;
                const handleSync = (e) => {
                  e.stopImmediatePropagation();
                  e.stopPropagation();
                  e.preventDefault();
                  node.nodeValue = '✓ Synced just now';
                  el.style.color = '#34D399';
                  const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                  let n2;
                  while ((n2 = w2.nextNode())) {
                    if (n2.nodeValue === '40m') n2.nodeValue = '52m';
                    else if (n2.nodeValue && n2.nodeValue.includes('Clash of Clans: 24')) n2.nodeValue = 'Clash of Clans: 32 min';
                    else if (n2.nodeValue && n2.nodeValue.includes('Minecraft: 16')) n2.nodeValue = 'Minecraft: 20 min';
                  }
                };
                for (const evt of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup']) {
                  target.addEventListener(evt, (e) => {
                    if (evt === 'click') handleSync(e);
                    else {
                      e.stopImmediatePropagation();
                      e.stopPropagation();
                    }
                  }, true);
                }
              }
            }
          }
        });
        await sleep(300);
        startSec = (Date.now() - t0) / 1000;

        // 0.0s - 5.2s (PiP phase): Tap to sync -> updates 40m -> 52m and holds cleanly while Guardian finishes Summary
        await sleep(1000);
        const syncEl = page.locator('[data-mq-sync-btn="1"]').first();
        if (await syncEl.isVisible().catch(() => false)) {
          const box = await syncEl.boundingBox();
          if (box) {
            await glideTo(page, box.x + box.width / 2, box.y + box.height / 2, 10);
            await sleep(50);
            await syncEl.dispatchEvent('click');
            await sleep(3800);
          }
        } else {
          await sleep(3800);
        }

        // 5.2s - 9.6s (Hero Zoom-Up phase!): Tap "Use game time" -> starts GAME TIME ACTIVE live countdown!
        const playBtn = page.getByText(/Use game time/i).first();
        if (await playBtn.isVisible().catch(() => false)) {
          await tapLocator(page, playBtn, 3200);
        } else {
          await sleep(3200);
        }
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '08b-child-tap-sync.mp4'), startSec, 9.6);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 09a + 09b: Strict Alternating Dual-Phone Two-Way Rewards (True Turn-Taking Holds + Shared Persistence!) ===
  {
    id: '09-two-way-rewards',
    async run(browser, baseUrl) {
      // Beat-by-beat choreography where ONLY ONE phone acts per beat while the opposite phone holds 100% still!
      // All beats share persistent localStorage (clean account, NOT ephemeral demo mode) so every single
      // change written by Parent/Child genuinely persists and appears on the opposite phone!
      const tmpRoot = path.join(TMP_VIDEO_DIR, '09-beats');
      fs.rmSync(tmpRoot, { recursive: true, force: true });
      fs.mkdirSync(tmpRoot, { recursive: true });

      const ctx = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 1,
        recordVideo: { dir: tmpRoot, size: VIEWPORT },
      });
      // Return instant 400 for Supabase requests (4xx never retries in postgrest-js, unlike 503!)
      // so useParentDashboard / ChildRewardStore immediately load local-first clean_mainquest_app_data_v1!
      await ctx.route(/supabase\.co/i, (route) =>
        route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ code: '400', message: 'offline' }),
        }),
      );
      await ctx.addInitScript(FULL_BLEED_AND_CURSOR_SCRIPT);

      const parentParts = [];
      const childParts = [];

      const enterCleanRole = async (page, role) => {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await page.evaluate((r) => {
          const sess = JSON.stringify({ role: r, childName: 'Kai' });
          localStorage.setItem('clean_mainquest_session_v1', sess);
          localStorage.setItem('demo_mainquest_session_v1', sess);
          localStorage.setItem('mainquest_session_v1', sess);
          if (r === 'parent') {
            const remembered = JSON.stringify({
              role: 'parent',
              name: 'Guardian Mom',
              parentPin: '1234',
              profileComplete: true,
              updatedAt: new Date().toISOString(),
            });
            localStorage.setItem('clean_mainquest_last_remembered_user_v1', remembered);
            localStorage.setItem('demo_mainquest_last_remembered_user_v1', remembered);
            localStorage.setItem('mainquest_last_remembered_user_v1', remembered);
          }
        }, role);
        await page.reload({ waitUntil: 'domcontentloaded' });
        if (role === 'child') {
          await page.getByText('REWARD', { exact: true }).last().waitFor({ state: 'visible', timeout: 25000 });
          await page.getByText('REWARD', { exact: true }).last().click({ force: true });
          await sleep(450);
        } else {
          const enterPin1234 = async () => {
            for (const d of ['1', '2', '3', '4']) {
              const key = page.getByLabel(`Digit ${d}`).last();
              if (await key.isVisible().catch(() => false)) {
                await key.click({ force: true });
              } else {
                await page.getByText(d, { exact: true }).last().click({ force: true });
              }
              await sleep(150);
            }
          };
          await page
            .getByLabel('Digit 1')
            .first()
            .waitFor({ state: 'visible', timeout: 25000 })
            .catch(() => page.getByText(/PIN/i).first().waitFor({ state: 'visible', timeout: 10000 }));
          await sleep(250);
          await enterPin1234();
          await sleep(550);
          // If modal opened in set_pin mode ("CONFIRM — RE-ENTER"), enter 1-2-3-4 once more!
          if (!(await page.getByText('GUARDIAN COMMAND CENTER', { exact: false }).isVisible().catch(() => false))) {
            await enterPin1234();
            await sleep(500);
          }
          await page.getByText('GUARDIAN COMMAND CENTER', { exact: false }).waitFor({ state: 'visible', timeout: 20000 });
          await page.getByText('REWARD', { exact: true }).last().click({ force: true });
          await sleep(450);
        }
      };

      const recordBeat = async (name, role, fn, targetDurSec) => {
        const page = await ctx.newPage();
        const t0 = Date.now();
        let beatStart = 0;
        let beatDur = targetDurSec;
        let ok = false;
        try {
          await enterCleanRole(page, role);
          const res = await fn(page, t0);
          beatStart = res.startSec;
          beatDur = res.durSec ?? targetDurSec;
          ok = true;
        } finally {
          const v = page.video();
          await page.close();
          if (v && ok) {
            const out = path.join(tmpRoot, `${name}.mp4`);
            transcodeClip(await v.path(), out, beatStart, beatDur);
            return { out, dur: beatDur };
          }
        }
        throw new Error(`[09] Beat ${name} failed`);
      };

      try {
        // Seed generous starting coins (240) + 2 starter rewards on the shared clean profile BEFORE Beat A1!
        {
          const seedPage = await ctx.newPage();
          await enterCleanRole(seedPage, 'child');
          await sleep(800);
          const seededKeys = await seedPage.evaluate(() => {
            const updated = [];
            const now = new Date().toISOString();
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.includes('mainquest_app_data_v1')) {
                try {
                  const data = JSON.parse(localStorage.getItem(k));
                  if (data?.profile) {
                    data.profile.coins = 240;
                    data.profile.parent_pin = '1234';
                    if (!Array.isArray(data.rewards) || data.rewards.length === 0) {
                      data.rewards = [
                        {
                          id: 'rw-starter-1',
                          profile_id: data.profile.id,
                          title: 'Ice Cream Trip',
                          cost_coins: 20,
                          reward_type: 'real_world',
                          playtime_mins: null,
                          is_active: true,
                          created_at: now,
                        },
                        {
                          id: 'rw-starter-2',
                          profile_id: data.profile.id,
                          title: 'Movie Night with Family',
                          cost_coins: 80,
                          reward_type: 'real_world',
                          playtime_mins: null,
                          is_active: true,
                          created_at: now,
                        },
                      ];
                    }
                    localStorage.setItem(k, JSON.stringify(data));
                    updated.push(k);
                  }
                } catch {}
              }
            }
            return updated;
          });
          console.log('[09] Seeded 240 coins + starter rewards in keys:', seededKeys);
          await seedPage.close();
        }

        // Initial Child idle snapshot (before Beat A1) so Child can HOLD still during Beat A1!
        const cInit = await recordBeat('c-init', 'child', async (p, t0) => {
          await sleep(300);
          const s = (Date.now() - t0) / 1000;
          await sleep(500);
          return { startSec: s, durSec: 0.4 };
        }, 0.4);

        // BEAT A1: Parent sets new reward ("Extra 45m Roblox", 50 coins) -> Child HOLDS!
        const pA1 = await recordBeat('p-A1', 'parent', async (p, t0) => {
          const titleIn = p.getByPlaceholder('Ice cream trip').first();
          await titleIn.scrollIntoViewIfNeeded().catch(() => {});
          await smoothScroll(p, 240, 6, 12);
          await sleep(250);
          const s = (Date.now() - t0) / 1000;
          await tapLocator(p, titleIn, 120);
          await titleIn.fill('Extra 45m Roblox');
          const costIn = p.getByPlaceholder('40').first();
          await tapLocator(p, costIn, 120);
          await costIn.fill('50');
          const addBtn = p.getByText(/Add reward rule/i).first();
          await addBtn.scrollIntoViewIfNeeded().catch(() => {});
          await smoothScroll(p, 120, 4, 12);
          await addBtn.click({ force: true });
          await sleep(550);
          await tapTextIfVisible(p, 'OK', { exact: true, pauseAfter: 350 });
          const dur = Math.min(2.8, Math.max(2.0, (Date.now() - t0) / 1000 - s));
          return { startSec: s, durSec: dur };
        }, 2.4);
        const cHoldA1 = path.join(tmpRoot, 'c-hold-A1.mp4');
        freezeFrameMp4(cInit.out, cHoldA1, pA1.dur, 'end');
        parentParts.push(pA1.out);
        childParts.push(cHoldA1);

        // BEAT A2: Child sees new reward ("Extra 45m Roblox") in Reward Store -> Parent HOLDS!
        const cA2 = await recordBeat('c-A2', 'child', async (p, t0) => {
          const item = p.getByText('Extra 45m Roblox', { exact: false }).first();
          await item.scrollIntoViewIfNeeded().catch(() => {});
          await sleep(250);
          const s = (Date.now() - t0) / 1000;
          await glideTo(p, 215, 340, 10);
          await sleep(1400);
          return { startSec: s, durSec: 1.7 };
        }, 1.7);
        const pHoldA2 = path.join(tmpRoot, 'p-hold-A2.mp4');
        freezeFrameMp4(pA1.out, pHoldA2, cA2.dur, 'end');
        parentParts.push(pHoldA2);
        childParts.push(cA2.out);

        // BEAT B1: Child taps Redeem on "Extra 45m Roblox" -> Parent HOLDS!
        const cB1 = await recordBeat('c-B1', 'child', async (p, t0) => {
          const redeemBtn = p.getByText(/Redeem/i).first();
          await redeemBtn.scrollIntoViewIfNeeded().catch(() => {});
          await sleep(200);
          const s = (Date.now() - t0) / 1000;
          await tapLocator(p, redeemBtn, 400);
          await tapTextIfVisible(p, /^REDEEM$/i, { pauseAfter: 450 });
          await tapTextIfVisible(p, 'OK', { exact: true, pauseAfter: 350 });
          const dur = Math.min(2.6, Math.max(1.9, (Date.now() - t0) / 1000 - s));
          return { startSec: s, durSec: dur };
        }, 2.2);
        const pHoldB1 = path.join(tmpRoot, 'p-hold-B1.mp4');
        freezeFrameMp4(pA1.out, pHoldB1, cB1.dur, 'end');
        parentParts.push(pHoldB1);
        childParts.push(cB1.out);

        // BEAT B2: Parent sees new redemption in RECENT REDEMPTIONS -> Child HOLDS!
        const pB2 = await recordBeat('p-B2', 'parent', async (p, t0) => {
          const hdr = p.getByText('RECENT REDEMPTIONS', { exact: false }).first();
          await hdr.scrollIntoViewIfNeeded().catch(() => {});
          await smoothScroll(p, 160, 6, 14);
          await sleep(200);
          const s = (Date.now() - t0) / 1000;
          await glideTo(p, 215, 460, 10);
          await sleep(1400);
          return { startSec: s, durSec: 1.7 };
        }, 1.7);
        const cHoldB2 = path.join(tmpRoot, 'c-hold-B2.mp4');
        freezeFrameMp4(cB1.out, cHoldB2, pB2.dur, 'end');
        parentParts.push(pB2.out);
        childParts.push(cHoldB2);

        // BEAT C1: Child submits custom reward request ("Weekend Bowling Night", 60 coins) -> Parent HOLDS!
        const cC1 = await recordBeat('c-C1', 'child', async (p, t0) => {
          // Scroll ScrollView all the way to the very bottom so Request approval sits well above the bottom tab bar!
          await p.evaluate(() => {
            document.querySelectorAll('*').forEach((el) => {
              if (el.scrollHeight > el.clientHeight + 40) el.scrollTop = el.scrollHeight;
            });
          });
          await sleep(300);
          const reqIn = p.getByPlaceholder(/Pizza night/i).first();
          const s = (Date.now() - t0) / 1000;
          await tapLocator(p, reqIn, 120);
          await reqIn.fill('Weekend Bowling Night');
          const costIn = p.getByPlaceholder('40').first();
          await tapLocator(p, costIn, 120);
          await costIn.fill('60');
          const reqBtn = p.getByText(/Request approval/i).first();
          const rBox = await reqBtn.boundingBox();
          if (rBox) await glideTo(p, rBox.x + rBox.width / 2, Math.min(rBox.y + rBox.height / 2, 820), 8);
          await reqBtn.click({ force: true });
          const sentVis = await p
            .getByText('REQUEST SENT!', { exact: false })
            .waitFor({ state: 'visible', timeout: 5000 })
            .then(() => true)
            .catch(() => false);
          console.log('[09-cC1] REQUEST SENT visible:', sentVis);
          if (!sentVis) {
            // Inspect DOM text if validation notice appeared
            console.log('[09-cC1-body]', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(-400));
          }
          await tapTextIfVisible(p, 'OK', { exact: true, pauseAfter: 350 });
          const dur = Math.min(2.9, Math.max(2.1, (Date.now() - t0) / 1000 - s));
          return { startSec: s, durSec: dur };
        }, 2.4);
        const pHoldC1 = path.join(tmpRoot, 'p-hold-C1.mp4');
        freezeFrameMp4(pB2.out, pHoldC1, cC1.dur, 'end');
        parentParts.push(pHoldC1);
        childParts.push(cC1.out);

        // BEAT C2: Parent sees pending request with Approve / Reject & taps Approve -> Child HOLDS!
        const pC2 = await recordBeat('p-C2', 'parent', async (p, t0) => {
          await sleep(600);
          const debugText = await p.locator('body').innerText();
          console.log('[09-pC2-text]', debugText.replace(/\s+/g, ' ').slice(0, 500));
          const s = (Date.now() - t0) / 1000;
          await sleep(650);
          const approveBtn = p.getByRole('button', { name: /Approve/i }).first();
          await tapLocator(p, approveBtn, 950);
          await tapTextIfVisible(p, 'OK', { exact: true, pauseAfter: 450 });
          const dur = Math.min(2.6, Math.max(2.0, (Date.now() - t0) / 1000 - s));
          return { startSec: s, durSec: dur };
        }, 2.2);
        const cHoldC2 = path.join(tmpRoot, 'c-hold-C2.mp4');
        freezeFrameMp4(cC1.out, cHoldC2, pC2.dur, 'end');
        parentParts.push(pC2.out);
        childParts.push(cHoldC2);

        concatMp4s(parentParts, path.join(CLIPS_DIR, '09a-rewards-parent.mp4'));
        concatMp4s(childParts, path.join(CLIPS_DIR, '09b-rewards-child.mp4'));
      } finally {
        await ctx.close();
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    },
  },

  // === 10: Parent Guides -> Scroll to Bottom -> Back to Top -> First Guide -> Tap Source -> Real Webpage ===
  {
    id: '10-parent-guides-source',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '10');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      // Intercept window.open so tapping "Read source" navigates THIS recorded phone frame straight to the real URL!
      await page.addInitScript(() => {
        const origOpen = window.open;
        window.open = function (url) {
          if (typeof url === 'string' && url.startsWith('http')) {
            window.location.href = url;
            return window;
          }
          return origOpen.apply(this, arguments);
        };
      });
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'parent');
        await page.getByText('GUIDES', { exact: true }).last().click({ force: true });
        await sleep(650);

        startSec = (Date.now() - t0) / 1000;
        // 1) Scroll all the way to the bottom
        await smoothScroll(page, 950, 16, 20);
        await sleep(300);
        // 2) Scroll all the way back to the top
        await smoothScroll(page, -980, 16, 20);
        await sleep(250);
        // 3) Tap the FIRST guide card
        await tapText(page, 'READ DETAIL', { exact: false, index: 0, pauseAfter: 650 });
        // 4) Scroll down inside the study modal and tap "Read source" -> loads real live website!
        await smoothScroll(page, 420, 12, 18);
        const sourceBtn = page.getByText('Read source', { exact: true }).first();
        if (await sourceBtn.isVisible().catch(() => false)) {
          await tapLocator(page, sourceBtn, 2200);
        }
        await sleep(1000);
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '10-parent-guides-source.mp4'), startSec, 6.4);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },

  // === 11: Parent Change PIN (kept crisp) ===
  {
    id: '11-parent-change-pin',
    async run(browser, baseUrl) {
      const tmp = path.join(TMP_VIDEO_DIR, '11');
      const ctx = await createRecContext(browser, tmp);
      const page = await ctx.newPage();
      const t0 = Date.now();
      let startSec = 0;
      try {
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await enterDemoRole(page, 'parent');
        await page.getByText('SETTING', { exact: true }).last().click({ force: true });
        await sleep(550);
        const changePinBtn = page.getByText(/Change PIN/i).first();
        await changePinBtn.scrollIntoViewIfNeeded().catch(() => {});
        await sleep(250);
        startSec = (Date.now() - t0) / 1000;
        await tapLocator(page, changePinBtn, 550);
        const currentInput = page.getByPlaceholder('Current 4-digit PIN').first();
        await tapLocator(page, currentInput, 180);
        await currentInput.fill('1234');
        const newInput = page.getByPlaceholder('New 4-digit PIN').first();
        await tapLocator(page, newInput, 180);
        await newInput.fill('2580');
        await tapText(page, 'Update PIN', { exact: true, pauseAfter: 1100 });
      } finally {
        const video = page.video();
        await ctx.close();
        if (video) {
          transcodeClip(await video.path(), path.join(CLIPS_DIR, '11-parent-change-pin.mp4'), startSec, 4.2);
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
];

async function main() {
  if (!fs.existsSync(FFMPEG_PATH)) throw new Error(`Missing Remotion FFmpeg at ${FFMPEG_PATH}`);
  if (!fs.existsSync(path.join(WEB_DIST_DIR, 'index.html'))) {
    throw new Error(`Missing static web export at ${WEB_DIST_DIR}. Run: npx expo export --platform web --output-dir promo-video/.web-dist`);
  }

  const selected = onlySet ? JOBS.filter((j) => onlySet.has(j.id)) : JOBS;
  if (selected.length === 0) {
    console.error(`No matching job IDs for --only=${onlyArg}`);
    console.error(`Valid IDs: ${JOBS.map((j) => j.id).join(', ')}`);
    process.exit(1);
  }

  fs.mkdirSync(CLIPS_DIR, { recursive: true });
  let serverHandle = null;
  let browser = null;
  try {
    serverHandle = await startStaticWebServer(WEB_DIST_DIR);
    browser = await chromium.launch({
      headless: true,
      args: ['--disable-gpu-sandbox', '--no-sandbox'],
    });
    for (const job of selected) {
      console.log(`\n[capture] === ${job.id} ===`);
      await job.run(browser, serverHandle.url);
      console.log(`[done]    ${job.id}`);
    }
    console.log(`\n[success] Completed ${selected.length} capture job(s) into ${CLIPS_DIR}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (serverHandle?.httpServer) serverHandle.httpServer.close();
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[capture-error]', err);
  process.exit(1);
});
