import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.EXPO_WEB_URL || 'http://localhost:8081';
const PUBLIC_DIR = path.resolve('public');
const ASSETS_DIR = path.resolve('public/assets');
const OUT_DIR = path.resolve('out');
fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function toDataUri(filePath) {
  const buf = fs.readFileSync(filePath);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function captureAppPreviews(browser) {
  const childPath = path.join(ASSETS_DIR, 'preview-child-blue.png');
  const parentPath = path.join(ASSETS_DIR, 'preview-parent-pink.png');

  const ctx = await browser.newContext({
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();

  // 1. Child Blue/Dark Theme (Demo Hero)
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByText('TRY DEMO', { exact: false }).waitFor({ state: 'visible', timeout: 90000 });
  await wait(500);
  await page.getByText('Demo Hero', { exact: false }).first().click();
  await wait(1800);
  await page.screenshot({ path: childPath });
  console.log('[captured]', childPath);

  // 2. Parent Pink Theme (Demo Guardian -> Settings -> Pixel Pink -> Dash)
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByText('TRY DEMO', { exact: false }).waitFor({ state: 'visible', timeout: 90000 });
  await wait(500);
  await page.getByText('Demo Guardian', { exact: false }).first().click();
  await wait(1400);
  await page.getByText('SETTING', { exact: false }).first().click();
  await wait(900);
  await page.getByText(/Pink|Pixel Pink/i).first().click();
  await wait(900);
  await page.getByText('DASH', { exact: false }).first().click();
  await wait(1600);
  await page.screenshot({ path: parentPath });
  console.log('[captured]', parentPath);

  await ctx.close();
  return { childPath, parentPath };
}

function buildBannerHtml({
  width,
  height,
  blueLogoUri,
  pinkLogoUri,
  childPreviewUri = null,
  parentPreviewUri = null,
  compact = false,
}) {
  const logoHeight = compact ? 110 : 196;
  const taglineSize = compact ? 15 : 22;
  const dividerHeight = compact ? 74 : 136;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: #090A0F;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }
  .canvas {
    position: relative;
    width: ${width}px;
    height: ${height}px;
    background:
      radial-gradient(circle at 22% 50%, rgba(56, 189, 248, 0.22) 0%, rgba(56, 189, 248, 0.04) 38%, transparent 65%),
      radial-gradient(circle at 78% 50%, rgba(244, 114, 182, 0.22) 0%, rgba(244, 114, 182, 0.04) 38%, transparent 65%),
      #090A0F;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(255, 255, 255, 0.035) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255, 255, 255, 0.035) 1px, transparent 1px);
    background-size: 48px 48px;
    mask-image: radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0.85) 20%, rgba(0,0,0,0.2) 85%);
    -webkit-mask-image: radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0.85) 20%, rgba(0,0,0,0.2) 85%);
    pointer-events: none;
  }
  /* Strict Center Safe-Zone: <= 55% width & <= 50% height */
  .safe-zone {
    position: relative;
    z-index: 5;
    max-width: 54%;
    max-height: 48%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: ${compact ? 14 : 26}px;
  }
  .logo-pair {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: ${compact ? 26 : 44}px;
  }
  .logo-blue {
    height: ${logoHeight}px;
    width: auto;
    object-fit: contain;
    filter: drop-shadow(0 0 28px rgba(56, 189, 248, 0.45)) drop-shadow(0 12px 28px rgba(0, 0, 0, 0.65));
  }
  .logo-pink {
    height: ${logoHeight}px;
    width: auto;
    object-fit: contain;
    filter: drop-shadow(0 0 28px rgba(244, 114, 182, 0.45)) drop-shadow(0 12px 28px rgba(0, 0, 0, 0.65));
  }
  .divider {
    width: 2px;
    height: ${dividerHeight}px;
    border-radius: 2px;
    background: linear-gradient(180deg, rgba(56,189,248,0) 0%, rgba(255,255,255,0.45) 50%, rgba(244,114,182,0) 100%);
  }
  .tagline {
    font-size: ${taglineSize}px;
    font-weight: 700;
    letter-spacing: ${compact ? 5.5 : 8}px;
    color: #E2E8F0;
    text-transform: uppercase;
    text-shadow: 0 4px 20px rgba(0, 0, 0, 0.8);
    white-space: nowrap;
  }
  .phone-wing {
    position: absolute;
    top: 50%;
    width: 300px;
    height: 650px;
    border-radius: 40px;
    padding: 10px;
    background: linear-gradient(145deg, #252b3b 0%, #0f131c 100%);
    border: 1.5px solid rgba(255,255,255,0.14);
    opacity: 0.72;
    z-index: 2;
    overflow: hidden;
  }
  .phone-wing.left {
    left: 64px;
    transform: translateY(-50%) perspective(1400px) rotateY(18deg) rotateZ(-3deg);
    box-shadow: 0 32px 80px rgba(0,0,0,0.85), 0 0 60px rgba(56,189,248,0.22);
  }
  .phone-wing.right {
    right: 64px;
    transform: translateY(-50%) perspective(1400px) rotateY(-18deg) rotateZ(3deg);
    box-shadow: 0 32px 80px rgba(0,0,0,0.85), 0 0 60px rgba(244,114,182,0.22);
  }
  .phone-screen {
    width: 100%;
    height: 100%;
    border-radius: 32px;
    overflow: hidden;
    background: #090A0F;
  }
  .phone-screen img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .vignette {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 50%, transparent 45%, rgba(9, 10, 15, 0.65) 100%);
    z-index: 3;
    pointer-events: none;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="grid"></div>
    ${
      childPreviewUri
        ? `<div class="phone-wing left"><div class="phone-screen"><img src="${childPreviewUri}" /></div></div>`
        : ''
    }
    ${
      parentPreviewUri
        ? `<div class="phone-wing right"><div class="phone-screen"><img src="${parentPreviewUri}" /></div></div>`
        : ''
    }
    ${childPreviewUri || parentPreviewUri ? '<div class="vignette"></div>' : ''}
    <div class="safe-zone">
      <div class="logo-pair">
        <img class="logo-blue" src="${blueLogoUri}" alt="MainQuest Blue Logo" />
        <div class="divider"></div>
        <img class="logo-pink" src="${pinkLogoUri}" alt="MainQuest Pink Logo" />
      </div>
      <div class="tagline">STUDY &bull; PLAY &bull; BALANCE</div>
    </div>
  </div>
</body>
</html>`;
}

async function renderBanner(browser, { width, height, html, outPath }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await wait(200);
  await page.screenshot({ path: outPath });
  await ctx.close();
  console.log('[rendered]', outPath, `${width}x${height}`);
}

async function main() {
  const blueLogoUri = toDataUri(path.join(PUBLIC_DIR, 'logo-blue.png'));
  const pinkLogoUri = toDataUri(path.join(PUBLIC_DIR, 'logo-pink.png'));

  const browser = await chromium.launch({ headless: true });

  const { childPath, parentPath } = await captureAppPreviews(browser);
  const childPreviewUri = toDataUri(childPath);
  const parentPreviewUri = toDataUri(parentPath);

  // Variant 1A: 1920x1080 Ultra-Clean Logo Focus
  await renderBanner(browser, {
    width: 1920,
    height: 1080,
    html: buildBannerHtml({ width: 1920, height: 1080, blueLogoUri, pinkLogoUri }),
    outPath: path.join(OUT_DIR, 'banner-logo-clean.png'),
  });

  // Variant 1B: 1600x400 Google Shared Drive Safe Banner
  await renderBanner(browser, {
    width: 1600,
    height: 400,
    html: buildBannerHtml({ width: 1600, height: 400, blueLogoUri, pinkLogoUri, compact: true }),
    outPath: path.join(OUT_DIR, 'banner-shared-drive.png'),
  });

  // Variant 2: 1920x1080 Logo + Subtle Dual-Theme App Preview
  await renderBanner(browser, {
    width: 1920,
    height: 1080,
    html: buildBannerHtml({
      width: 1920,
      height: 1080,
      blueLogoUri,
      pinkLogoUri,
      childPreviewUri,
      parentPreviewUri,
    }),
    outPath: path.join(OUT_DIR, 'banner-logo-showcase.png'),
  });

  await browser.close();
  console.log('All banners rendered!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
