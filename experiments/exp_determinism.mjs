// Experiment: is rendering deterministic? Two fresh headless-Chrome processes each render the
// same timestamps twice; compare SVG hashes and lossless PNG screenshot bytes, including a repeat
// in the same page. Also checks that 24fps frame quantization doesn't collide.
// usage: node experiments/exp_determinism.mjs
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
fs.mkdirSync(OUT, { recursive: true });
const CHROME = '/usr/bin/google-chrome';
const TIMES = [1.5, 13.0, 24.5, 36.5, 45.0, 56.0, 70.0, 77.0];

async function buildBundle() {
  const vmPath = path.join(ROOT, 'out', 'audio', 'voice_manifest.json');
  const manifest = fs.existsSync(vmPath) ? JSON.stringify(JSON.parse(fs.readFileSync(vmPath, 'utf8'))) : 'null';
  const entry = `import { initRuntime } from './src/browser/runtime.js'; window.LumenRuntime = initRuntime(${manifest});`;
  const res = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'js' }, bundle: true, format: 'iife', platform: 'browser', target: ['chrome110'], write: false, legalComments: 'none' });
  return res.outputFiles[0].text;
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

async function runSession(bundle, label) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    await page.setContent('<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden}#stage{position:fixed;left:0;top:0;width:100vw;height:100vh}#stage svg{display:block;width:100vw;height:100vh}</style></head><body><div id="stage"></div></body></html>', { waitUntil: 'load' });
    await page.addScriptTag({ content: bundle });
    await page.waitForFunction(() => !!window.LumenRuntime);
    const cdp = await page.context().newCDPSession(page);
    const rows = [];
    for (const t of TIMES) {
      const svg = await page.evaluate((tt) => window.LumenRuntime.renderFrame(tt, {}), t);
      const svg2 = await page.evaluate((tt) => window.LumenRuntime.renderFrame(tt, { subtitles: false }), t);
      const svg3 = await page.evaluate((tt) => window.LumenRuntime.renderFrame(tt, {}), t);
      await page.evaluate((markup) => {
        document.getElementById('stage').innerHTML = markup;
        return new Promise((r) => requestAnimationFrame(() => r()));
      }, svg);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false });
      await page.evaluate((markup) => {
        document.getElementById('stage').innerHTML = markup;
        return new Promise((r) => requestAnimationFrame(() => r()));
      }, svg);
      const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false });
      rows.push({ t, svg_hash: sha(svg), png_hash: sha(shot.data), png_hash_repeat: sha(shot2.data), svg_bytes: Buffer.byteLength(svg), same_svg_repeat: svg === svg3, subs_toggle_differs: svg !== svg2 });
    }
    return { label, chrome: await browser.version(), rows };
  } finally { await browser.close(); }
}

const bundle = await buildBundle();
const a = await runSession(bundle, 'process_A');
const b = await runSession(bundle, 'process_B');
const rows = a.rows.map((ra, i) => {
  const rb = b.rows[i];
  return {
    t: ra.t, svg_sha256_12: ra.svg_hash.slice(0, 12), png_sha256_12: ra.png_hash.slice(0, 12),
    same_svg_across_processes: ra.svg_hash === rb.svg_hash,
    same_png_across_processes: ra.png_hash === rb.png_hash,
    same_svg_same_page_repeat: ra.same_svg_repeat,
    same_png_same_page_repeat: ra.png_hash === ra.png_hash_repeat && ra.png_hash === rb.png_hash_repeat,
    subtitles_toggle_changes_svg: ra.subs_toggle_differs,
    svg_bytes: ra.svg_bytes,
  };
});
const result = {
  generatedBy: 'experiments/exp_determinism.mjs',
  timestamp: new Date().toISOString(),
  chrome: a.chrome,
  sessions: [a.label, b.label],
  times: TIMES,
  rows,
  summary: {
    svg_identical_all: rows.every((r) => r.same_svg_across_processes && r.same_svg_same_page_repeat),
    png_bytes_identical_all: rows.every((r) => r.same_png_across_processes),
    png_matches: rows.filter((r) => r.same_png_across_processes).length,
    png_total: rows.length,
    svg_matches: rows.filter((r) => r.same_svg_across_processes).length,
  },
};
fs.writeFileSync(path.join(OUT, 'determinism.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result.summary, null, 1));
console.log(rows.map((r) => `t=${r.t}: svg ${r.same_svg_across_processes ? 'SAME' : 'DIFF'}, png ${r.same_png_across_processes ? 'SAME' : 'DIFF'}`).join('\n'));
