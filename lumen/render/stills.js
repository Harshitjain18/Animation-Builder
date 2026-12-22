// QA stills: render any absolute time of a project to PNG via headless Chrome.
// The SVG markup is produced in Node by the pure composer; Chrome only rasterises it
// (so fonts match the rendered film).
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { renderFrameHtml } from '../core/compose.js';

const CHROME = process.env.LUMEN_CHROME || '/usr/bin/google-chrome';

export async function renderStills(state, opts = {}) {
  const times = (opts.times || []).map(Number).filter(Number.isFinite);
  if (!times.length) return [];
  const outDir = path.resolve(opts.dir || state.paths.stillsDir);
  fs.mkdirSync(outDir, { recursive: true });
  const W = state.tl.meta.width;
  const H = state.tl.meta.height;
  const scale = Number(opts.scale || 1) || 1;
  const name = opts.name || 'still';
  const subs = opts.subtitles !== false;
  const vw = Math.round(W * scale), vh = Math.round(H * scale);
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars', '--allow-file-access-from-files'],
  });
  const files = [];
  try {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    for (const raw of times) {
      const tc = Math.max(0, Math.min(state.tl.duration - 0.001, raw));
      const html = renderFrameHtml(tc, state.tl, state.registry, { subtitles: subs, style: state.style });
      await page.setContent(html, { waitUntil: 'load' });
      await page.addStyleTag({ content: `svg{width:${vw}px !important;height:${vh}px !important}` });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const file = path.join(outDir, `${name}_${tc.toFixed(2).padStart(5, '0')}.png`);
      await page.screenshot({ path: file, type: 'png' });
      files.push(file);
    }
  } finally {
    await browser.close();
  }
  return files;
}
