// Render QA stills (PNG) at arbitrary absolute film times via headless Chrome.
// usage: node tools/still.js 1.5 7.2 12 ...   [--scale 0.5] [--nosubs] [--name prefix] [--dir out/stills]
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { ROOT, loadTimeline } from './timeline.js';
import { renderFrameHtml } from '../src/film/render.js';

const args = process.argv.slice(2);
const opts = { scale: 1, subs: true, name: 't', dir: 'out/stills' };
const times = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--scale') opts.scale = parseFloat(args[++i]);
  else if (a === '--nosubs') opts.subs = false;
  else if (a === '--name') opts.name = args[++i];
  else if (a === '--dir') opts.dir = args[++i];
  else times.push(parseFloat(a));
}
if (!times.length) { console.error('usage: node tools/still.js <t...> [--scale 0.5] [--nosubs]'); process.exit(1); }

const tl = loadTimeline();
const outDir = path.resolve(ROOT, opts.dir);
fs.mkdirSync(outDir, { recursive: true });
const W = 1920, H = 1080;
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars', '--allow-file-access-from-files'],
});
const vw = Math.round(W * opts.scale), vh = Math.round(H * opts.scale);
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
const files = [];
for (const t of times) {
  const tc = Math.max(0, Math.min(tl.duration - 0.001, t));
  const html = renderFrameHtml(tc, tl, { subtitles: opts.subs });
  await page.setContent(html, { waitUntil: 'load' });
  // force style to fit viewport scale
  await page.addStyleTag({ content: `svg{width:${vw}px !important;height:${vh}px !important}` });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const file = path.join(outDir, `${opts.name}_${tc.toFixed(2).padStart(5, '0')}.png`);
  await page.screenshot({ path: file, type: 'png' });
  files.push(file);
  console.log('wrote', path.relative(ROOT, file));
}
await browser.close();
