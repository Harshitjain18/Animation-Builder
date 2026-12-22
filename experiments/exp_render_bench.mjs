// Experiment: where does frame cost go? Measures, in headless Chrome on this machine:
//   A. per-shot cost: SVG generation in JS, DOM insert + rAF, CDP screenshot capture, bytes
//   B. capture format: JPEG q95/q80/q60, PNG optimizeForSpeed, PNG default
//   C. SVG effects ablation on the heaviest shots: full vs no filters vs no blend modes vs both vs flat
// usage: node experiments/exp_render_bench.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
fs.mkdirSync(OUT, { recursive: true });
const CHROME = '/usr/bin/google-chrome';

async function buildBundle() {
  const vmPath = path.join(ROOT, 'out', 'audio', 'voice_manifest.json');
  const manifest = fs.existsSync(vmPath) ? JSON.stringify(JSON.parse(fs.readFileSync(vmPath, 'utf8'))) : 'null';
  const entry = `import { initRuntime } from './src/browser/runtime.js'; window.LumenRuntime = initRuntime(${manifest});`;
  const res = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'js' }, bundle: true, format: 'iife', platform: 'browser', target: ['chrome110'], write: false, legalComments: 'none' });
  return res.outputFiles[0].text;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const r1 = (v) => Math.round(v * 10) / 10;

const bundle = await buildBundle();
const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden}#stage{position:fixed;left:0;top:0;width:100vw;height:100vh}#stage svg{display:block;width:100vw;height:100vh}</style></head><body><div id="stage"></div></body></html>`, { waitUntil: 'load' });
await page.addScriptTag({ content: bundle });
await page.waitForFunction(() => !!window.LumenRuntime);
const cdp = await page.context().newCDPSession(page);

async function putSvg(svg) {
  await page.evaluate((markup) => {
    document.getElementById('stage').innerHTML = markup;
    return new Promise((r) => requestAnimationFrame(() => r()));
  }, svg);
}
async function capture(opt = { format: 'jpeg', quality: 95, optimizeForSpeed: true, captureBeyondViewport: false }) {
  const t0 = performance.now();
  const shot = await cdp.send('Page.captureScreenshot', opt);
  const ms = performance.now() - t0;
  return { ms, bytes: Buffer.from(shot.data, 'base64').length };
}
async function timedRender(t, opt = {}, capOpt = { format: 'jpeg', quality: 95, optimizeForSpeed: true, captureBeyondViewport: false }) {
  const a = performance.now();
  const svg = await page.evaluate(([tt, oo]) => window.LumenRuntime.renderFrame(tt, oo), [t, opt]);
  const b = performance.now();
  await page.evaluate((markup) => {
    document.getElementById('stage').innerHTML = markup;
    return new Promise((r) => requestAnimationFrame(() => r()));
  }, svg);
  const c = performance.now();
  const cap = await capture(capOpt);
  return { gen_ms: b - a, dom_raf_ms: c - b, capture_ms: cap.ms, total_ms: performance.now() - a, bytes: cap.bytes, svg_bytes: Buffer.byteLength(svg) };
}

// ---------------------------------------------------------------- A. per-shot cost
const TIMES = [
  ['stormWide', 3.0], ['lampRoomTalk', 13.0], ['lampRoomLuma', 24.5], ['galleryAction', 36.5],
  ['skyReveal', 45.0], ['whaleEncounter', 56.0], ['dawnFinale', 70.0], ['dawnFinale/endcard', 77.0],
];
const perShot = [];
for (const [name, t] of TIMES) {
  await timedRender(t); // warm-up (fonts, defs, JS JIT)
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await timedRender(t + i * 0.0417));
  perShot.push({
    name, t,
    n: runs.length,
    gen_ms: r1(median(runs.map((r) => r.gen_ms))),
    dom_raf_ms: r1(median(runs.map((r) => r.dom_raf_ms))),
    capture_ms: r1(median(runs.map((r) => r.capture_ms))),
    total_ms_median: r1(median(runs.map((r) => r.total_ms))),
    total_ms_mean: r1(mean(runs.map((r) => r.total_ms))),
    jpeg_kb: r1(median(runs.map((r) => r.bytes)) / 1024),
    svg_kb: r1(median(runs.map((r) => r.svg_bytes)) / 1024),
  });
}

// ---------------------------------------------------------------- B. capture formats
const FORMATS = [
  ['jpeg_q95', { format: 'jpeg', quality: 95, optimizeForSpeed: true, captureBeyondViewport: false }],
  ['jpeg_q80', { format: 'jpeg', quality: 80, optimizeForSpeed: true, captureBeyondViewport: false }],
  ['jpeg_q60', { format: 'jpeg', quality: 60, optimizeForSpeed: true, captureBeyondViewport: false }],
  ['png_speed', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false }],
  ['png_default', { format: 'png', optimizeForSpeed: false, captureBeyondViewport: false }],
];
const formatTimes = [13.0, 45.0, 56.0, 70.0];
const formats = [];
for (const [fname, opt] of FORMATS) {
  const rows = [];
  for (const t of formatTimes) {
    await timedRender(t, {}, opt); // warm
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push(await timedRender(t + i * 0.0417, {}, opt));
    rows.push({ t, ms: r1(median(runs.map((r) => r.total_ms))), capture_ms: r1(median(runs.map((r) => r.capture_ms))), kb: r1(median(runs.map((r) => r.bytes)) / 1024) });
  }
  formats.push({ format: fname, mean_total_ms: r1(mean(rows.map((r) => r.ms))), mean_capture_ms: r1(mean(rows.map((r) => r.capture_ms))), mean_kb: r1(mean(rows.map((r) => r.kb))), per_time: rows });
}

// ---------------------------------------------------------------- C. SVG effects ablation
function stripFilters(svg) {
  return svg.replace(/\sfilter="url\(#[^)]+\)"/g, '').replace(/filter\s*:\s*[^;"]+;?/g, '').replace(/\sstyle=""/g, '');
}
function stripBlends(svg) {
  return svg.replace(/mix-blend-mode\s*:\s*[a-z-]+;?/g, '').replace(/\sstyle=""/g, '');
}
const ABL_TIMES = [['skyReveal', 45.0], ['whaleEncounter', 56.0], ['dawnFinale', 70.0]];
const ablations = [];
for (const [name, t] of ABL_TIMES) {
  const fullSvg = await page.evaluate((tt) => window.LumenRuntime.renderFrame(tt, {}), t);
  const variants = {
    full: fullSvg,
    no_filters: stripFilters(fullSvg),
    no_blends: stripBlends(fullSvg),
    no_fx: stripBlends(stripFilters(fullSvg)),
    flat: '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#0b1a33"/></svg>',
  };
  const row = { name, t, variants: {} };
  for (const [vname, svg] of Object.entries(variants)) {
    await putSvg(svg);
    await capture();
    const runs = [];
    for (let i = 0; i < 4; i++) {
      await putSvg(svg);
      runs.push(await capture());
    }
    row.variants[vname] = {
      capture_ms: r1(median(runs.map((r) => r.ms))),
      jpeg_kb: r1(median(runs.map((r) => r.bytes)) / 1024),
      svg_kb: r1(Buffer.byteLength(svg) / 1024),
      filter_refs: (svg.match(/\bfilter="url\(#/g) || []).length,
      blend_uses: (svg.match(/mix-blend-mode:/g) || []).length,
    };
  }
  const base = row.variants.full.capture_ms;
  for (const v of Object.values(row.variants)) v.delta_pct_vs_full = Math.round(((v.capture_ms - base) / base) * 1000) / 10;
  ablations.push(row);
}

const result = {
  generatedBy: 'experiments/exp_render_bench.mjs',
  timestamp: new Date().toISOString(),
  environment: {
    chrome: (await browser.version()),
    viewport: '1920x1080 @1x', headless: true, capture: 'CDP Page.captureScreenshot', source: await page.evaluate(() => navigator.userAgent),
  },
  per_shot: perShot,
  formats,
  ablation: ablations,
};
fs.writeFileSync(path.join(OUT, 'render_bench.json'), JSON.stringify(result, null, 1));
await browser.close();

console.log('PER SHOT (ms, median of 5; JPEG q95)');
for (const r of perShot) console.log(`  ${r.name.padEnd(20)} gen ${String(r.gen_ms).padStart(5)}  dom+rAF ${String(r.dom_raf_ms).padStart(5)}  capture ${String(r.capture_ms).padStart(6)}  total ${String(r.total_ms_median).padStart(6)}  ${r.jpeg_kb}KB jpeg / ${r.svg_kb}KB svg`);
console.log('FORMATS (mean of 4 timestamps x 3)');
for (const f of formats) console.log(`  ${f.format.padEnd(12)} total ${String(f.mean_total_ms).padStart(6)}ms capture ${String(f.mean_capture_ms).padStart(6)}ms  ${f.mean_kb}KB`);
console.log('ABLATION (capture ms, JPEG q95)');
for (const a of ablations) console.log(' ', a.name, Object.fromEntries(Object.entries(a.variants).map(([k, v]) => [k, `${v.capture_ms}ms(${v.delta_pct_vs_full >= 0 ? '+' : ''}${v.delta_pct_vs_full}%)`])));
