// Render engine v2.
//
// Two independent concerns:
//   1. scheduling  — a dynamic shared work queue over N headless-Chrome worker processes.
//                    Every worker pulls the next frame index only when it is ready, so
//                    workers finish together (no static-chunk tail).
//   2. transport   — frames are either written to a JPEG/PNG sequence (`sink: file`) and
//                    encoded afterwards, or streamed in order into a single ffmpeg process
//                    (`sink: stream`, JPEG/PNG -> stdin), skipping disk for the images.
//
// Usage (library):  renderProject(state, opts)
// Usage (CLI):      node lumen/render/engine.js --project <slug> [...]
import fs from 'fs';
import path from 'path';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { loadProject } from '../core/project.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(HERE, 'worker.js');

export function ffprobeInfo(outPath) {
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries',
    'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames',
    '-of', 'json', outPath], { encoding: 'utf8' });
  try { return JSON.parse(probe.stdout); } catch { return {}; }
}

export function x264Args({ fps, crf = 15, preset = 'slow' }) {
  return ['-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-g', String(fps * 2), '-bf', '2'];
}

// ffmpeg -shortest drops the final video frame when round(duration*fps)/fps exceeds the
// audio duration (ADR-024). Pad the audio by the small deficit so the video ends first;
// returns extra apad seconds (0 when no padding is needed).
export function muxAudioPadSeconds({ total, fps, from = 0, to, audioDuration }) {
  if (!(total > 0) || !(fps > 0) || !Number.isFinite(audioDuration) || audioDuration <= 0) return 0;
  const videoSpan = total / fps;
  const available = Math.max(0, audioDuration - from);
  const audioSpan = Number.isFinite(to) ? Math.min(available, to - from) : available;
  const deficit = videoSpan - audioSpan;
  return deficit > 1e-6 ? +(deficit + 0.001).toFixed(4) : 0;
}

export function audioArgs(padSeconds = 0) {
  return ['-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2',
    ...(padSeconds > 0 ? ['-af', `apad=pad_dur=${padSeconds}`] : []), '-shortest'];
}

function cleanFrameDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    if (/^f_\d+\.(jpg|png)$/.test(f)) fs.unlinkSync(path.join(dir, f));
  }
}

/**
 * Render a project (or a time slice of it) to an MP4.
 * opts: {workers, from, to, fps, scale, format, quality, subtitles, crf, preset, streaming,
 *        framesDir, out, mux, audioPath, clean, statsPath, log}
 */
export async function renderProject(state, rawOpts = {}) {
  const log = rawOpts.log || ((...a) => console.log(...a));
  const tl = state.tl;
  const fps = parseInt(rawOpts.fps || tl.meta.fps, 10) || tl.meta.fps;
  const from = rawOpts.from !== undefined ? Number(rawOpts.from) : 0;
  const to = Math.min(rawOpts.to !== undefined ? Number(rawOpts.to) : Infinity, tl.duration);
  const scale = Number(rawOpts.scale || 1) || 1;
  const fmt = rawOpts.format === 'png' ? 'png' : 'jpeg';
  const ext = fmt === 'png' ? 'png' : 'jpg';
  const quality = parseInt(rawOpts.quality || '95', 10);
  const workers = Math.max(1, parseInt(rawOpts.workers || '2', 10));
  const subs = rawOpts.subtitles !== false;
  const crf = parseInt(rawOpts.crf || '15', 10);
  const preset = String(rawOpts.preset || 'slow');
  const framesDir = path.resolve(rawOpts.framesDir || state.paths.framesDir);
  const outPath = path.resolve(rawOpts.out || state.paths.mp4);
  const mux = !!rawOpts.mux;
  const audioPath = rawOpts.audioPath ? path.resolve(rawOpts.audioPath) : state.paths.masterWav;
  const useAudio = mux && fs.existsSync(audioPath);
  let audioGuard = null;
  if (useAudio) {
    const probed = Number(ffprobeInfo(audioPath)?.format?.duration || 0);
    const padSeconds = muxAudioPadSeconds({ total: Math.round(to * fps) - Math.round(from * fps), fps, from, to, audioDuration: probed });
    audioGuard = { audio_duration_s: probed, pad_seconds: padSeconds };
    if (padSeconds > 0) log(`[render] audio is shorter than the video span; padding ${padSeconds}s so -shortest keeps every frame`);
  }
  const startFrame = Math.round(from * fps);
  const endFrame = Math.round(to * fps);
  const total = endFrame - startFrame;
  if (total <= 0) throw new Error(`empty frame range (${from}s..${to}s @ ${fps}fps)`);
  const fullRange = startFrame === 0 && Math.abs(endFrame / fps - tl.duration) < 0.02;

  let streaming = !!rawOpts.streaming;
  if (streaming && useAudio && startFrame !== 0) {
    log('[render] streaming encode with mux requires a full-range start (0s); falling back to frame files');
    streaming = false;
  }
  const sink = streaming ? 'ipc' : 'file';
  const W = tl.meta.width, H = tl.meta.height;
  const tStart = Date.now();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  if (sink === 'file') {
    fs.mkdirSync(framesDir, { recursive: true });
    cleanFrameDir(framesDir);
  }
  log(`[render] ${state.project.slug}: ${total} frames (${startFrame}..${endFrame - 1}) @ ${fps}fps, ${Math.round(W * scale)}x${Math.round(H * scale)}, ${fmt}${fmt === 'jpeg' ? ' q' + quality : ''}, ${workers} worker(s), ${streaming ? 'streaming' : 'file'} sink`);

  const nW = Math.min(workers, total);
  const encode = useAudio ? { codec: 'libx264', crf, preset, audio: { codec: 'aac', bitrate: '320k' } }
    : { codec: 'libx264', crf, preset, audio: null };

  // ------------------- shared state
  let nextIdx = startFrame;
  let nextWrite = startFrame;
  let inFlight = 0;
  let doneFrames = 0;
  let lastLoggedAt = 0;
  let lastMs = 0;
  let lastBytes = 0;
  let failed = null;
  let enc = null;
  let flushingPaused = false;
  const pending = new Map();
  const workerStats = [];
  const procs = [];
  const maxInFlight = Math.max(nW * 2, nW + 6);
  const logEvery = Math.max(24, Math.ceil(total / 24));

  const renderSecAt = () => (Date.now() - tStart) / 1000;
  const progress = () => {
    if (doneFrames === 1 || doneFrames === total || doneFrames - lastLoggedAt >= logEvery) {
      lastLoggedAt = doneFrames;
      const el = renderSecAt();
      const est = (el / Math.max(1, doneFrames)) * (total - doneFrames);
      log(`[render] frame ${doneFrames}/${total} (${(100 * doneFrames / total).toFixed(1)}%) elapsed ${el.toFixed(0)}s eta ${est.toFixed(0)}s last ${lastMs.toFixed(0)}ms ${(lastBytes / 1024).toFixed(0)}KB`);
    }
  };

  const fail = (err, killer) => {
    if (failed) return;
    failed = err instanceof Error ? err : new Error(String(err));
    for (const p of procs) { try { p.kill('SIGKILL'); } catch {} }
    if (killer) { try { killer(); } catch {} }
  };

  const flush = () => {
    if (!enc) return;
    while (!flushingPaused && pending.has(nextWrite)) {
      const buf = pending.get(nextWrite);
      pending.delete(nextWrite);
      const ok = enc.stdin.write(buf);
      nextWrite++;
      inFlight--;
      if (!ok) {
        flushingPaused = true;
        enc.stdin.once('drain', () => { flushingPaused = false; flush(); pump(); });
        break;
      }
    }
  };

  let encClose = null;
  if (streaming) {
    const ffArgs = ['-hide_banner', '-y', '-f', 'image2pipe', '-c:v', fmt === 'png' ? 'png' : 'mjpeg',
      '-framerate', String(fps), '-i', '-'];
    if (useAudio) ffArgs.push('-ss', String(from), '-t', String(to - from), '-i', audioPath);
    ffArgs.push(...x264Args({ fps, crf, preset }));
    if (useAudio) ffArgs.push(...audioArgs(audioGuard?.pad_seconds || 0));
    ffArgs.push('-movflags', '+faststart', outPath);
    log('[render] streaming encode:', 'ffmpeg', ffArgs.join(' '));
    enc = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
    enc.stdin.on('error', (e) => { if (e.code !== 'EPIPE') fail(e); });
    encClose = new Promise((resolve, reject) => {
      enc.on('error', (e) => { fail(e); reject(e); });
      enc.on('close', (code) => {
        if (code !== 0) reject(new Error(`ffmpeg encode failed (exit ${code})`));
        else resolve();
      });
    });
    encClose.catch((e) => fail(e));
  }

  // ------------------- workers
  const workerObjs = [];
  const spawnWorker = (idx) => {
    const args = [WORKER, '--project', String(state.ref), '--outroot', state.outDir,
      '--fps', String(fps), '--scale', String(scale), '--format', fmt, '--quality', String(quality),
      '--subs', subs ? '1' : '0', '--sink', sink];
    if (sink === 'file') args.push('--frames', framesDir);
    const cp = spawn(process.execPath, args, {
      cwd: state.root, stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      serialization: 'advanced', env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });
    const w = { idx, cp, busy: false, stopped: false, current: null, exit: null };
    procs.push(cp);
    workerObjs.push(w);

    w.assignNext = () => {
      if (failed || w.stopped || w.busy) return;
      if (nextIdx >= endFrame) {
        w.stopped = true;
        try { cp.send({ type: 'stop' }); } catch {}
        return;
      }
      if (sink === 'ipc' && inFlight >= maxInFlight) return; // woken by pump() after flush()
      const i = nextIdx++;
      w.busy = true;
      w.current = i;
      if (sink === 'ipc') inFlight++;
      cp.send({ type: 'frame', i });
    };

    cp.on('message', (m) => {
      if (!m) return;
      if (m.type === 'error') { fail(new Error(`worker ${idx}: ${m.message}`)); return; }
      if (failed) return;
      if (m.type === 'ready') {
        w.assignNext();
      } else if (m.type === 'frameDone') {
        w.busy = false;
        w.current = null;
        doneFrames++;
        lastMs = m.ms; lastBytes = m.bytes;
        if (sink === 'ipc') {
          pending.set(m.i, m.data);
          flush();
        }
        progress();
        if (doneFrames === total) {
          for (const ww of workerObjs) {
            if (!ww.stopped) { ww.stopped = true; try { ww.cp.send({ type: 'stop' }); } catch {} }
          }
          return;
        }
        w.assignNext();
        pump();
      } else if (m.type === 'bye') {
        workerStats[idx] = m.stats;
      }
    });
    cp.on('error', (e) => { fail(e); });
    w.exit = new Promise((resolve, reject) => {
      cp.on('exit', (code, signal) => {
        if (failed) { reject(failed); return; }
        if (code !== 0) {
          const e = new Error(`worker ${idx} exited with ${code ?? signal}`);
          fail(e);
          reject(e);
          return;
        }
        resolve();
      });
    });
    w.exit.catch((e) => fail(e));
    return w;
  };

  const pump = () => {
    if (failed) return;
    for (const w of workerObjs) {
      if (!w.busy && !w.stopped) w.assignNext();
    }
  };

  try {
    for (let i = 0; i < nW; i++) spawnWorker(i);
    await Promise.all(workerObjs.map((w) => w.exit));
    if (failed) throw failed;
    if (sink === 'ipc') {
      flush();
      if (nextWrite !== endFrame || inFlight !== 0) {
        throw new Error(`stream ordering incomplete: wrote ${nextWrite - startFrame}/${total} frames (${inFlight} in flight)`);
      }
      enc.stdin.end();
      await encClose;
    }
  } catch (e) {
    fail(e);
    throw failed || e;
  }
  if (failed) throw failed;

  // ------------------- non-streaming encode from frame files
  const renderSec = renderSecAt();
  if (sink === 'file') {
    const count = fs.readdirSync(framesDir).filter((f) => new RegExp(`^f_\\d+\\.${ext}$`).test(f)).length;
    if (count !== total) throw new Error(`frame count mismatch: expected ${total}, found ${count}`);
    log(`[render] captured ${count} frames in ${renderSec.toFixed(1)}s (${(total / renderSec).toFixed(1)} fps effective)`);
    const ffArgs = ['-hide_banner', '-y', '-framerate', String(fps), '-start_number', String(startFrame),
      '-i', path.join(framesDir, `f_%06d.${ext}`)];
    if (useAudio) ffArgs.push('-ss', String(from), '-t', String(to - from), '-i', audioPath);
    ffArgs.push(...x264Args({ fps, crf, preset }));
    if (useAudio) ffArgs.push(...audioArgs(audioGuard?.pad_seconds || 0));
    ffArgs.push('-movflags', '+faststart', outPath);
    log('[render] encoding:', 'ffmpeg', ffArgs.join(' '));
    const e = spawnSync('ffmpeg', ffArgs, { stdio: 'inherit' });
    if (e.status !== 0) throw new Error('ffmpeg encode failed');
  } else {
    log(`[render] streamed & encoded ${total} frames in ${renderSec.toFixed(1)}s (${(total / renderSec).toFixed(1)} fps effective)`);
  }
  const info = ffprobeInfo(outPath);
  const stats = {
    generatedBy: 'lumen/render/engine.js',
    timestamp: new Date().toISOString(),
    slug: state.project.slug,
    scheduler: 'dynamic-queue',
    sink: streaming ? 'stream' : 'file',
    frames: total, fps, from, to, scale,
    format: fmt, quality: fmt === 'jpeg' ? quality : null,
    workers: nW, subtitles_burned_in: subs,
    capture_seconds: Number(renderSec.toFixed(2)),
    effective_fps: Number((total / renderSec).toFixed(2)),
    workers_stats: workerStats.filter(Boolean),
    output: path.relative(state.root, outPath).split(path.sep).join('/'),
    encode,
    ...(audioGuard ? { mux_audio_guard: audioGuard } : {}),
    ffprobe: info,
  };
  const statsPath = rawOpts.statsPath ? path.resolve(rawOpts.statsPath) : state.paths.renderReport;
  fs.mkdirSync(path.dirname(statsPath), { recursive: true });
  fs.writeFileSync(statsPath, JSON.stringify(stats, null, 1));
  if (fullRange) {
    fs.writeFileSync(path.join(path.dirname(statsPath), 'render_final.json'), JSON.stringify(stats, null, 1));
  }
  log(`[render] wrote ${path.relative(state.root, outPath)} in ${((Date.now() - tStart) / 1000).toFixed(1)}s total`);
  if (rawOpts.clean && sink === 'file') {
    cleanFrameDir(framesDir);
    log('[render] cleaned frame directory');
  }
  return stats;
}
