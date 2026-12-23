// Fast frame lab: render selected story frames through the real pack composer and
// measure SVG size, build time and headless-Chrome capture time per frame.
// usage: node tools/craft_lab.js <project> [--tag=baseline] [--preset=core|all]
//          [--only=op_close,vow_two] [--times=1.65,12.9] [--scale=1] [--subs=0]
// Output: out/craft_lab/<tag>/<project>/*.png + metrics.json (gitignored scratch).
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import { chromium } from 'playwright-core';
import { loadProject } from '../lumen/core/project.js';
import { renderFrame, shotAt } from '../lumen/core/compose.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.LUMEN_CHROME || '/usr/bin/google-chrome';

// Named picks: absolute time, or { shot, at } where at = fraction of shot duration.
const PICKS = {
  paper_lanterns_ep1: [
    { id: 'title', t: 1.65 },
    { id: 'op_wide', shot: 'op_wide', at: 0.55 },
    { id: 'op_close', shot: 'op_close', at: 0.55 },
    { id: 'op_run', shot: 'op_run', at: 0.62 },
    { id: 'op_two', shot: 'op_two', at: 0.55 },
    { id: 'sh_wide', shot: 'sh_wide', at: 0.55 },
    { id: 'sh_hina', shot: 'sh_hina', at: 0.55 },
    { id: 'sh_sora', shot: 'sh_sora', at: 0.55 },
    { id: 'sh_bow', shot: 'sh_bow', at: 0.6 },
    { id: 'sh_two', shot: 'sh_two', at: 0.55 },
    { id: 'sh_insert', shot: 'sh_insert', at: 0.5 },
    { id: 'sh_close', shot: 'sh_close', at: 0.55 },
    { id: 'sh_medium', shot: 'sh_medium', at: 0.55 },
    { id: 'sh_action', shot: 'sh_action', at: 0.62 },
    { id: 'sh_wide2', shot: 'sh_wide2', at: 0.55 },
    { id: 'vow_two', shot: 'vow_two', at: 0.5 },
    { id: 'vow_wide', shot: 'vow_wide', at: 0.55 },
    { id: 'int_wide', shot: 'int_wide', at: 0.55 },
    { id: 'int_insert', shot: 'int_insert', at: 0.55 },
    { id: 'plat_wide', shot: 'plat_wide', at: 0.6 },
    { id: 'plat_close', shot: 'plat_close', at: 0.55 },
    { id: 'plat_two', shot: 'plat_two', at: 0.55 },
    { id: 'train_wide', shot: 'train_wide', at: 0.55 },
    { id: 'train_two', shot: 'train_two', at: 0.55 },
    { id: 'sea_wide', shot: 'sea_wide', at: 0.55 },
    { id: 'sea_close', shot: 'sea_close', at: 0.55 },
    { id: 'dawn_insert', shot: 'dawn_insert', at: 0.55 },
    { id: 'dawn_medium', shot: 'dawn_medium', at: 0.55 },
    { id: 'dawn_two', shot: 'dawn_two', at: 0.55 },
    { id: 'dawn_wide', shot: 'dawn_wide', at: 0.55 },
    { id: 'road_action', shot: 'road_action', at: 0.62 },
    { id: 'road_medium', shot: 'road_medium', at: 0.55 },
    { id: 'road_close', shot: 'road_close', at: 0.55 },
    { id: 'road_two', shot: 'road_two', at: 0.55 },
    { id: 'ed_wide', shot: 'ed_wide', at: 0.55 },
    { id: 'ed_close', shot: 'ed_close', at: 0.55 },
    { id: 'ed_two', shot: 'ed_two', at: 0.55 },
    { id: 'prev_wide', shot: 'prev_wide', at: 0.55 },
    { id: 'prev_insert', shot: 'prev_insert', at: 0.55 },
    { id: 'end_card', shot: 'end_card_card', at: 0.5 },
  ],
  afterglow: [
    { id: 's_open', shot: 's_open', at: 0.55 },
    { id: 's_wait', shot: 's_wait', at: 0.55 },
    { id: 's_run', shot: 's_run', at: 0.62 },
    { id: 's_letter', shot: 's_letter', at: 0.55 },
    { id: 's_answer', shot: 's_answer', at: 0.55 },
    { id: 's_two', shot: 's_two', at: 0.55 },
    { id: 's_card', shot: 's_card', at: 0.55 },
  ],
};

// Small working set for quick iteration (one or two frames per look/light setup).
const CORE = {
  paper_lanterns_ep1: ['title', 'op_close', 'op_two', 'sh_wide', 'sh_hina', 'sh_insert', 'vow_two', 'plat_wide', 'train_two', 'sea_wide', 'dawn_medium', 'dawn_two', 'road_medium', 'prev_wide', 'prev_insert', 'end_card'],
  afterglow: ['s_open', 's_wait', 's_run', 's_letter', 's_answer', 's_two', 's_card'],
};

function arg(name, dflt) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : dflt;
}
const flag = (name) => process.argv.includes(`--${name}`);

function shotById(tl, id) {
  for (const sc of tl.scenes) for (const sh of sc.shots) if (sh.id === id) return { scene: sc, shot: sh };
  return null;
}

function resolvePicks(project, tl, preset) {
  const picks = PICKS[project] || [];
  const only = arg('only', '');
  let list = picks;
  if (preset === 'core') {
    const ids = CORE[project] || [];
    list = picks.filter((p) => ids.includes(p.id));
  } else if (only) {
    const ids = only.split(',').map((s) => s.trim()).filter(Boolean);
    list = picks.filter((p) => ids.includes(p.id));
  }
  let out = [];
  for (const p of list) {
    if (p.t !== undefined) { out.push({ id: p.id, t: p.t }); continue; }
    const found = shotById(tl, p.shot);
    if (!found) continue;
    const t = found.shot.start + Math.max(0, Math.min(0.999, p.at)) * found.shot.duration;
    out.push({ id: p.id, t });
  }
  const times = arg('times', '');
  if (times) {
    out = times.split(',').map((s) => Number(s.trim())).filter(Number.isFinite)
      .map((t, i) => ({ id: `t${i}_${t.toFixed(2)}`, t }));
  }
  return out;
}

function countElements(svg) {
  return (svg.match(/<(path|ellipse|circle|rect|line|polygon|polyline|text|g|image|use)\b/g) || []).length;
}
function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
}

async function run() {
  const project = process.argv[2];
  if (!project || project.startsWith('--')) {
    console.error('usage: node tools/craft_lab.js <project> [--tag=name] [--preset=core|all] [--only=id,id] [--times=a,b] [--scale=1] [--subs=0]');
    process.exit(2);
  }
  const tag = arg('tag', 'baseline');
  const preset = arg('preset', 'core');
  const scale = Number(arg('scale', '1')) || 1;
  const subs = arg('subs', '0') !== '0';
  const outRoot = path.resolve(ROOT, arg('out', 'out/craft_lab'), tag, project);
  fs.mkdirSync(outRoot, { recursive: true });

  const state = await loadProject(project, { attachVoiceManifest: true });
  const tl = state.tl;
  const picks = resolvePicks(project, tl, preset);
  const W = tl.meta.width, H = tl.meta.height;
  const vw = Math.round(W * scale), vh = Math.round(H * scale);

  const browser = await chromium.launch({
    executablePath: CHROME, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars', '--allow-file-access-from-files'],
  });
  const frames = [];
  try {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    for (const p of picks) {
      const tc = Math.max(0, Math.min(tl.duration - 0.001, p.t));
      const t0 = performance.now();
      const svg = renderFrame(tc, tl, state.registry, { subtitles: subs, style: state.style });
      const buildMs = performance.now() - t0;
      const { scene, shot } = shotAt(tl, tc);
      const art = shot.art || {};
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden}svg{display:block;width:${vw}px;height:${vh}px}</style></head><body>${svg}</body></html>`;
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const file = path.join(outRoot, `${p.id}.png`);
      const c0 = performance.now();
      await page.screenshot({ path: file, type: 'png' });
      const captureMs = performance.now() - c0;
      const defsMatch = /<defs>([\s\S]*?)<\/defs>/.exec(svg);
      frames.push({
        id: p.id, time: +tc.toFixed(3), shot: shot.id, scene: scene.id,
        setting: scene.setting, timeOfDay: scene.time, weather: scene.weather,
        framing: art.framing || 'medium', focus: art.focus || null,
        svgBytes: svg.length, defsBytes: defsMatch ? defsMatch[1].length : 0,
        elements: countElements(svg), buildMs: +buildMs.toFixed(2), captureMs: +captureMs.toFixed(1),
        pngBytes: fs.statSync(file).size, svgHash: sha256(svg),
      });
      console.log(`${p.id.padEnd(12)} t=${tc.toFixed(2).padStart(6)} svg=${String(svg.length).padStart(6)}B el=${String(frames[frames.length - 1].elements).padStart(4)} build=${buildMs.toFixed(1)}ms cap=${captureMs.toFixed(0)}ms`);
    }
  } finally {
    await browser.close();
  }
  const metrics = {
    generatedBy: 'tools/craft_lab.js',
    timestamp: new Date().toISOString(),
    project, tag, preset, scale, subtitles: subs,
    gitHead: fs.existsSync(path.join(ROOT, '.git', 'HEAD')) ? fs.readFileSync(path.join(ROOT, '.git', 'HEAD'), 'utf8').trim() : null,
    frames,
    summary: {
      frames: frames.length,
      maxSvgBytes: Math.max(...frames.map((f) => f.svgBytes)),
      totalSvgBytes: frames.reduce((a, f) => a + f.svgBytes, 0),
      avgBuildMs: +(frames.reduce((a, f) => a + f.buildMs, 0) / frames.length).toFixed(2),
      avgCaptureMs: +(frames.reduce((a, f) => a + f.captureMs, 0) / frames.length).toFixed(1),
    },
  };
  fs.writeFileSync(path.join(outRoot, 'metrics.json'), JSON.stringify(metrics, null, 2) + '\n');
  console.log(`wrote ${path.relative(ROOT, path.join(outRoot, 'metrics.json'))} (${frames.length} frames, max ${metrics.summary.maxSvgBytes} B)`);
}

run().catch((e) => { console.error(e); process.exit(1); });
