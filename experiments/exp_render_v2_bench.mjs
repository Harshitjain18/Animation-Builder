// Experiment: render engine v2 vs legacy renderer, file sink vs streaming sink, worker
// scaling and output equivalence — measured on the real film (The Last Light, 1920x1080
// @24fps) with the real CLIs.
//
// Legacy engine: `tools/render.js` (the v1 renderer, kept for compatibility) — static
//                chunk split (each worker gets total/workers consecutive frames, one
//                in-order worker loop) and a JPEG frame sequence on disk -> ffmpeg.
// v2 engine:     `bin/lumen render` (lumen/render/engine.js) — dynamic shared work queue
//                (a worker pulls the next frame only when free) and two transports:
//                  * sink=file   JPEG/PNG sequence on disk -> ffmpeg (same as legacy)
//                  * sink=stream worker IPC -> parent reorders -> ffmpeg stdin (image2pipe)
//
// Slice: 8.5–10.5 s (48 frames) straddles the stormWide -> lampRoomTalk shot boundary
// (12 cheaper frames + 36 moderate frames), which exposes static-chunk tail imbalance.
// Conditions: {legacy, v2-file, v2-stream} x workers {1,2,3} + one repeat of v2-file 2w.
// For every run we record wall time, engine capture time, per-worker stats, frame files
// (count/bytes/hashes), MP4 size/hash and the SHA-256 of ffmpeg's decoded frame MD5s.
// Output: out/experiments/render_v2_bench.json.
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
const SCRATCH = path.join(ROOT, '.scratch', 'render_v2_bench');
const FROM = 8.5;
const TO = 10.5;
const FPS = 24;
const FRAMES = Math.round((TO - FROM) * FPS);
const WORKERS = [1, 2, 3];
const PROJECT = 'the_last_light';
const NODE = process.execPath;

fs.rmSync(SCRATCH, { recursive: true, force: true });
fs.mkdirSync(SCRATCH, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const fileHash = (p) => sha256(fs.readFileSync(p));
const round = (v, n = 2) => (v === null || v === undefined ? null : +Number(v).toFixed(n));
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

function ffmpegVersion() {
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  return (r.stdout || '').split('\n')[0].trim();
}
function chromeVersion() {
  const r = spawnSync('google-chrome', ['--version'], { encoding: 'utf8' });
  return (r.stdout || r.stderr || '').trim();
}
function hostInfo() {
  let cpu = '';
  try {
    for (const line of fs.readFileSync('/proc/cpuinfo', 'utf8').split('\n')) {
      if (line.startsWith('model name')) { cpu = line.split(':')[1].trim(); break; }
    }
  } catch {}
  let memGB = null;
  try {
    for (const line of fs.readFileSync('/proc/meminfo', 'utf8').split('\n')) {
      if (line.startsWith('MemTotal:')) { memGB = round(parseInt(line.split(/\s+/)[1], 10) / 1048576, 1); break; }
    }
  } catch {}
  return {
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu_model: cpu, cpu_count: os.cpus().length, mem_total_gb: memGB,
    node: process.version, ffmpeg: ffmpegVersion(), chrome: chromeVersion(),
  };
}

function decodedFramesHash(mp4) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', mp4, '-f', 'framemd5', '-'], {
    encoding: 'utf8', maxBuffer: 128 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`ffmpeg framemd5 failed: ${r.stderr.slice(-300)}`);
  const lines = r.stdout.split('\n').filter((l) => l && !l.startsWith('#'));
  return { sha256: sha256(r.stdout), frames: lines.length };
}

function ffprobe(mp4) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries',
    'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,pix_fmt',
    '-of', 'json', mp4], { encoding: 'utf8' });
  try { return JSON.parse(r.stdout); } catch { return {}; }
}

function frameDirSummary(dir, ext) {
  if (!fs.existsSync(dir)) return { exists: false, files: 0, bytes: 0, sha256: null, kb_avg: null };
  const files = fs.readdirSync(dir).filter((f) => new RegExp(`^f_\\d+\\.${ext}$`).test(f)).sort();
  if (!files.length) return { exists: true, files: 0, bytes: 0, sha256: null, kb_avg: null };
  const h = crypto.createHash('sha256');
  let bytes = 0;
  for (const f of files) {
    const p = path.join(dir, f);
    const data = fs.readFileSync(p);
    bytes += data.length;
    h.update(`${f}:${sha256(data)}\n`);
  }
  return {
    exists: true, files: files.length, bytes, kb_avg: round(bytes / files.length / 1024, 1),
    sha256: h.digest('hex'),
  };
}

function workerSummary(stats) {
  const ws = (stats?.workers_stats || []).filter(Boolean);
  const frames = ws.map((w) => w.frames || 0);
  const min = Math.min(...frames), max = Math.max(...frames);
  return {
    count: ws.length,
    frames_per_worker: frames,
    min_frames: min, max_frames: max, imbalance_frames: max - min,
    avg_ms_per_frame_per_worker: ws.map((w) => round(w.avg_ms_per_frame, 1)),
    mean_avg_ms_per_frame: round(mean(ws.map((w) => w.avg_ms_per_frame)), 1),
    p95_ms_per_worker: ws.map((w) => round(w.p95_ms, 1)),
  };
}

function runCondition({ engine, sink, workers, id, repeat = 1 }) {
  const base = path.join(SCRATCH, id);
  const framesDir = path.join(base, 'frames');
  const mp4 = path.join(base, `${id}.mp4`);
  const statsPath = path.join(base, 'stats.json');
  fs.mkdirSync(base, { recursive: true });
  let argv, cwd = ROOT;
  if (engine === 'legacy') {
    argv = [path.join(ROOT, 'tools', 'render.js'),
      '--from', String(FROM), '--to', String(TO), '--nosubs', '--workers', String(workers),
      '--frames', framesDir, '--out', mp4, '--stats', `bench_tmp_${id}.json`];
  } else {
    argv = [path.join(ROOT, 'bin', 'lumen'), 'render', PROJECT,
      '--from', String(FROM), '--to', String(TO), '--no-subs', '--no-mux', '--workers', String(workers),
      '--frames-dir', framesDir, '--out', mp4, '--stats', statsPath];
    if (sink === 'stream') argv.push('--streaming');
  }
  console.log(`[render-v2-bench] ${id}: ${engine}/${sink} ${workers}w x${repeat} ...`);
  const t0 = Date.now();
  const res = spawnSync(NODE, argv, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 900000 });
  const wall = (Date.now() - t0) / 1000;
  if (res.status !== 0) {
    console.error(res.stdout?.slice(-1500), res.stderr?.slice(-1500));
    throw new Error(`${id} failed with exit ${res.status}`);
  }
  let stats;
  let legacyTmp = null;
  if (engine === 'legacy') {
    legacyTmp = path.join(ROOT, 'out', 'reports', `bench_tmp_${id}.json`);
    stats = JSON.parse(fs.readFileSync(legacyTmp, 'utf8'));
    fs.unlinkSync(legacyTmp);
  } else {
    stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
  }
  const caps = Number(stats.capture_seconds);
  const dec = decodedFramesHash(mp4);
  const probe = ffprobe(mp4);
  const fsum = frameDirSummary(framesDir, 'jpg');
  const row = {
    id, engine, sink: engine === 'legacy' ? 'file' : sink, workers, repeat,
    scheduler: engine === 'legacy' ? 'static-chunks' : 'dynamic-queue',
    wall_seconds: round(wall),
    engine_capture_seconds: round(caps),
    non_capture_seconds: round(wall - caps),
    capture_effective_fps: round(FRAMES / caps),
    total_effective_fps: round(FRAMES / wall),
    frame_ms_per_worker_avg: round((caps * 1000 * workers) / FRAMES, 1),
    worker_stats: workerSummary(stats),
    frames_on_disk: fsum.files,
    frames_disk_bytes: fsum.bytes,
    frames_disk_mb: round(fsum.bytes / 1048576, 2),
    frame_files_sha256: fsum.sha256,
    mp4_bytes: fs.statSync(mp4).size,
    mp4_sha256: fileHash(mp4),
    decoded_frames_sha256: dec.sha256,
    decoded_frames: dec.frames,
    codec: probe.streams?.[0]?.codec_name,
    pix_fmt: probe.streams?.[0]?.pix_fmt,
    size: `${probe.streams?.[0]?.width}x${probe.streams?.[0]?.height}`,
    nb_frames: probe.streams?.[0]?.nb_frames ? Number(probe.streams?.[0].nb_frames) : null,
    output: mp4,
  };
  console.log(`   wall ${row.wall_seconds}s capture ${row.engine_capture_seconds}s (${row.capture_effective_fps} fps) total ${row.total_effective_fps} fps, frames/worker [${row.worker_stats.frames_per_worker.join(',')}], mp4 ${row.mp4_bytes}B`);
  return { row, framesDir, mp4 };
}

// ---------------------------------------------------------------- run the matrix
const runs = [];
const frameDirs = new Map();
const normalized = {};
const specs = [];
for (const workers of WORKERS) specs.push({ engine: 'legacy', sink: 'file', workers, id: `legacy-file-${workers}w`, repeat: 1 });
for (const workers of WORKERS) specs.push({ engine: 'v2', sink: 'file', workers, id: `v2-file-${workers}w`, repeat: 1 });
for (const workers of WORKERS) specs.push({ engine: 'v2', sink: 'stream', workers, id: `v2-stream-${workers}w`, repeat: 1 });
specs.push({ engine: 'v2', sink: 'file', workers: 2, id: 'v2-file-2w-repeat', repeat: 2 });

for (const spec of specs) {
  const { row, framesDir, mp4 } = runCondition(spec);
  runs.push(row);
  frameDirs.set(row.id, framesDir);
  normalized[row.id] = row;
}

// ---------------------------------------------------------------- equivalence analysis
const legacyFrames = runs.filter((r) => r.engine === 'legacy' && r.sink === 'file').map((r) => r.frame_files_sha256);
const v2Frames = runs.filter((r) => r.engine === 'v2' && r.sink === 'file').map((r) => r.frame_files_sha256);
const distinctFrameHashes = [...new Set([...legacyFrames, ...v2Frames])];
const distinctDecodedHashes = [...new Set(runs.map((r) => r.decoded_frames_sha256))];
const distinctMp4Hashes = [...new Set(runs.map((r) => r.mp4_sha256))];
const byId = Object.fromEntries(runs.map((r) => [r.id, r]));

const equivalences = {
  frame_jpegs_identical_across_all_file_runs: distinctFrameHashes.length === 1,
  distinct_frame_hashes: distinctFrameHashes,
  decoded_video_identical_across_all_runs: distinctDecodedHashes.length === 1,
  distinct_decoded_hashes: distinctDecodedHashes,
  mp4_file_identical_across_all_runs: distinctMp4Hashes.length === 1,
  distinct_mp4_hashes: distinctMp4Hashes,
  legacy_vs_v2_file_2w: {
    frames_identical: byId['legacy-file-2w'].frame_files_sha256 === byId['v2-file-2w'].frame_files_sha256,
    decoded_identical: byId['legacy-file-2w'].decoded_frames_sha256 === byId['v2-file-2w'].decoded_frames_sha256,
    mp4_identical: byId['legacy-file-2w'].mp4_sha256 === byId['v2-file-2w'].mp4_sha256,
    size_legacy_bytes: byId['legacy-file-2w'].mp4_bytes,
    size_v2_bytes: byId['v2-file-2w'].mp4_bytes,
  },
  v2_file_vs_v2_stream_2w: {
    decoded_identical: byId['v2-file-2w'].decoded_frames_sha256 === byId['v2-stream-2w'].decoded_frames_sha256,
    mp4_identical: byId['v2-file-2w'].mp4_sha256 === byId['v2-stream-2w'].mp4_sha256,
    size_file_bytes: byId['v2-file-2w'].mp4_bytes,
    size_stream_bytes: byId['v2-stream-2w'].mp4_bytes,
    disk_frames_mb_file: byId['v2-file-2w'].frames_disk_mb,
    disk_frames_mb_stream: byId['v2-stream-2w'].frames_disk_mb,
  },
  v2_repeat_2w: {
    mp4_identical: byId['v2-file-2w'].mp4_sha256 === byId['v2-file-2w-repeat'].mp4_sha256,
    frames_identical: byId['v2-file-2w'].frame_files_sha256 === byId['v2-file-2w-repeat'].frame_files_sha256,
    decoded_identical: byId['v2-file-2w'].decoded_frames_sha256 === byId['v2-file-2w-repeat'].decoded_frames_sha256,
  },
};

// ---------------------------------------------------------------- scaling tables
function scaling(engine, sink) {
  const prefix = engine === 'legacy' ? 'legacy-file' : `v2-${sink}`;
  const rows = WORKERS.map((w) => {
    const id = `${prefix}-${w}w`;
    const r = byId[id];
    return {
      workers: w, id,
      wall_seconds: r.wall_seconds,
      capture_seconds: r.engine_capture_seconds,
      capture_effective_fps: r.capture_effective_fps,
      total_effective_fps: r.total_effective_fps,
      frames_per_worker: r.worker_stats.frames_per_worker,
      imbalance_frames: r.worker_stats.imbalance_frames,
      mean_avg_ms_per_frame: r.worker_stats.mean_avg_ms_per_frame,
    };
  });
  const baseCap = rows[0].capture_effective_fps;
  const baseTot = rows[0].total_effective_fps;
  for (const r of rows) {
    r.capture_speedup_vs_1w = round(r.capture_effective_fps / baseCap, 2);
    r.total_speedup_vs_1w = round(r.total_effective_fps / baseTot, 2);
  }
  return rows;
}

const scaleLegacy = scaling('legacy', 'file');
const scaleV2File = scaling('v2', 'file');
const scaleV2Stream = scaling('v2', 'stream');

const comparison = {};
for (const w of WORKERS) {
  const l = byId[`legacy-file-${w}w`];
  const f = byId[`v2-file-${w}w`];
  const s = byId[`v2-stream-${w}w`];
  comparison[`${w}w`] = {
    legacy_file: { wall: l.wall_seconds, capture: l.engine_capture_seconds, cap_fps: l.capture_effective_fps, total_fps: l.total_effective_fps, imbalance: l.worker_stats.imbalance_frames, frames_per_worker: l.worker_stats.frames_per_worker },
    v2_file: { wall: f.wall_seconds, capture: f.engine_capture_seconds, cap_fps: f.capture_effective_fps, total_fps: f.total_effective_fps, imbalance: f.worker_stats.imbalance_frames, frames_per_worker: f.worker_stats.frames_per_worker },
    v2_stream: { wall: s.wall_seconds, capture: s.engine_capture_seconds, cap_fps: s.capture_effective_fps, total_fps: s.total_effective_fps, imbalance: s.worker_stats.imbalance_frames, frames_per_worker: s.worker_stats.frames_per_worker },
    v2_file_wall_speedup_vs_legacy: round(l.wall_seconds / f.wall_seconds, 2),
    v2_stream_wall_speedup_vs_legacy: round(l.wall_seconds / s.wall_seconds, 2),
    both_wall_speedup_vs_legacy: round(l.wall_seconds / Math.max(f.wall_seconds, s.wall_seconds), 2),
  };
}

// ---------------------------------------------------------------- reference full-film runs (recorded by the builds)
function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }
const fullLegacy = readJson(path.join(ROOT, 'out', 'reports', 'render_final.json'));
const fullSignal = readJson(path.join(ROOT, 'out', 'signal', 'reports', 'render.json'));
const referenceRuns = {
  the_last_light_legacy_full: fullLegacy ? {
    source: 'out/reports/render_final.json', engine: 'legacy (tools/render.js)', scheduler: 'static-chunks', sink: 'file',
    frames: fullLegacy.frames, workers: fullLegacy.workers, resolution: '1920x1080', capture_seconds: fullLegacy.capture_seconds,
    capture_effective_fps: fullLegacy.effective_fps, subtitles: true, output: fullLegacy.output,
  } : null,
  signal_v2_full: fullSignal ? {
    source: 'out/signal/reports/render.json', engine: 'v2 (lumen/render/engine.js)', scheduler: fullSignal.scheduler, sink: fullSignal.sink,
    frames: fullSignal.frames, workers: fullSignal.workers, resolution: '1280x720', capture_seconds: fullSignal.capture_seconds,
    capture_effective_fps: fullSignal.effective_fps, subtitles: true, output: fullSignal.output,
  } : null,
};

const result = {
  generatedBy: 'experiments/exp_render_v2_bench.mjs',
  timestamp: new Date().toISOString(),
  note: 'All runs executed sequentially on the same machine. wall_seconds is measured around the whole CLI process (node startup, per-worker bundle build, Chrome launch, capture and encode). engine_capture_seconds is the engine-reported capture span (for sink=stream the engine reports the span through ffmpeg finish, so capture_effective_fps for streaming includes encoding). total_effective_fps = frames / wall_seconds is comparable across all conditions. decoded_frames_sha256 is the SHA-256 of ffmpeg framemd5 output (MD5 of every decoded frame), so it compares the actual picture content independent of container bytes.',
  environment: hostInfo(),
  project: PROJECT,
  slice: {
    from: FROM, to: TO, frames: FRAMES, fps: FPS,
    shots: ['stormWide: frames 204-215 (8.50-8.96s)', 'lampRoomTalk: frames 216-251 (9.00-10.46s)'],
    format: 'jpeg q95, subtitles off, video only (no mux)', resolution: '1920x1080',
  },
  conditions: specs.map((s) => s.id),
  runs,
  comparison,
  scaling: { legacy_file: scaleLegacy, v2_file: scaleV2File, v2_stream: scaleV2Stream },
  equivalence: equivalences,
  reference_full_film_runs: referenceRuns,
};

fs.writeFileSync(path.join(OUT, 'render_v2_bench.json'), JSON.stringify(result, null, 1));
console.log(`\nwrote out/experiments/render_v2_bench.json`);
console.log('SCALING');
for (const [name, rows] of Object.entries(result.scaling)) {
  console.log(` ${name}`);
  for (const r of rows) console.log(`   ${r.workers}w: wall ${r.wall_seconds}s capture ${r.capture_seconds}s cap ${r.capture_effective_fps}fps total ${r.total_effective_fps}fps speedup(total) ${r.total_speedup_vs_1w}x frames/worker [${r.frames_per_worker.join(',')}]`);
}
console.log('EQUIVALENCE');
console.log(JSON.stringify(equivalences, null, 1));
