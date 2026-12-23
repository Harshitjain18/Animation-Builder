// Experiment: Phase 3 Episode Assembly — the 3-minute 1080p "Paper Lanterns"
// Episode One pilot built from a series bible + episode segments, plus MuxGuard,
// strict checks, cached rebuild, core tests and the published legacy guard.
//
// usage: node experiments/exp_phase3_episode.mjs
// Prerequisites: out/paper_lanterns_ep1 built (node bin/lumen build paper_lanterns_ep1
// --strict-check --workers 2 --streaming); out/afterglow built for the MuxGuard probe;
// published out/ legacy artifacts untouched.
// Output: out/experiments/phase3_episode.json
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { loadProject } from '../lumen/core/project.js';
import { buildEpisodeReport, validateEpisodeLayout } from '../lumen/creative/episode.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
const PILOT = path.join(ROOT, 'out', 'paper_lanterns_ep1');
fs.mkdirSync(OUT, { recursive: true });

const shaFile = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const round = (x, n = 3) => (Number.isFinite(Number(x)) ? +Number(x).toFixed(n) : null);
const pct = (n, d) => (d ? round((100 * n) / d, 1) : null);
function firstLine(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 20000 });
  return String(r.stdout || r.stderr || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
}
function ffprobe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries',
    'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,channels,profile',
    '-of', 'json', file], { encoding: 'utf8', timeout: 30000 });
  return JSON.parse(r.stdout || '{}');
}
function parsePassLine(out) {
  const m = /(PASS|FAIL) — (\d+) passed, (\d+) failed, (\d+) skipped/.exec(out || '');
  if (!m) return null;
  return { verdict: m[1], passed: Number(m[2]), failed: Number(m[3]), skipped: Number(m[4]) };
}
function summariseProbe(probe) {
  const v = (probe.streams || []).find((s) => s.codec_type === 'video');
  const a = (probe.streams || []).find((s) => s.codec_type === 'audio');
  return {
    duration_s: round(Number(probe.format?.duration), 4),
    size_bytes: Number(probe.format?.size),
    bit_rate: Number(probe.format?.bit_rate),
    video: v ? { codec: v.codec_name, profile: v.profile || null, width: v.width, height: v.height, fps: v.r_frame_rate, frames: Number(v.nb_frames) } : null,
    audio: a ? { codec: a.codec_name, sample_rate: Number(a.sample_rate), channels: a.channels } : null,
  };
}

const OBSERVED_COLD_BUILD = {
  note: 'Measured on the single cold build of the pilot on 2026-12-24 with /usr/bin/time -v node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2 --streaming. Not re-run inside this script because freshly synthesized stochastic neural voices would change the shipped pilot hashes. /usr/bin/time elapsed 10:34.79, exit 0; main-process peak RSS excludes Chrome/ffmpeg child processes.',
  command: 'node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2 --streaming',
  wall_seconds: 634.79,
  engine_reported_seconds: 633.7,
  stage_seconds: { compile: 0, voice: 61.08, audio: 114.17, studio: 0.09, srt: 0, stills: 7.95, render: 449.8 },
  main_process_peak_rss_kb: 1875424,
  cpu_percent: 379,
  user_seconds: 2305.79,
  system_seconds: 104.01,
  strict_check: { passed: 49, failed: 0, skipped: 0 },
  notes: 'Cold render with streaming sink: 4320 frames, 2 workers, capture 449.49 s = 9.61 fps effective; worker stats 2166/2154 frames, avg 195.69/196.82 ms, p50 191.43/191.95, p95 281.73/281.31. Cold voice synthesized 30 cues (14 Kokoro, 16 Piper) in 61.08 s; audio 114.17 s.',
};

const result = {
  generatedBy: 'experiments/exp_phase3_episode.mjs',
  timestamp: new Date().toISOString(),
  environment: {
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu_model: os.cpus()[0]?.model || 'unknown',
    cpu_count: os.cpus().length,
    mem_total_gb: round(os.totalmem() / 1e9, 1),
    node: process.version,
    python: firstLine('python3', ['--version']),
    ffmpeg: firstLine('ffmpeg', ['-version']),
    chrome: firstLine(process.env.LUMEN_CHROME || '/usr/bin/google-chrome', ['--version']),
  },
};

for (const f of [path.join(PILOT, 'paper_lanterns_ep1.mp4'), path.join(PILOT, 'build_manifest.json')]) {
  if (!fs.existsSync(f)) throw new Error(`missing ${path.relative(ROOT, f)} (run: node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2 --streaming)`);
}
const state = await loadProject('paper_lanterns_ep1');
const rawEpisode = (await import(pathToFileURL(path.join(ROOT, 'projects', 'paper_lanterns_ep1', 'episode.mjs')).href)).default;
const bible = (await import(pathToFileURL(path.join(ROOT, 'series', 'paper_lanterns', 'bible.mjs')).href)).default;

// ------------------------------------------------------------------ 1. episode compiler/data
{
  const ep = state.project.episode;
  const tl = state.tl;
  const reportFresh = buildEpisodeReport(tl, ep, state.project);
  const reportFile = JSON.parse(fs.readFileSync(state.paths.episodeReport, 'utf8'));
  const segs = reportFresh.segments;
  let contiguous = segs.length > 0 && segs[0].start === 0;
  for (let i = 1; i < segs.length; i++) contiguous = contiguous && Math.abs(segs[i].start - segs[i - 1].end) < 1e-9;
  contiguous = contiguous && Math.abs(segs[segs.length - 1].end - reportFresh.duration) < 1e-9;
  const durSum = round(segs.reduce((n, s) => n + s.duration, 0), 6);
  const shots = tl.scenes.flatMap((s) => s.shots);
  const providerCounts = {};
  let dialogueWords = 0;
  for (const sc of tl.scenes) for (const sh of sc.shots) for (const d of (sh.dialogue || [])) {
    const c = tl.cast[d.speaker];
    const prov = c?.voice?.provider || 'unknown';
    providerCounts[prov] = (providerCounts[prov] || 0) + 1;
    dialogueWords += d.text.trim().split(/\s+/).filter(Boolean).length;
  }
  const firstCard = tl.scenes[0].shots[0].art.card;
  const lastCard = tl.scenes[tl.scenes.length - 1].shots[0].art.card;
  result.episode_compiler = {
    files: {
      series_bible: 'series/paper_lanterns/bible.mjs',
      episode_source: 'projects/paper_lanterns_ep1/episode.mjs',
      project_wrapper: 'projects/paper_lanterns_ep1/project.mjs',
      readme: 'projects/paper_lanterns_ep1/README.md',
    },
    series_bible: {
      slug: bible.slug, title: bible.title, cast: Object.keys(bible.cast).sort(),
      format: bible.format, style: bible.style, delivery: bible.delivery, score: bible.audio?.score || null,
    },
    episode_descriptor: {
      version: ep.version, series: ep.series, targetDuration: ep.targetDuration, totalDuration: ep.totalDuration,
      segments: ep.segments.length,
      declared_segment_durations: ep.segments.map((s) => ({ id: s.id, kind: s.kind, duration: s.duration, declaredDuration: s.declaredDuration ?? null, scene_range: s.scene_range })),
    },
    report: {
      path: 'out/paper_lanterns_ep1/reports/episode.json',
      generatedBy: reportFresh.generatedBy,
      slug: reportFresh.slug, title: reportFresh.title, series: reportFresh.series, format: reportFresh.format,
      duration: reportFresh.duration, frames: reportFresh.frames, targetDuration: reportFresh.targetDuration,
      scenes: reportFresh.scenes, shots: reportFresh.shots, cues: reportFresh.cues, sfxEvents: reportFresh.sfxEvents,
      chapters: reportFresh.chapters.length,
      segments: segs.map((s) => ({ id: s.id, title: s.title, kind: s.kind, start: s.start, end: s.end, duration: s.duration, scenes: s.scenes.length, shots: s.shots, cues: s.cues })),
      matches_file_on_disk: JSON.stringify(reportFresh) === JSON.stringify(reportFile),
    },
    assertions: {
      contiguous_segments_start_at_0_end_at_duration: contiguous,
      segment_duration_sum_equals_total: durSum === 180 && reportFresh.duration === 180 && reportFresh.targetDuration === 180,
      sum_of_declared_segment_durations: durSum,
      layout_problems: validateEpisodeLayout(tl, ep),
      frames_equals_duration_times_fps: reportFresh.frames === 4320 && tl.frameCount === 4320 && tl.meta.width === 1920 && tl.meta.height === 1080 && tl.meta.fps === 24,
      scene_count_matches_report: tl.scenes.length === 16 && reportFresh.scenes === 16 && shots.length === 40,
      chapter_count_matches_scenes: reportFresh.chapters.length === 16 && (tl.chapters || []).length === 16,
      title_and_end_cards: firstCard?.text === 'Paper Lanterns' && firstCard?.sub === 'Episode One — The Lantern That Waited'
        && lastCard?.text === 'To Be Continued' && lastCard?.sub === 'Paper Lanterns — Episode One',
      first_segment_kind_title: segs[0].kind === 'title' && segs[0].id === 'title' && segs[0].duration === 3,
      last_segment_kind_credits: segs[segs.length - 1].kind === 'credits' && segs[segs.length - 1].id === 'end_card' && segs[segs.length - 1].duration === 4,
      series_cast_merged_into_timeline: ['hina', 'sora', 'narrator'].every((id) => tl.cast[id] && tl.cast[id].voice) && !!state.project.style && !!state.project.creative?.pack,
      provider_counts: providerCounts,
      dialogue_words: dialogueWords,
      sfx_events_match_timeline: tl.sfx.length === 27 && reportFresh.sfxEvents === 27,
      cues_match_timeline: tl.cues.length === 30 && reportFresh.cues === 30,
    },
  };
}

// ------------------------------------------------------------------ 2. MuxGuard tiny real mux
{
  const tmpDir = path.join(OUT, '.phase3_mux_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const outMp4 = path.join(tmpDir, 'mux_guard_tiny.mp4');
  const statsFile = path.join(tmpDir, 'mux_guard_tiny_stats.json');
  for (const f of [outMp4, statsFile]) if (fs.existsSync(f)) fs.rmSync(f);
  const args = ['bin/lumen', 'render', 'afterglow', '--from', '0', '--to', '0.12', '--out', outMp4, '--no-subs', '--workers', '1', '--stats', statsFile];
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const wall = round((Date.now() - t0) / 1000, 2);
  if (r.status !== 0) throw new Error(`MuxGuard tiny render failed:\n${r.stdout}\n${r.stderr}`);
  const stats = JSON.parse(fs.readFileSync(statsFile, 'utf8'));
  const probe = ffprobe(outMp4);
  const summary = summariseProbe(probe);
  result.mux_guard_tiny_real_mux = {
    command: `node ${args.map((a) => (a.startsWith(ROOT) ? path.relative(ROOT, a) : a)).join(' ')}`,
    exit_code: r.status,
    wall_seconds: wall,
    requested: { from: 0, to: 0.12, fps: 24, expected_frames: 3, source: 'afterglow (19.8 s master audio)' },
    stats: {
      frames: stats.frames, fps: stats.fps, from: stats.from, to: stats.to, sink: stats.sink, workers: stats.workers,
      mux_audio_guard: stats.mux_audio_guard || null,
      output: stats.output || null,
    },
    ffprobe: summary,
    checks: {
      audio_guard_present: !!stats.mux_audio_guard,
      audio_guard_padded: !!stats.mux_audio_guard && stats.mux_audio_guard.pad_seconds > 0,
      video_frames_kept: summary.video?.frames === 3 && stats.frames === 3,
      duration_covers_three_frames: summary.duration_s >= 0.125 - 0.003,
    },
    note: 'Short audio is padded before -shortest so the final video frame is not dropped; output kept in scratch and removed after probing.',
  };
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// ------------------------------------------------------------------ 3. pilot build & artifacts
{
  const t0 = Date.now();
  const chk = spawnSync(process.execPath, ['bin/lumen', 'check', 'paper_lanterns_ep1', '--strict'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const chkOut = chk.stdout + chk.stderr;
  const strictCheck = {
    command: 'node bin/lumen check paper_lanterns_ep1 --strict',
    exit_code: chk.status,
    wall_seconds: round((Date.now() - t0) / 1000, 2),
    ...(parsePassLine(chkOut) || { verdict: null }),
  };

  const mp4 = path.join(PILOT, 'paper_lanterns_ep1.mp4');
  const master = path.join(PILOT, 'audio', 'paper_lanterns_ep1_master.wav');
  const posterPng = path.join(PILOT, 'poster.png');
  const posterJpg = path.join(PILOT, 'poster.jpg');
  const srt = path.join(PILOT, 'paper_lanterns_ep1.srt');
  const reportFile = path.join(PILOT, 'reports', 'episode.json');
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
  const probe = ffprobe(mp4);
  const renderReport = JSON.parse(fs.readFileSync(path.join(PILOT, 'reports', 'render.json'), 'utf8'));
  const audioReport = JSON.parse(fs.readFileSync(path.join(PILOT, 'audio', 'audio_report.json'), 'utf8'));
  const voiceMeta = JSON.parse(fs.readFileSync(path.join(PILOT, 'audio', 'voice_meta.json'), 'utf8'));
  const voiceManifest = JSON.parse(fs.readFileSync(path.join(PILOT, 'audio', 'voice_manifest.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(PILOT, 'build_manifest.json'), 'utf8'));
  const timelineBase = JSON.parse(fs.readFileSync(path.join(PILOT, 'timeline.base.json'), 'utf8'));
  const artifact = (rel) => {
    const abs = path.join(PILOT, rel);
    return fs.existsSync(abs) ? { path: `out/paper_lanterns_ep1/${rel}`, bytes: fs.statSync(abs).size, sha256: shaFile(abs) } : null;
  };
  const stages = Object.fromEntries(Object.entries(manifest.stages || {}).map(([k, v]) => [k, {
    seconds: v.seconds, fingerprint16: String(v.fingerprint || '').slice(0, 16), outputs: (v.outputs || []).length,
    outputs_exist: (v.outputs || []).every((o) => o.exists !== false),
  }]));
  const stageSeconds = Object.fromEntries(Object.entries(stages).map(([k, v]) => [k, v.seconds]));
  const stills = fs.existsSync(path.join(PILOT, 'stills')) ? fs.readdirSync(path.join(PILOT, 'stills')).filter((f) => f.endsWith('.jpg')).sort() : [];
  const srtCues = fs.readFileSync(srt, 'utf8').trim().split(/\r?\n\r?\n/).length;
  const voiceCues = Object.entries(voiceMeta.cues || {}).map(([id, c]) => ({
    id, provider: c.provider, providerVersion: c.providerVersion, voice: c.spec?.voice, speed: c.spec?.speed,
    alignment: c.alignment, synth_seconds: c.synth_seconds, key8: String(c.key || '').slice(0, 8),
    duration: round(voiceManifest.cues?.[id]?.duration, 3),
  }));
  const providerCounts = {};
  let speechSeconds = 0;
  for (const c of voiceCues) { providerCounts[c.provider] = (providerCounts[c.provider] || 0) + 1; speechSeconds += Number(c.duration || 0); }
  const snrValues = (audioReport.scenes || []).flatMap((s) => (s.dialogue || []).map((d) => d.snr_db));
  const musicLevels = (audioReport.scenes || []).map((s) => s.music_db);
  const summary = summariseProbe(probe);
  const summaryFrames = summary.video?.frames;
  const before = { mp4: artifact('paper_lanterns_ep1.mp4'), master: artifact('audio/paper_lanterns_ep1_master.wav'), poster: artifact('poster.png') };

  // cached rebuild (no re-synthesis; hashes must stay identical)
  const c0 = Date.now();
  const cached = spawnSync(process.execPath, ['bin/lumen', 'build', 'paper_lanterns_ep1', '--strict-check', '--workers', '2', '--streaming'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const cachedWall = round((Date.now() - c0) / 1000, 2);
  if (cached.status !== 0) throw new Error(`cached rebuild failed:\n${cached.stdout}\n${cached.stderr}`);
  const cachedOut = cached.stdout + cached.stderr;
  const completeMatch = /paper_lanterns_ep1 complete in ([\d.]+)s/.exec(cachedOut);
  const cachedStages = [...cachedOut.matchAll(/✓ (\w+) cached/g)].map((m) => m[1]);
  const cachedCheck = parsePassLine(cachedOut);
  const after = { mp4: artifact('paper_lanterns_ep1.mp4'), master: artifact('audio/paper_lanterns_ep1_master.wav'), poster: artifact('poster.png') };

  result.pilot_episode = {
    project: { slug: state.project.slug, title: state.project.title, logline: state.project.logline },
    observed_cold_build: OBSERVED_COLD_BUILD,
    strict_check: strictCheck,
    layout: {
      format: summary.video ? { width: summary.video.width, height: summary.video.height, fps: summary.video.fps } : null,
      duration_s: summary.duration_s,
      frames_ffprobe: summaryFrames,
      frames_requested: renderReport.frames,
      frame_count_match: summaryFrames === renderReport.frames && renderReport.frames === 4320,
      episode_report: {
        duration: report.duration, frames: report.frames, targetDuration: report.targetDuration,
        scenes: report.scenes, shots: report.shots, cues: report.cues, sfxEvents: report.sfxEvents, chapters: report.chapters,
        segments: report.segments.length,
      },
    },
    artifacts: {
      mp4: artifact('paper_lanterns_ep1.mp4'),
      master_wav: artifact('audio/paper_lanterns_ep1_master.wav'),
      poster_png: artifact('poster.png'),
      poster_jpg: artifact('poster.jpg'),
      srt: { ...(artifact('paper_lanterns_ep1.srt') || {}), cues: srtCues },
      studio_bundle: artifact('studio/studio.bundle.js'),
      stills: { count: stills.length, files: stills },
      frames_dir: fs.existsSync(path.join(PILOT, 'frames')) ? fs.readdirSync(path.join(PILOT, 'frames')).length : null,
      episode_report: artifact('reports/episode.json'),
    },
    ffprobe: summary,
    render: {
      scheduler: renderReport.scheduler, sink: renderReport.sink, workers: renderReport.workers,
      frames: renderReport.frames, fps: renderReport.fps, scale: renderReport.scale,
      capture_seconds: renderReport.capture_seconds, effective_fps: renderReport.effective_fps,
      workers_stats: renderReport.workers_stats,
      encode: renderReport.encode,
      wall_to_capture_ratio: null, // filled below from observed cold build if present
    },
    audio: {
      build_seconds: audioReport.build_seconds, duration_s: audioReport.duration,
      sample_rate: audioReport.sampleRate, channels: audioReport.channels,
      premix_peak: audioReport.premix_peak, final_ebur128: audioReport.final_ebur128,
      mean_dialogue_snr_db: audioReport.mean_dialogue_snr_db, targets: audioReport.targets,
      scenes: (audioReport.scenes || []).length, sfx_events: (audioReport.sfx_events || []).length,
      music_levels_db: { min: round(Math.min(...musicLevels), 2), max: round(Math.max(...musicLevels), 2), spread: round(Math.max(...musicLevels) - Math.min(...musicLevels), 2) },
      dialogue_snr_db: { min: round(Math.min(...snrValues), 2), max: round(Math.max(...snrValues), 2), mean: round(snrValues.reduce((a, b) => a + b, 0) / snrValues.length, 2), cues: snrValues.length },
    },
    voices: {
      providers: voiceMeta.providers, provider_counts: providerCounts,
      cues: voiceCues.length, speech_seconds: round(speechSeconds, 2),
      total_synth_seconds: round(voiceCues.reduce((n, c) => n + Number(c.synth_seconds || 0), 0), 2),
      mean_synth_seconds_per_cue: round(voiceCues.reduce((n, c) => n + Number(c.synth_seconds || 0), 0) / voiceCues.length, 2),
      provider_versions: [...new Set(voiceCues.map((c) => c.providerVersion).filter(Boolean))].sort(),
    },
    production_wall: {
      timeline_scenes: timelineBase.scenes?.length, timeline_shots: timelineBase.scenes?.reduce((n, s) => n + s.shots.length, 0),
      timeline_cues: timelineBase.cues?.length, timeline_sfx: timelineBase.sfx?.length,
    },
    build_manifest: { version: manifest.version, updatedAt: manifest.updatedAt, stages },
    cached_rebuild: {
      command: 'node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2 --streaming',
      exit_code: cached.status,
      engine_reported_seconds: completeMatch ? Number(completeMatch[1]) : null,
      wall_seconds: cachedWall,
      stages_cached: cachedStages,
      all_seven_cached: cachedStages.length === 7,
      strict_check_included: cachedCheck,
      hashes_unchanged: before.mp4.sha256 === after.mp4.sha256 && before.master.sha256 === after.master.sha256 && before.poster.sha256 === after.poster.sha256,
      sha256_after: after,
    },
  };
  const obs = result.pilot_episode.observed_cold_build;
  result.pilot_episode.render.wall_to_capture_ratio = obs.wall_seconds ? round(obs.wall_seconds / renderReport.capture_seconds, 2) : null;
  result.pilot_episode.throughput = {
    frames_per_second_end_to_end: obs.wall_seconds ? round(4320 / obs.wall_seconds, 2) : null,
    capture_effective_fps: renderReport.effective_fps,
    render_share_of_wall_pct: obs.wall_seconds ? pct(renderReport.capture_seconds, obs.wall_seconds) : null,
    pixel_ratio_vs_720p: round((1920 * 1080) / (1280 * 720), 2),
    frames_ratio_vs_phase2_pilot: round(4320 / 1135, 2),
  };
  // keep stage seconds in sync between observed cold run and manifest (cached rebuild reads manifest)
  result.pilot_episode.manifest_stage_seconds = stageSeconds;
}

// ------------------------------------------------------------------ 4. core tests
{
  const files = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `tests/${f}`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--test', ...files], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const out = r.stdout + r.stderr;
  const pick = (label) => { const m = new RegExp(`ℹ ${label} (\\d+)`).exec(out); return m ? Number(m[1]) : null; };
  result.core_tests = {
    command: 'node --test tests/*.test.mjs',
    files,
    exit_code: r.status,
    tests: pick('tests'), pass: pick('pass'), fail: pick('fail'),
    cancelled: pick('cancelled'), skipped: pick('skipped'), todo: pick('todo'),
    wall_seconds: round((Date.now() - t0) / 1000, 2),
    duration_ms: pick('duration_ms'),
  };
}

// ------------------------------------------------------------------ 5. legacy guard
const PUBLISHED = {
  'out/the_last_light.mp4': '85c67aa3e98e947442a5facb4016e5d66f9087a6b8d901a0d38225b6c2f4e819',
  'out/audio/the_last_light_master.wav': '4f936e285d50117df37eee2d6f3ae916c7fbe9eaccfa01caab55b8627acbdf0f',
  'out/audio/premaster.wav': 'ea379971f4977a87e1bb75f0b6030c45cbe902cbe7b5fa76f6e832379561966b',
  'out/signal/signal.mp4': '0c3e22172d248eb65a7314e01a98a93236e1e9adcc61e23e705f6ab0ab231ab9',
  'out/signal/audio/signal_master.wav': '7ebc27c5910433f1d3c660182782ca92335fa7b2c6514a0581d5624ed62638e5',
};
result.legacy_guard = { published_sha256: {}, commands: {} };
for (const [rel, expected] of Object.entries(PUBLISHED)) {
  const abs = path.join(ROOT, rel);
  const rec = { exists: fs.existsSync(abs), expected, actual: null, match: false, bytes: null };
  if (rec.exists) { rec.actual = shaFile(abs); rec.bytes = fs.statSync(abs).size; rec.match = rec.actual === expected; }
  result.legacy_guard.published_sha256[rel] = rec;
}
const legacyChecks = [
  ['tools_test_strict', ['tools/test.js', '--strict']],
  ['signal_strict', ['bin/lumen', 'check', 'signal', '--strict']],
  ['the_last_light', ['bin/lumen', 'check', 'the_last_light']],
  ['afterglow_strict', ['bin/lumen', 'check', 'afterglow', '--strict']],
  ['paper_lanterns_strict', ['bin/lumen', 'check', 'paper_lanterns', '--strict']],
];
for (const [name, args] of legacyChecks) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const out = r.stdout + r.stderr;
  result.legacy_guard.commands[name] = {
    command: `node ${args.join(' ')}`, exit_code: r.status,
    wall_seconds: round((Date.now() - t0) / 1000, 2),
    ...(parsePassLine(out) || { verdict: null }),
  };
}
result.legacy_guard.commands.paper_lanterns_ep1_strict = {
  ...result.pilot_episode.strict_check,
  note: 'same run recorded in pilot_episode.strict_check',
};
result.legacy_guard.all_published_hashes_match = Object.values(result.legacy_guard.published_sha256).every((r) => r.match);

const outFile = path.join(OUT, 'phase3_episode.json');
fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log(`wrote out/experiments/phase3_episode.json (${fs.statSync(outFile).size} bytes)`);
console.log(JSON.stringify({
  episode: result.episode_compiler.report,
  assertions: result.episode_compiler.assertions,
  mux_guard: { checks: result.mux_guard_tiny_real_mux.checks, guard: result.mux_guard_tiny_real_mux.stats.mux_audio_guard, ffprobe: result.mux_guard_tiny_real_mux.ffprobe },
  pilot: {
    strict: result.pilot_episode.strict_check,
    layout: result.pilot_episode.layout,
    artifacts: { mp4: result.pilot_episode.artifacts.mp4?.bytes, master: result.pilot_episode.artifacts.master_wav?.bytes, stills: result.pilot_episode.artifacts.stills.count, srt_cues: result.pilot_episode.artifacts.srt?.cues },
    render: { capture: result.pilot_episode.render.capture_seconds, fps: result.pilot_episode.render.effective_fps, workers_stats: result.pilot_episode.render.workers_stats },
    audio: { ebu: result.pilot_episode.audio.final_ebur128, snr: result.pilot_episode.audio.mean_dialogue_snr_db },
    voices: { counts: result.pilot_episode.voices.provider_counts, speech_s: result.pilot_episode.voices.speech_seconds, total_synth_s: result.pilot_episode.voices.total_synth_seconds },
    cached_rebuild: result.pilot_episode.cached_rebuild,
    cold: result.pilot_episode.observed_cold_build,
    throughput: result.pilot_episode.throughput,
  },
  core_tests: result.core_tests,
  legacy: {
    hashes_all_match: result.legacy_guard.all_published_hashes_match,
    commands: Object.fromEntries(Object.entries(result.legacy_guard.commands).map(([k, v]) => [k, { verdict: v.verdict, passed: v.passed, failed: v.failed, skipped: v.skipped }])),
  },
}, null, 1));
