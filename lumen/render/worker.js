// Render worker: one headless Chrome page per process. Receives frame indices from the
// parent scheduler over IPC, renders the SVG frame, captures it, and returns the JPEG/PNG
// buffer (sink=ipc, streamed straight into ffmpeg) or writes it to disk (sink=file).
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { loadProject } from '../core/project.js';
import { buildRuntimeBundle } from './bundle.js';

const CHROME = process.env.LUMEN_CHROME || '/usr/bin/google-chrome';

function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      a[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    }
  }
  return a;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const fps = Number(args.fps);
  const scale = Number(args.scale || 1);
  const format = args.format === 'png' ? 'png' : 'jpeg';
  const quality = parseInt(args.quality || '95', 10);
  const subs = args.subs !== '0';
  const sink = args.sink === 'file' ? 'file' : 'ipc';
  const dir = args.frames ? path.resolve(String(args.frames)) : null;

  const state = await loadProject(args.project, { outDir: args.outroot });
  const W = state.tl.meta.width;
  const H = state.tl.meta.height;
  const vw = Math.round(W * scale);
  const vh = Math.round(H * scale);
  const bundle = await buildRuntimeBundle(state);
  if (sink === 'file') fs.mkdirSync(dir, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--hide-scrollbars',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  let exiting = false;
  const shutdown = async (code = 0) => {
    if (exiting) return;
    exiting = true;
    try { await browser.close(); } catch {}
    process.exit(code);
  };
  try {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;background:#000;overflow:hidden}
      #stage{position:fixed;left:0;top:0;width:100vw;height:100vh}
      #stage svg{display:block;width:100vw;height:100vh}
    </style></head><body><div id="stage"></div></body></html>`, { waitUntil: 'load' });
    await page.addScriptTag({ content: bundle });
    const ready = await page.evaluate(() => !!(window.LumenRuntime && window.LumenRuntime.renderFrame));
    if (!ready) throw new Error('runtime failed to initialise in page');
    const cdp = await page.context().newCDPSession(page);
    const ext = format === 'png' ? 'png' : 'jpg';
    const times = [];
    let tStart = 0;

    const renderFrameAt = async (i) => {
      const ta = performance.now();
      const t = i / fps;
      await page.evaluate(([tt, s]) => {
        const el = document.getElementById('stage');
        el.innerHTML = window.LumenRuntime.renderFrame(tt, { subtitles: s });
        return new Promise((r) => requestAnimationFrame(() => r()));
      }, [t, subs]);
      const shot = await cdp.send('Page.captureScreenshot', format === 'png'
        ? { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false }
        : { format: 'jpeg', quality, optimizeForSpeed: true, captureBeyondViewport: false });
      const buf = Buffer.from(shot.data, 'base64');
      if (sink === 'file') {
        fs.writeFileSync(path.join(dir, `f_${String(i).padStart(6, '0')}.${ext}`), buf);
      }
      const ms = performance.now() - ta;
      times.push(ms);
      return { ms, bytes: buf.length, data: sink === 'ipc' ? buf : undefined };
    };

    process.on('message', async (msg) => {
      if (!msg || exiting) return;
      if (msg.type === 'frame') {
        try {
          if (!tStart) tStart = performance.now();
          const r = await renderFrameAt(msg.i);
          process.send({ type: 'frameDone', i: msg.i, ms: r.ms, bytes: r.bytes, data: r.data });
        } catch (err) {
          process.send({ type: 'error', message: String(err && err.stack || err) });
          shutdown(1);
        }
      } else if (msg.type === 'stop') {
        const sorted = times.slice().sort((a, b) => a - b);
        const stats = {
          frames: times.length,
          wall_ms: tStart ? performance.now() - tStart : 0,
          avg_ms_per_frame: times.reduce((a, b) => a + b, 0) / Math.max(1, times.length),
          p50_ms: sorted[Math.floor(sorted.length * 0.5)] || 0,
          p95_ms: sorted[Math.floor(sorted.length * 0.95)] || 0,
        };
        process.send({ type: 'bye', stats }, () => { shutdown(0); });
      }
    });
    process.send({ type: 'ready' });
  } catch (err) {
    if (process.send) process.send({ type: 'error', message: String(err && err.stack || err) });
    await shutdown(1);
  }
}

main().catch((e) => {
  try { if (process.send) process.send({ type: 'error', message: String(e && e.stack || e) }); } catch {}
  console.error('[worker] fatal', e);
  process.exit(1);
});
