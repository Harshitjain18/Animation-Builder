// Render the film: headless Chrome draws each SVG frame, CDP captures it, ffmpeg encodes.
// usage:
//   node tools/render.js                      # full film -> out/the_last_light_video.mp4 (video only)
//   node tools/render.js --from 41 --to 51.5 --out out/test.mp4 --scale 0.5 --workers 2
//   node tools/render.js --mux                # also mux mastered audio -> out/the_last_light.mp4
import fs from 'fs';
import path from 'path';
import { spawn, spawnSync } from 'child_process';
import { chromium } from 'playwright-core';
import * as esbuild from 'esbuild';
import { ROOT, loadTimeline } from './timeline.js';

const CHROME = '/usr/bin/google-chrome';
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const has = (name) => argv.includes('--' + name);

function parseTimeArg(v, def) {
  if (v === undefined) return def;
  if (v === true) return Infinity;
  return parseFloat(v);
}

// ---------------------------------------------------------------- shared config
function config() {
  const tl = loadTimeline();
  const fps = parseInt(arg('fps', String(tl.meta.fps)), 10) || tl.meta.fps;
  const from = parseTimeArg(arg('from', undefined), 0);
  const to = Math.min(parseTimeArg(arg('to', undefined), Infinity), tl.duration);
  const scale = parseFloat(arg('scale', '1')) || 1;
  const format = String(arg('format', 'jpeg'));
  const quality = parseInt(arg('quality', '95'), 10);
  const workers = Math.max(1, parseInt(arg('workers', '3'), 10));
  const dir = path.resolve(ROOT, String(arg('frames', 'out/frames')));
  const out = path.resolve(ROOT, String(arg('out', 'out/the_last_light_video.mp4')));
  const crf = parseInt(arg('crf', '15'), 10);
  const preset = String(arg('preset', 'slow'));
  const subs = !has('nosubs');
  const startFrame = Math.round(from * fps);
  const endFrame = Math.round(to * fps); // exclusive
  return { tl, fps, from, to, scale, format, quality, workers, dir, out, crf, preset, subs, startFrame, endFrame };
}

// ---------------------------------------------------------------- bundle runtime
async function buildRuntimeBundle() {
  const dist = path.join(ROOT, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  const vmPath = path.join(ROOT, 'out', 'audio', 'voice_manifest.json');
  const manifest = fs.existsSync(vmPath) ? JSON.stringify(JSON.parse(fs.readFileSync(vmPath, 'utf8'))) : 'null';
  const entry = `
    import { initRuntime } from './src/browser/runtime.js';
    const rt = initRuntime(${manifest});
    window.LumenRuntime = rt;
  `;
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: ROOT, loader: 'js', sourcefile: 'lumen-render-entry.js' },
    bundle: true, format: 'iife', platform: 'browser', target: ['chrome120'],
    write: false, minify: false, legalComments: 'none',
  });
  return result.outputFiles[0].text;
}

// ---------------------------------------------------------------- worker
async function runWorker(cfg, start, end, bundle) {
  const W = 1920, H = 1080;
  const vw = Math.round(W * cfg.scale), vh = Math.round(H * cfg.scale);
  const browser = await chromium.launch({
    executablePath: CHROME, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;background:#000;overflow:hidden}
      #stage{position:fixed;left:0;top:0;width:100vw;height:100vh}
      #stage svg{display:block;width:100vw;height:100vh}
    </style></head><body><div id="stage"></div></body></html>`, { waitUntil: 'load' });
    await page.addScriptTag({ content: bundle });
    const ready = await page.evaluate(() => !!window.LumenRuntime);
    if (!ready) throw new Error('runtime failed to initialise in page');
    const cdp = await page.context().newCDPSession(page);
    const ext = cfg.format === 'png' ? 'png' : 'jpg';
    fs.mkdirSync(cfg.dir, { recursive: true });
    const times = [];
    let t0 = performance.now();
    for (let i = start; i < end; i++) {
      const t = i / cfg.fps;
      const ta = performance.now();
      await page.evaluate(([tt, subs]) => {
        const el = document.getElementById('stage');
        el.innerHTML = window.LumenRuntime.renderFrame(tt, { subtitles: subs });
        return new Promise((r) => requestAnimationFrame(() => r()));
      }, [t, cfg.subs]);
      const shot = await cdp.send('Page.captureScreenshot', cfg.format === 'png'
        ? { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false }
        : { format: 'jpeg', quality: cfg.quality, optimizeForSpeed: true, captureBeyondViewport: false });
      const buf = Buffer.from(shot.data, 'base64');
      const file = path.join(cfg.dir, `f_${String(i).padStart(6, '0')}.${ext}`);
      fs.writeFileSync(file, buf);
      times.push(performance.now() - ta);
      if ((i - start) % 24 === 0 && process.send) process.send({ type: 'progress', start, i, done: i - start + 1, ms: times.at(-1), bytes: buf.length });
    }
    const stats = {
      start, end, frames: end - start,
      wall_ms: performance.now() - t0,
      avg_ms_per_frame: times.reduce((a, b) => a + b, 0) / Math.max(1, times.length),
      p50_ms: times.sort((a, b) => a - b)[Math.floor(times.length * 0.5)] || 0,
      p95_ms: times[Math.floor(times.length * 0.95)] || 0,
    };
    if (process.send) process.send({ type: 'done', stats });
    else return stats;
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------- parent
async function main() {
  const cfg = config();
  if (has('worker')) {
    // internal: node tools/render.js --worker <start> <end> ...
    const start = parseInt(arg('startFrame', '0'), 10);
    const end = parseInt(arg('endFrame', '0'), 10);
    const bundle = await buildRuntimeBundle();
    process.on('message', () => {});
    await runWorker(cfg, start, end, bundle);
    await new Promise((r) => setTimeout(r, 60));
    process.exit(0);
    return;
  }
  const tStart = Date.now();
  const total = cfg.endFrame - cfg.startFrame;
  if (total <= 0) throw new Error('empty frame range');
  // clean frame dir of matching files
  fs.mkdirSync(cfg.dir, { recursive: true });
  const ext = cfg.format === 'png' ? 'png' : 'jpg';
  for (const f of fs.readdirSync(cfg.dir)) {
    if (/^f_\d+\.(jpg|png)$/.test(f)) fs.unlinkSync(path.join(cfg.dir, f));
  }
  console.log(`[render] ${total} frames (${cfg.startFrame}..${cfg.endFrame - 1}) @ ${cfg.fps}fps, ${Math.round(1920 * cfg.scale)}x${Math.round(1080 * cfg.scale)}, ${cfg.format}${cfg.format === 'jpeg' ? ' q' + cfg.quality : ''}, ${cfg.workers} worker(s)`);
  const bundle = await buildRuntimeBundle();
  const nW = Math.min(cfg.workers, total);
  const per = Math.ceil(total / nW);
  const chunks = [];
  for (let w = 0; w < nW; w++) {
    const a = cfg.startFrame + w * per;
    const b = Math.min(cfg.endFrame, a + per);
    if (b > a) chunks.push([a, b]);
  }
  let doneFrames = 0;
  const workerDone = new Map();
  const workerStats = [];
  const spawnWorker = (a, b) => new Promise((resolve, reject) => {
    const args = [process.argv[1], '--worker', '--startFrame', String(a), '--endFrame', String(b),
      '--fps', String(cfg.fps), '--scale', String(cfg.scale), '--format', cfg.format, '--quality', String(cfg.quality),
      '--frames', cfg.dir, ...(cfg.subs ? [] : ['--nosubs']), '--from', String(cfg.from), '--to', String(cfg.to)];
    const cp = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    cp.on('message', (m) => {
      if (m.type === 'progress') {
        workerDone.set(a, Math.max(workerDone.get(a) || 0, m.done || 1));
        doneFrames = Math.min(total, [...workerDone.values()].reduce((x, y) => x + y, 0));
        if ((doneFrames % 96) < 24 || doneFrames === 1) {
          const el = (Date.now() - tStart) / 1000;
          const est = (el / doneFrames) * (total - doneFrames);
          console.log(`[render] frame ${doneFrames}/${total} (${(100 * doneFrames / total).toFixed(1)}%) elapsed ${el.toFixed(0)}s eta ${est.toFixed(0)}s last ${m.ms.toFixed(0)}ms ${(m.bytes / 1024).toFixed(0)}KB`);
        }
      } else if (m.type === 'done') {
        workerStats.push(m.stats);
      }
    });
    cp.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`worker exited ${code}`)));
    cp.on('error', reject);
  });
  await Promise.all(chunks.map(([a, b]) => spawnWorker(a, b)));
  const renderSec = (Date.now() - tStart) / 1000;
  const count = fs.readdirSync(cfg.dir).filter((f) => new RegExp(`^f_\\d+\\.${ext}$`).test(f)).length;
  if (count !== total) throw new Error(`frame count mismatch: expected ${total}, found ${count}`);
  console.log(`[render] captured ${count} frames in ${renderSec.toFixed(1)}s (${(total / renderSec).toFixed(1)} fps effective)`);

  // encode video
  const audioPath = path.resolve(ROOT, String(arg('audio', 'out/audio/the_last_light_master.wav')));
  const fullRange = cfg.startFrame === 0 && Math.abs(cfg.endFrame / cfg.fps - cfg.tl.duration) < 0.02;
  const mux = has('mux') || has('audio-out');
  const outPath = mux ? path.resolve(ROOT, String(arg('audio-out', 'out/the_last_light.mp4'))) : cfg.out;
  const ffArgs = ['-hide_banner', '-y', '-framerate', String(cfg.fps), '-start_number', String(cfg.startFrame), '-i', path.join(cfg.dir, `f_%06d.${ext}`)];
  const useAudio = (mux || has('audio')) && fs.existsSync(audioPath);
  if (useAudio) {
    ffArgs.push('-ss', String(cfg.from), '-t', String(cfg.to - cfg.from), '-i', audioPath);
  }
  ffArgs.push('-c:v', 'libx264', '-preset', cfg.preset, '-crf', String(cfg.crf), '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-g', String(cfg.fps * 2), '-bf', '2');
  if (useAudio) {
    ffArgs.push('-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2', '-shortest');
  }
  ffArgs.push('-movflags', '+faststart', outPath);
  console.log('[render] encoding:', 'ffmpeg', ffArgs.join(' '));
  const enc = spawnSync('ffmpeg', ffArgs, { stdio: 'inherit' });
  if (enc.status !== 0) throw new Error('ffmpeg encode failed');
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,nb_frames', '-of', 'json', outPath], { encoding: 'utf8' });
  let info = {};
  try { info = JSON.parse(probe.stdout); } catch {}
  const stats = {
    generatedBy: 'tools/render.js',
    timestamp: new Date().toISOString(),
    frames: total, fps: cfg.fps, from: cfg.from, to: cfg.to, scale: cfg.scale,
    format: cfg.format, quality: cfg.format === 'jpeg' ? cfg.quality : null,
    workers: nW, subtitles_burned_in: cfg.subs,
    capture_seconds: Number(renderSec.toFixed(2)),
    effective_fps: Number((total / renderSec).toFixed(2)),
    workers_stats: workerStats,
    output: path.relative(ROOT, outPath),
    encode: { codec: 'libx264', crf: cfg.crf, preset: cfg.preset, audio: useAudio ? { codec: 'aac', bitrate: '320k' } : null },
    ffprobe: info,
  };
  const statsName = has('stats') ? String(arg('stats')) : (fullRange ? 'render_final.json' : 'render_last.json');
  fs.mkdirSync(path.join(ROOT, 'out', 'reports'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'out', 'reports', statsName), JSON.stringify(stats, null, 1));
  console.log(`[render] wrote ${path.relative(ROOT, outPath)} in ${((Date.now() - tStart) / 1000).toFixed(1)}s total`);
  if (has('clean')) {
    for (const f of fs.readdirSync(cfg.dir)) if (/^f_\d+\.(jpg|png)$/.test(f)) fs.unlinkSync(path.join(cfg.dir, f));
    console.log('[render] cleaned frame directory');
  }
}

main().catch((e) => { console.error('[render] ERROR', e); process.exit(1); });
