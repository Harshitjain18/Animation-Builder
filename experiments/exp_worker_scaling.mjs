// Experiment: worker scaling on the heaviest shot (skyReveal, 41–43s, 48 frames, 1080p JPEG q95).
// Runs tools/render.js end-to-end for 1..4 workers, aggregates capture + per-worker timing,
// and removes the temporary MP4s. Output: out/experiments/worker_scaling.json.
// usage: node experiments/exp_worker_scaling.mjs [--frames 48]
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
fs.mkdirSync(OUT, { recursive: true });
const argv = process.argv.slice(2);
const fi = argv.indexOf('--frames');
const FRAMES = fi >= 0 ? parseInt(argv[fi + 1], 10) : 48;
const FPS = 24;
const FROM = 41;
const TO = FROM + FRAMES / FPS;
const WORKERS = [1, 2, 3, 4];

const rows = [];
for (const w of WORKERS) {
  const statsName = `bench_w${w}.json`;
  const outRel = `out/experiments/bench_w${w}.mp4`;
  const args = ['tools/render.js', '--from', String(FROM), '--to', String(TO), '--nosubs', '--workers', String(w), '--out', outRel, '--stats', statsName];
  console.log(`[worker-bench] ${w} worker(s): ${FRAMES} frames ${FROM}–${TO}s ...`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const wall = (Date.now() - t0) / 1000;
  if (r.status !== 0) {
    console.error(r.stdout.slice(-2000), r.stderr.slice(-2000));
    rows.push({ workers: w, error: `render exited ${r.status}`, wall_s: wall });
    continue;
  }
  const p = path.join(ROOT, 'out', 'reports', statsName);
  const stats = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  const mp4 = path.join(ROOT, outRel);
  const mp4MB = fs.existsSync(mp4) ? fs.statSync(mp4).size / 1e6 : null;
  if (fs.existsSync(mp4)) fs.unlinkSync(mp4);
  const workerFrames = stats ? stats.workers_stats.map((s) => s.frames) : [];
  rows.push({
    workers: w,
    frames: stats?.frames ?? FRAMES,
    capture_seconds: stats?.capture_seconds ?? null,
    effective_fps: stats?.effective_fps ?? null,
    speedup_vs_1w: null,
    worker_ms_per_frame_avg: stats ? +(stats.workers_stats.reduce((a, s) => a + s.avg_ms_per_frame, 0) / stats.workers_stats.length).toFixed(1) : null,
    worker_ms_per_frame_per_worker: stats ? stats.workers_stats.map((s) => +s.avg_ms_per_frame.toFixed(1)) : [],
    worker_frames: workerFrames,
    wall_seconds_including_encode: +wall.toFixed(1),
    temp_encode_mb: mp4MB ? +mp4MB.toFixed(1) : null,
  });
  console.log(`[worker-bench] ${w}w: capture ${stats?.capture_seconds}s, ${stats?.effective_fps} fps effective, worker avg ${rows.at(-1).worker_ms_per_frame_avg} ms/frame, wall ${wall.toFixed(1)}s`);
}
const base = rows.find((r) => r.workers === 1 && r.effective_fps)?.effective_fps;
for (const r of rows) if (r.effective_fps && base) r.speedup_vs_1w = +(r.effective_fps / base).toFixed(2);
const result = {
  generatedBy: 'experiments/exp_worker_scaling.mjs',
  timestamp: new Date().toISOString(),
  slug: 'skyReveal 41–43s', frames: FRAMES, from: FROM, to: TO,
  format: 'jpeg q95, 1920x1080, subtitles off',
  note: 'effective_fps = frames / capture_seconds (capture only, excludes encoding). speedup is relative to the 1-worker run on the same slice. 4 workers on a 3.4 GB RAM machine relies on swap/reclaim and shows diminishing/negative returns.',
  rows,
};
fs.writeFileSync(path.join(OUT, 'worker_scaling.json'), JSON.stringify(result, null, 1));
console.log('wrote', path.join('out', 'experiments', 'worker_scaling.json'));
