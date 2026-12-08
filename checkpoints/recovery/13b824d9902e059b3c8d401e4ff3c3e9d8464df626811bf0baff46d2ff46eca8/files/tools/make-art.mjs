#!/usr/bin/env node
// Draws the site's own pictures from plain shapes:   node tools/make-art.mjs
//   dist/art/icons/mark.svg              the Tama Atlas mark (header and browser tab)
//   dist/art/icons/favicon-32.png        the mark for browsers that want a picture file
//   dist/art/icons/apple-touch-icon.png  home-screen icons (180, 192, 512, and 512 with room to crop)
//   dist/art/icons/icon-192.png, icon-512.png, icon-maskable-512.png
//   dist/art/social-card.png             the picture shown when a link to the site is shared
//   dist/art/care/happy.png, hunger.png, mistake.png   the three care marks
//   dist/art/guide/habitats.png          nine stills from the simulator (use --habitats for this file alone)
// None of these may show Bandai's characters, the Tamagotchi device, or anyone else's artwork: they are what the
// site uses as its own face. The mark is a ringed planet (the guide is an atlas of fields and planets).
// Needs the pre-installed Playwright (Chromium).
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const INK = '#23534b',
  LIME = '#e6f1b8',
  MINT = '#79c3a9',
  RING = '#f08ba0',
  GOLD = '#f5c24c';

// The mark, on a 64 × 64 grid: a pale disc, a ringed planet with two lines of latitude and one meridian, a sparkle.
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
<defs><clipPath id="front"><rect x="-10" y="32" width="84" height="40"/></clipPath></defs>
<circle cx="32" cy="32" r="29.5" fill="${LIME}" stroke="${INK}" stroke-width="3"/>
<g transform="rotate(-20 32 33)"><ellipse cx="32" cy="33" rx="25" ry="7.5" fill="none" stroke="${RING}" stroke-width="3.2"/></g>
<circle cx="32" cy="33" r="14" fill="${MINT}" stroke="${INK}" stroke-width="2.6"/>
<ellipse cx="32" cy="33" rx="5.8" ry="14" fill="none" stroke="${INK}" stroke-width="2"/>
<path d="M19.2 28 H44.8 M19.2 38 H44.8" stroke="${INK}" stroke-width="2"/>
<g transform="rotate(-20 32 33)" clip-path="url(#front)"><ellipse cx="32" cy="33" rx="25" ry="7.5" fill="none" stroke="${RING}" stroke-width="3.2"/></g>
<path d="M47.5 8.5 l1.9 4.6 4.6 1.9 -4.6 1.9 -1.9 4.6 -1.9 -4.6 -4.6 -1.9 4.6 -1.9z" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
</svg>
`;

// The three care marks, 96 × 96 on a clear background: a heart (Happiness), a bowl (Hunger), a warning sign (mistakes).
const care = {
  happy: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path d="M48 82 C20 62 10 47 10 32 C10 19 20 11 31 11 C39 11 45 16 48 23 C51 16 57 11 65 11 C76 11 86 19 86 32 C86 47 76 62 48 82 Z" fill="#f58aa5" stroke="#8e2f4a" stroke-width="6" stroke-linejoin="round"/><path d="M26 27 C27 22 31 20 35 20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`,
  hunger: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path d="M30 30 C26 24 34 20 30 13 M48 28 C44 22 52 18 48 11 M66 30 C62 24 70 20 66 13" fill="none" stroke="#7f8f8a" stroke-width="5" stroke-linecap="round"/><path d="M12 46 H84 C84 66 68 82 48 82 C28 82 12 66 12 46 Z" fill="#f3a24f" stroke="#7a3f12" stroke-width="6" stroke-linejoin="round"/><path d="M22 55 C26 64 34 70 44 72" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/><rect x="8" y="41" width="80" height="9" rx="4.5" fill="#ffd28f" stroke="#7a3f12" stroke-width="5"/></svg>`,
  mistake: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path d="M48 10 L88 80 H8 Z" fill="#ef6b55" stroke="#7d2116" stroke-width="7" stroke-linejoin="round"/><path d="M48 34 V56" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="48" cy="69" r="5.5" fill="#fff"/></svg>`,
};

const font = (name, file) => `@font-face{font-family:'${name}';src:url(data:font/woff2;base64,${readFileSync(join(dist, 'fonts', file)).toString('base64')}) format('woff2');font-weight:100 900;}`;
const fonts = font('Bricolage Grotesque', 'bricolage-grotesque.woff2') + font('DM Sans', 'dm-sans.woff2');
const markData = 'data:image/svg+xml;base64,' + Buffer.from(mark).toString('base64');

// A home-screen icon: the mark on the site's dark green. "room" is the share of the side the mark takes.
const icon = (size, room) =>
  `<html><body style="margin:0;width:${size}px;height:${size}px;background:#173f3d;display:grid;place-items:center">` +
  `<img src="${markData}" style="width:${Math.round(size * room)}px;height:${Math.round(size * room)}px"></body></html>`;

const card = `<html><head><style>${fonts}
body{margin:0;width:1200px;height:630px;overflow:hidden;font-family:'DM Sans';color:#fff;
 background:radial-gradient(circle at 1px 1px,rgba(255,255,255,.09) 1.2px,transparent 1.6px) 0 0/26px 26px,linear-gradient(135deg,#173f3d,#24695a)}
.text{position:absolute;left:72px;top:92px;width:600px}
.over{font-weight:700;letter-spacing:.14em;font-size:22px;color:#d7ef9a}
h1{font-family:'Bricolage Grotesque';font-weight:800;font-size:104px;line-height:1;margin:22px 0 26px;letter-spacing:-.02em}
p{font-size:33px;line-height:1.38;margin:0;color:#e6f3ee}
.foot{position:absolute;left:72px;bottom:58px;font-size:22px;font-weight:600;color:#bfe0d4}
.legal{position:absolute;right:56px;bottom:30px;font-size:15px;color:#9fc9ba}
.art{position:absolute;right:92px;top:110px;width:380px;height:380px}
.dot{position:absolute;border-radius:50%}
</style></head><body>
<div class="text"><div class="over">UNOFFICIAL FAN GUIDE</div><h1>Tama Atlas</h1>
<p>Growth charts, food cells and a raising tracker for Tamagotchi Paradise.</p></div>
<div class="foot">All seven models · Works offline</div>
<div class="dot" style="right:470px;top:120px;width:22px;height:22px;background:#f5c24c"></div>
<div class="dot" style="right:60px;top:84px;width:14px;height:14px;background:#f08ba0"></div>
<div class="dot" style="right:500px;top:420px;width:12px;height:12px;background:#79c3a9"></div>
<img class="art" src="${markData}">
<div class="legal">Not affiliated with Bandai. Tamagotchi is a trademark of BANDAI.</div>
</body></html>`;

const browser = await chromium.launch();
async function drawHabitats() {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  await page.addScriptTag({ path: join(dist, 'sim-art.js') });
  await page.evaluate(() => {
    // Crop the original 128-pixel field view around each scene's landmark.
    // The row order also defines the positions used by the guide's stylesheet.
    const fields = [
      ['land', 0], ['water', 40], ['sky', 0],
      ['forest', 40], ['tropical', 0], ['ice', 40],
      ['cosmic', 0], ['newtama', 40], ['tama', 0],
    ];
    const tileWidth = 88, tileHeight = 44;
    const sheet = document.createElement('canvas');
    sheet.width = 3 * tileWidth;
    sheet.height = 3 * tileHeight;
    const context = sheet.getContext('2d');
    fields.forEach(([field, left], index) => {
      const still = simArt.scene(field, 'far', 0, 128, 128).src;
      context.drawImage(still, left, 24, tileWidth, tileHeight,
        (index % 3) * tileWidth, Math.floor(index / 3) * tileHeight, tileWidth, tileHeight);
    });
    document.body.append(sheet);
  });
  mkdirSync(join(dist, 'art/guide'), { recursive: true });
  await page.locator('canvas').screenshot({ path: join(dist, 'art/guide/habitats.png') });
  await page.close();
}
await drawHabitats();
if (process.argv.includes('--habitats')) {
  await browser.close();
  process.exit(0);
}

async function shoot(html, width, height, file, transparent = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(dist, file), omitBackground: transparent });
  await page.close();
}
writeFileSync(join(dist, 'art/icons/mark.svg'), mark);
const bare = (svg, size) => `<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="width:${size}px;height:${size}px;display:block"></body></html>`;
await shoot(bare(mark, 32), 32, 32, 'art/icons/favicon-32.png', true);
await shoot(icon(180, 0.8), 180, 180, 'art/icons/apple-touch-icon.png');
await shoot(icon(192, 0.8), 192, 192, 'art/icons/icon-192.png');
await shoot(icon(512, 0.8), 512, 512, 'art/icons/icon-512.png');
await shoot(icon(512, 0.64), 512, 512, 'art/icons/icon-maskable-512.png'); // inside the safe circle when cropped
for (const [name, svg] of Object.entries(care)) await shoot(bare(svg, 96), 96, 96, 'art/care/' + name + '.png', true);
await shoot(card, 1200, 630, 'art/social-card.png');
await browser.close();
console.log('drew the mark, 5 icons, the social card, 3 care marks and 9 habitat stills');
