#!/usr/bin/env node
// Lumen — general code-only SVG film system CLI.
//
//   lumen projects [--json]
//   lumen new <slug> [--title T]      scaffold projects/<slug> from the creative kit template
//   lumen import <file.fountain>      import a Fountain screenplay subset -> projects/<slug>
//   lumen animatic <slug> [--out FILE] [--fps N] [--scale S] low-res timing preview (12fps)
//   lumen doctor [--json]             inspect local toolchain (node/python/ffmpeg/chrome/TTS/fonts)
//   lumen build <slug> [--out DIR] [--workers N] [--streaming] [--force|--no-cache]
//                      [--force-voice] [--skip-render|--skip-stills|--skip-studio|--skip-srt|--skip-audio|--skip-voice]
//                      [--only stage,stage,...] [--strict-check] [--no-mux]
//   lumen render <slug> [--out FILE] [--from T] [--to T] [--scale S] [--workers N] [--streaming]
//                       [--no-mux] [--no-subs] [--crf N] [--preset NAME] [--quality N] [--format jpeg|png]
//   lumen voice <slug> [--out DIR] [--force] [--only c01,c02]
//   lumen audio <slug> [--out DIR] [--use-cache] [--force-voice]
//   lumen stills <slug> [t...] [--out DIR] [--scale S] [--nosubs] [--name PREFIX] [--dir DIR]
//   lumen serve <slug> [--out DIR] [--port 4321] [--host 127.0.0.1] [--no-build]
//   lumen check <slug> [--strict] [--only timeline,svg,voice,audio,delivery,build] [--out DIR]
//   lumen voices [providers|list|pull ...] [--provider P] [--lang L] [--installed] [--json]
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { loadProject, saveTimelineBase, REPO_ROOT } from './core/project.js';
import { fingerprintOf, loadBuildManifest, saveBuildManifest, stageFresh, recordStage } from './core/cache.js';
import { writeSrt } from './core/srt.js';
import { renderStills } from './render/stills.js';
import { renderProject } from './render/engine.js';
import { buildStudio } from './studio/build.js';
import { attachShutdown } from './studio/server.js';
import { runChecks } from './checks.js';
import { scaffoldProject, scaffoldFromKit, doctorReport } from './creative/scaffold.js';
import { parseFountain } from './creative/fountain.js';
import { buildEpisodeReport } from './creative/episode.js';

const PYTHON = process.env.LUMEN_PYTHON || 'python3';
const ALL_STAGES = ['compile', 'voice', 'audio', 'studio', 'srt', 'stills', 'render'];
const BOOL_FLAGS = new Set([
  'force', 'no-cache', 'force-voice', 'skip-render', 'skip-stills', 'skip-studio', 'skip-srt',
  'skip-audio', 'skip-voice', 'strict', 'strict-check', 'streaming', 'no-mux', 'no-subs',
  'no-build', 'json', 'installed', 'use-cache', 'help', 'jpg',
]);

const USAGE = `Lumen — code-only SVG film system

Usage:  lumen <command> [project] [options]

Commands:
  projects                         list available projects
  new <slug> [--title T]           scaffold projects/<slug> from the creative kit template
  import <file.fountain>           import a Fountain screenplay subset -> projects/<slug>
  animatic <slug>                  fast low-res timing preview (12 fps, half scale, audio muxed)
      --out FILE --fps N --scale S --crf N --preset NAME --quality N --workers N
      --no-mux --no-subs
  episode <slug> [--json]          write/print episode segment and chapter report
  doctor [--json]                  check local toolchain (node/python/ffmpeg/chrome/TTS/fonts)
  build <slug> [stages...]         compile -> voice -> audio -> studio -> srt -> stills -> render
      --out DIR                    output directory (defaults to the project's outDir)
      --workers N                  render workers (default 2)
      --streaming                  stream rendered frames directly into ffmpeg
      --force                      ignore stage fingerprints and re-synthesize voices
      --no-cache                   ignore stage fingerprints (reuse cached TTS takes)
      --force-voice                re-synthesize voices even if fingerprints match
      --skip-<stage>               skip render | stills | studio | srt | audio | voice
      --only a,b,c                 run only the named stages
      --no-mux                     render video without the soundtrack
      --strict-check               run "lumen check --strict" after building
  render <slug>                    render an MP4 (optionally a time slice) with the v2 engine
      --out FILE --from T --to T --scale S --workers N --streaming --no-mux --no-subs
      --crf N --preset NAME --format jpeg|png --quality N
  voice <slug> [--force] [--only c01,c02] [--out DIR]
  audio <slug> [--use-cache] [--force-voice] [--out DIR]
  stills <slug> [t...] [--scale S] [--nosubs] [--name PREFIX] [--dir DIR] [--out DIR]
  serve <slug> [--port 4321] [--host 127.0.0.1] [--no-build] [--out DIR]
  check <slug> [--strict] [--only timeline,svg,voice,audio,delivery,build] [--out DIR]
  voices [providers|list|pull provider:voice] [--provider P] [--lang L] [--installed] [--json]
`;

function parseArgs(argv) {
  const pos = [];
  const o = { _: pos };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (a === '-h') { o.help = true; continue; }
    if (a === '-f') { o.force = true; continue; }
    if (a.startsWith('--')) {
      let key = a.slice(2);
      let val;
      const eq = key.indexOf('=');
      if (eq >= 0) { val = key.slice(eq + 1); key = key.slice(0, eq); }
      if (val === undefined) {
        if (BOOL_FLAGS.has(key)) val = true;
        else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) val = argv[++i];
        else val = true;
      }
      o[key] = val;
    } else pos.push(a);
  }
  return o;
}

function absOut(args) {
  if (!args.out) return undefined;
  return path.resolve(process.cwd(), String(args.out));
}

function toolVersion(cmd) {
  try {
    const r = spawnSync(cmd, ['-version'], { encoding: 'utf8' });
    return (r.stdout || '').split('\n')[0].trim();
  } catch { return ''; }
}

function ensureAudioConfig(state) {
  const file = path.join(state.paths.reportsDir, 'audio_config.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const cfg = {
    slug: state.project.slug,
    projectDir: state.dir,
    audio: state.project.audio || {},
    tts: state.project.tts || {},
  };
  fs.writeFileSync(file, JSON.stringify(cfg, null, 1));
  return file;
}

function runPython(args, label) {
  if (label) console.log(`  › ${label}`);
  const r = spawnSync(PYTHON, args, {
    cwd: REPO_ROOT, stdio: 'inherit',
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${label || args.slice(0, 2).join(' ')} failed (exit ${r.status})`);
  return r;
}

function pngToJpg(png, jpg) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', png, '-q:v', '2', jpg], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg PNG→JPG failed for ${path.basename(png)}`);
}

function tcName(t) {
  return parseFloat(String(t)).toFixed(2).padStart(5, '0');
}

// ---------------------------------------------------------------- fingerprints
function compileFingerprint(state) {
  const extra = [
    ...(state.project.fingerprint?.compile || []),
    ...(state.project.fingerprint?.extra || []),
  ];
  const trees = [state.dir, 'lumen/core', 'lumen/packs', 'lumen/creative', 'src/art', 'src/film', ...extra];
  return fingerprintOf({ json: { fpVersion: 2 }, trees }, state.root);
}

function runtimePaths(state) {
  const ttsCfg = { ...(state.project.tts || {}), ...((state.project.audio?.voice?.runtime) || {}) };
  const toolsDir = ttsCfg.toolsDir || process.env.LUMEN_TOOLS_DIR || path.join(state.root, '.tools');
  const voicesDir = ttsCfg.voicesDir || path.join(toolsDir, 'voices');
  return {
    toolsDir,
    voicesDir,
    piperDir: ttsCfg.piperDir || path.join(voicesDir, 'piper'),
    kokoroModel: ttsCfg.kokoroModel || path.join(voicesDir, 'kokoro', 'kokoro-v1.0.onnx'),
    kokoroVoices: ttsCfg.kokoroVoices || path.join(voicesDir, 'kokoro', 'voices-v1.0.bin'),
  };
}

function castVoiceSpecs(baseTl) {
  const out = [];
  for (const [, prof] of Object.entries(baseTl.cast || {})) {
    if (!prof || prof.silent) continue;
    const v = prof.voice;
    let spec;
    if (v && typeof v === 'object') spec = { provider: v.provider || 'flite', ...v };
    else spec = { provider: prof.provider || 'flite', voice: v };
    out.push(spec);
  }
  return out;
}

function voiceFingerprint(state, compileFp) {
  const basePath = state.paths.timelineBase;
  const base = fs.existsSync(basePath) ? JSON.parse(fs.readFileSync(basePath, 'utf8')) : { cast: {} };
  const rp = runtimePaths(state);
  const specs = castVoiceSpecs(base);
  const piper = [...new Set(specs.filter((s) => s.provider === 'piper' && s.voice).map((s) => s.voice))].sort();
  const needKokoro = specs.some((s) => s.provider === 'kokoro');
  const files = ['lumen/audio/voice.py'];
  for (const vid of piper) {
    files.push(path.join(rp.piperDir, `${vid}.onnx`));
    files.push(path.join(rp.piperDir, `${vid}.onnx.json`));
  }
  if (needKokoro) files.push(rp.kokoroModel, rp.kokoroVoices);
  return fingerprintOf({
    strings: [compileFp, toolVersion('ffmpeg')],
    json: {
      slug: state.project.slug,
      voice: state.project.audio?.voice || {},
      tts: state.project.tts || {},
      providers: specs.map((s) => `${s.provider}:${s.voice ?? ''}`).sort(),
      piper, needKokoro,
    },
    files,
    trees: ['lumen/audio/tts'],
  }, state.root);
}

function audioFingerprint(state, compileFp, voiceFp) {
  return fingerprintOf({
    strings: [compileFp, voiceFp, toolVersion('ffmpeg')],
    json: { slug: state.project.slug, audio: state.project.audio || {} },
    files: [state.paths.timelineBase, state.paths.voiceManifest],
    trees: [state.dir, 'lumen/audio'],
  }, state.root);
}

function studioFingerprint(state, compileFp, voiceFp) {
  return fingerprintOf({
    strings: [compileFp, voiceFp],
    json: {
      slug: state.project.slug, title: state.project.title || state.project.slug,
      logline: state.project.logline || '', delivery: state.project.delivery || {},
      studio: state.project.studio || {}, style: state.project.style || {},
    },
    files: [
      state.paths.voiceManifest,
      'lumen/render/runtime.js', 'lumen/render/bundle.js', 'studio/index.html', 'src/studio/main.js',
    ],
    trees: [state.dir, 'lumen/studio'],
  }, state.root);
}

function srtFingerprint(state, compileFp, voiceFp) {
  return fingerprintOf({
    strings: [compileFp, voiceFp],
    files: [state.paths.timelineBase, state.paths.voiceManifest, 'lumen/core/srt.js'],
  }, state.root);
}

function stillsFingerprint(state, compileFp, voiceFp) {
  return fingerprintOf({
    strings: [compileFp, voiceFp],
    json: { style: state.project.style || {}, delivery: state.project.delivery || {} },
    files: [state.paths.voiceManifest, 'lumen/render/stills.js', 'lumen/core/compose.js', 'lumen/core/svg.js'],
    trees: [state.dir],
  }, state.root);
}

function renderFingerprint(state, compileFp, voiceFp, audioFp, opts) {
  return fingerprintOf({
    strings: [compileFp, voiceFp, audioFp, toolVersion('ffmpeg'), toolVersion('google-chrome')],
    json: {
      fps: opts.fps, scale: opts.scale, format: opts.format, quality: opts.quality,
      subtitles: opts.subtitles, crf: opts.crf, preset: opts.preset, mux: opts.mux,
    },
    files: [state.paths.voiceManifest],
    trees: ['lumen/render', 'lumen/core'],
  }, state.root);
}

// ---------------------------------------------------------------- commands
async function cmdProjects(args) {
  const projRoot = path.join(REPO_ROOT, 'projects');
  const dirs = fs.existsSync(projRoot)
    ? fs.readdirSync(projRoot, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(projRoot, e.name, 'project.mjs'))).map((e) => e.name).sort()
    : [];
  const rows = [];
  for (const d of dirs) {
    try {
      const st = await loadProject(d);
      rows.push({
        slug: st.project.slug,
        title: st.project.title || st.project.slug,
        resolution: `${st.tl.meta.width}x${st.tl.meta.height}`,
        fps: st.tl.meta.fps,
        duration: st.tl.duration,
        scenes: st.tl.scenes.length,
        shots: st.tl.scenes.reduce((n, s) => n + s.shots.length, 0),
        cues: st.tl.cues.length,
        outDir: path.relative(REPO_ROOT, st.outDir).split(path.sep).join('/') || '.',
        built: fs.existsSync(st.paths.mp4),
      });
    } catch (e) {
      rows.push({ slug: d, error: e.message });
    }
  }
  if (args.json) { console.log(JSON.stringify(rows, null, 1)); return 0; }
  console.log(`${'slug'.padEnd(16)} ${'title'.padEnd(18)} ${'size'.padEnd(9)} ${'fps'.padEnd(4)} ${'dur'.padEnd(7)} ${'sc/sh'.padEnd(6)} ${'cues'.padEnd(5)} ${'outDir'.padEnd(12)} built`);
  for (const r of rows) {
    if (r.error) { console.log(`${r.slug.padEnd(16)} ERROR: ${r.error}`); continue; }
    console.log(`${r.slug.padEnd(16)} ${String(r.title).padEnd(18)} ${r.resolution.padEnd(9)} ${String(r.fps).padEnd(4)} ${String(r.duration + 's').padEnd(7)} ${(r.scenes + '/' + r.shots).padEnd(6)} ${String(r.cues).padEnd(5)} ${r.outDir.padEnd(12)} ${r.built ? 'yes' : 'no'}`);
  }
  return 0;
}

async function cmdNew(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen new <slug> [--title T]');
  const dir = path.join(REPO_ROOT, 'projects', String(slug));
  const res = scaffoldProject(dir, { slug: String(slug), title: args.title ? String(args.title) : undefined });
  console.log(`[new] ${res.slug} — ${res.title}`);
  console.log(`  created ${path.relative(REPO_ROOT, res.dir) || '.'}/ (${res.files.join(', ')})`);
  console.log(`  edit ${path.relative(REPO_ROOT, path.join(res.dir, 'creative.mjs'))}, then:`);
  console.log(`    lumen stills ${res.slug} --nosubs   # quick look frames`);
  console.log(`    lumen build ${res.slug} --strict-check`);
  return 0;
}

async function cmdImport(args) {
  const file = args._[0];
  if (!file) throw new Error('usage: lumen import <file.fountain>');
  const src = path.resolve(process.cwd(), String(file));
  if (!fs.existsSync(src)) throw new Error(`screenplay not found: ${src}`);
  const kit = parseFountain(fs.readFileSync(src, 'utf8'));
  const dest = path.join(REPO_ROOT, 'projects', kit.slug);
  const res = scaffoldFromKit(dest, kit);
  console.log(`[import] ${res.slug} — ${res.title} (${kit.scenes.length} scene(s), ${Object.keys(kit.cast).length} character(s))`);
  console.log(`  created ${path.relative(REPO_ROOT, res.dir) || '.'}/ (${res.files.join(', ')})`);
  for (const w of kit.warnings || []) console.log(`  warning: ${w}`);
  if (kit.logline) console.log(`  logline: ${kit.logline}`);
  console.log(`  next:`);
  console.log(`    lumen animatic ${res.slug}`);
  console.log(`    lumen stills ${res.slug} --nosubs`);
  console.log(`    lumen build ${res.slug} --strict-check`);
  return 0;
}

async function cmdAnimatic(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen animatic <slug> [--out FILE] [--fps N] [--scale S]');
  const state = await loadProject(slug);
  const dir = path.join(state.outDir, 'animatic');
  const out = args.out ? path.resolve(process.cwd(), String(args.out)) : path.join(dir, `${slug}_animatic.mp4`);
  const animaticDir = path.dirname(out);
  fs.mkdirSync(animaticDir, { recursive: true });
  const opts = {
    fps: args.fps !== undefined ? parseInt(args.fps, 10) || 12 : 12,
    scale: args.scale !== undefined ? Number(args.scale) : 0.5,
    quality: args.quality !== undefined ? parseInt(args.quality, 10) : 80,
    crf: args.crf !== undefined ? parseInt(args.crf, 10) : 30,
    preset: args.preset || 'veryfast',
    format: 'jpeg',
    streaming: true,
    workers: parseInt(args.workers || '2', 10) || 2,
    mux: !args['no-mux'],
    subtitles: !args['no-subs'],
    audioPath: state.paths.masterWav,
    framesDir: path.join(animaticDir, 'frames'),
    out,
    statsPath: path.join(animaticDir, 'animatic_report.json'),
  };
  await renderProject(state, opts);
  return 0;
}

async function cmdEpisode(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen episode <slug> [--json]');
  const state = await loadProject(slug, absOut(args) ? { outDir: absOut(args) } : {});
  if (!state.project.episode) throw new Error(`project "${state.project.slug}" is not an episode (no project.episode descriptor)`);
  const report = buildEpisodeReport(state.tl, state.project.episode, state.project);
  fs.mkdirSync(path.dirname(state.paths.episodeReport), { recursive: true });
  fs.writeFileSync(state.paths.episodeReport, JSON.stringify(report, null, 1));
  if (args.json) { console.log(JSON.stringify(report, null, 1)); return 0; }
  console.log(`[episode] ${report.slug} — ${report.title}`);
  console.log(`  ${report.duration}s, ${report.frames} frames, ${report.format.width}x${report.format.height} @ ${report.format.fps} fps, ${report.scenes} scenes, ${report.shots} shots, ${report.cues} cues`);
  for (const s of report.segments) {
    console.log(`  ${String(s.start).padStart(7)}–${String(s.end).padEnd(7)} ${s.kind.padEnd(9)} ${s.id.padEnd(14)} ${String(s.duration).padEnd(7)} ${s.title}`);
  }
  console.log(`  chapters: ${report.chapters.length} -> ${path.relative(state.root, state.paths.episodeReport)}`);
  return 0;
}

async function cmdDoctor(args) {
  const report = doctorReport({ root: REPO_ROOT });
  if (args.json) { console.log(JSON.stringify(report, null, 1)); return report.ok ? 0 : 1; }
  console.log('[doctor] local toolchain');
  for (const c of report.checks) {
    const mark = c.ok ? '✓' : c.required ? '✗' : '~';
    console.log(`  ${mark} ${c.name} — ${c.detail}`);
  }
  console.log(report.ok ? '\nOK — required toolchain present' : '\nMISSING required tools (see ✗ above)');
  return report.ok ? 0 : 1;
}

function wantStage(args, name) {
  if (args[`skip-${name}`]) return false;
  if (args.only) {
    const list = String(args.only).split(',').map((s) => s.trim()).filter(Boolean);
    for (const s of list) if (!ALL_STAGES.includes(s)) throw new Error(`unknown stage in --only: ${s} (valid: ${ALL_STAGES.join(', ')})`);
    return list.includes(name);
  }
  return true;
}

async function cmdBuild(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen build <slug> [options]');
  const outKey = absOut(args);
  const loadOpts = outKey ? { outDir: outKey } : {};
  let state = await loadProject(slug, loadOpts);
  fs.mkdirSync(state.outDir, { recursive: true });
  const manifestPath = state.paths.buildManifest;
  const manifest = loadBuildManifest(manifestPath);
  const forceAll = !!args.force || !!args['no-cache'];
  const forceVoice = !!args['force-voice'] || !!args.force;
  const workers = parseInt(args.workers || '2', 10) || 2;
  const streaming = !!args.streaming;
  const tAll = Date.now();
  const timings = [];
  const logStages = [];

  const stage = async (name, fp, outputs, fn, extra = {}) => {
    if (!extra.force && !forceAll && stageFresh(manifest, name, fp, state.outDir)) {
      const rec = manifest.stages[name];
      console.log(`[build] ✓ ${name} cached (${rec.outputs.length} outputs)`);
      timings.push({ stage: name, seconds: 0, cached: true });
      logStages.push({ stage: name, cached: true, seconds: 0 });
      return false;
    }
    console.log(`\n[build] ▸ ${name}`);
    const t0 = Date.now();
    const res = await fn();
    const sec = +((Date.now() - t0) / 1000).toFixed(2);
    recordStage(manifest, name, fp, state.outDir, outputs(), { seconds: sec, ...(res && res.meta ? res.meta : {}) });
    saveBuildManifest(manifestPath, manifest);
    console.log(`[build] ✓ ${name} in ${sec}s`);
    timings.push({ stage: name, seconds: sec, cached: false });
    logStages.push({ stage: name, cached: false, seconds: sec });
    return true;
  };

  const reload = async () => { state = await loadProject(slug, loadOpts); return state; };

  // ---- 1. compile
  const writeEpisodeReport = () => {
    if (!state.project.episode) return null;
    const rep = buildEpisodeReport(state.tl, state.project.episode, state.project);
    fs.mkdirSync(path.dirname(state.paths.episodeReport), { recursive: true });
    fs.writeFileSync(state.paths.episodeReport, JSON.stringify(rep, null, 1));
    return rep;
  };
  const compileOutputs = () => [state.paths.timelineBase, ...(state.project.episode ? [state.paths.episodeReport] : [])];
  let compileFp = compileFingerprint(state);
  if (wantStage(args, 'compile')) {
    await stage('compile', compileFp, compileOutputs, async () => {
      const base = saveTimelineBase(state);
      console.log(`  timeline: ${base.duration}s, ${base.scenes.length} scenes, ${base.cues.length} cues, ${base.sfx.length} sfx`);
      const rep = writeEpisodeReport();
      if (rep) console.log(`  episode: ${rep.segments.length} segments, ${rep.chapters.length} chapters -> ${path.relative(state.root, state.paths.episodeReport)}`);
    });
    await reload();
    compileFp = compileFingerprint(state);
    // if manifest was missing/out-of-date, make sure compile record matches current fp
    if (!manifest.stages.compile) saveBuildManifest(manifestPath, manifest);
  } else {
    if (!fs.existsSync(state.paths.timelineBase)) {
      console.log('[build] timeline.base.json missing; running compile stage');
      saveTimelineBase(state);
      writeEpisodeReport();
      recordStage(manifest, 'compile', compileFp, state.outDir, compileOutputs());
      saveBuildManifest(manifestPath, manifest);
      await reload();
    }
  }

  // ---- 2. voice
  let voiceFp = voiceFingerprint(state, compileFp);
  if (wantStage(args, 'voice')) {
    const base = JSON.parse(fs.readFileSync(state.paths.timelineBase, 'utf8'));
    const spoken = base.cues.filter((c) => !(base.cast?.[c.speaker]?.silent));
    const wavs = spoken.map((c) => path.join(state.paths.voiceDir, `${c.id}.wav`));
    const outputs = () => [state.paths.voiceManifest, state.paths.voiceMeta, ...wavs];
    const cfgPath = ensureAudioConfig(state);
    await stage('voice', voiceFp, outputs, async () => {
      const cmd = ['-m', 'lumen.audio.voice', '--timeline', state.paths.timelineBase, '--out', state.outDir, '--config', cfgPath];
      if (forceVoice) cmd.push('--force');
      runPython(cmd, `voice: ${spoken.length} spoken cues`);
    }, { force: forceVoice });
    await reload();
    voiceFp = voiceFingerprint(state, compileFp);
  }

  // ---- 3. audio
  let audioFp = audioFingerprint(state, compileFp, voiceFp);
  if (wantStage(args, 'audio')) {
    const outputs = () => [state.paths.masterWav, state.paths.audioReport, state.paths.waveform, state.paths.loudness, state.paths.sfxSchedule];
    const cfgPath = ensureAudioConfig(state);
    await stage('audio', audioFp, outputs, async () => {
      if (!fs.existsSync(state.paths.voiceManifest)) throw new Error('voice manifest missing; cannot build audio (do not skip the voice stage)');
      runPython(['-m', 'lumen.audio.build', '--timeline', state.paths.timelineBase, '--out', state.outDir, '--config', cfgPath, '--no-voice'],
        'audio: stems (fresh) -> mix -> loudnorm master');
    });
    audioFp = audioFingerprint(state, compileFp, voiceFp);
  } else if (fs.existsSync(state.paths.audioReport)) {
    audioFp = audioFingerprint(state, compileFp, voiceFp);
  }

  // ---- 4. studio
  if (wantStage(args, 'studio')) {
    const fp = studioFingerprint(state, compileFp, voiceFp);
    await stage('studio', fp, () => [state.paths.studioBundle, path.join(state.paths.studioDir, 'index.html')], async () => {
      const r = await buildStudio(state);
      console.log(`  studio bundle ${(r.bytes / 1024).toFixed(1)} KB -> ${path.relative(state.root, r.outfile)}`);
    });
  }

  // ---- 5. SRT
  if (wantStage(args, 'srt') && state.project.delivery?.srt !== false) {
    const fp = srtFingerprint(state, compileFp, voiceFp);
    await stage('srt', fp, () => [state.paths.srt], async () => {
      const r = writeSrt(state.tl, state.paths.srt);
      console.log(`  ${r.cues} cues -> ${path.relative(state.root, r.outPath)} (${r.bytes} B)`);
    });
  }

  // ---- 6. stills + poster
  const delivery = state.project.delivery || {};
  const stillTimes = Array.isArray(delivery.stills) ? delivery.stills : [];
  const wantPoster = delivery.poster !== false;
  if (wantStage(args, 'stills') && (wantPoster || stillTimes.length)) {
    const fp = stillsFingerprint(state, compileFp, voiceFp);
    const stillFiles = stillTimes.map((t) => path.join(state.paths.stillsDir, `still_${tcName(t)}.jpg`));
    const outputs = () => [...(wantPoster ? [state.paths.posterPng, state.paths.posterJpg] : []), ...stillFiles];
    await stage('stills', fp, outputs, async () => {
      if (wantPoster) {
        const poster = delivery.poster === true || delivery.poster === undefined ? {} : delivery.poster;
        const at = poster.at ?? Math.max(0, state.tl.duration - 1.0);
        const files = await renderStills(state, { times: [at], dir: state.outDir, name: 'poster_tmp', subtitles: !poster.nosubs });
        const tmp = files[0];
        fs.renameSync(tmp, state.paths.posterPng);
        pngToJpg(state.paths.posterPng, state.paths.posterJpg);
        console.log(`  poster @ ${at}s -> ${path.relative(state.root, state.paths.posterPng)}`);
      }
      if (stillTimes.length) {
        const files = await renderStills(state, {
          times: stillTimes, dir: state.paths.stillsDir, name: 'still',
          subtitles: delivery.stillsSubtitles !== false,
        });
        for (const png of files) {
          const jpg = png.replace(/\.png$/, '.jpg');
          pngToJpg(png, jpg);
          fs.unlinkSync(png);
        }
        console.log(`  ${files.length} stills -> ${path.relative(state.root, state.paths.stillsDir)}/`);
      }
    });
  }

  // ---- 7. render + mux
  if (wantStage(args, 'render')) {
    const mux = !args['no-mux'];
    const opts = { fps: state.tl.meta.fps, scale: 1, format: 'jpeg', quality: 95, subtitles: !args['no-subs'], crf: 15, preset: 'slow', mux };
    const fp = renderFingerprint(state, compileFp, voiceFp, audioFp, opts);
    const outputs = () => [state.paths.mp4, state.paths.renderReport];
    await stage('render', fp, outputs, async () => {
      if (mux && !fs.existsSync(state.paths.masterWav)) {
        throw new Error(`audio master missing (${path.relative(state.root, state.paths.masterWav)}); build the audio stage or pass --no-mux`);
      }
      const stats = await renderProject(state, {
        workers, mux, streaming,
        out: state.paths.mp4, audioPath: state.paths.masterWav, clean: true,
        statsPath: state.paths.renderReport,
      });
      const v = stats.ffprobe?.streams?.find((s) => s.codec_type === 'video');
      const a = stats.ffprobe?.streams?.find((s) => s.codec_type === 'audio');
      console.log(`  ${stats.frames} frames, ${stats.effective_fps} fps effective, ${stats.sink} sink, ${(Number(stats.ffprobe?.format?.size || 0) / 1e6).toFixed(1)} MB`);
      if (v) console.log(`  video: ${v.codec_name} ${v.width}x${v.height} ${v.r_frame_rate}${a ? ` + ${a.codec_name} ${a.sample_rate}Hz ${a.channels}ch` : ''}`);
    });
  }

  // ---- summary
  saveBuildManifest(manifestPath, manifest);
  const total = ((Date.now() - tAll) / 1000).toFixed(1);
  console.log(`\n[build] ${state.project.slug} complete in ${total}s`);
  for (const t of logStages) {
    console.log(`  ${t.cached ? 'cached' : String(t.seconds).padStart(6) + 's'}  ${t.stage}`);
  }
  console.log(`[build] outputs: ${state.outDir}`);
  if (args['strict-check']) {
    const summary = runChecks(state, { strict: true });
    return summary.fail ? 1 : 0;
  }
  return 0;
}

async function cmdRender(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen render <slug> [options]');
  const outDir = args['project-out'] ? path.resolve(process.cwd(), String(args['project-out'])) : undefined;
  const state = await loadProject(slug, outDir ? { outDir } : {});
  const opts = {
    workers: parseInt(args.workers || '2', 10) || 2,
    streaming: !!args.streaming,
    mux: !args['no-mux'],
    subtitles: !args['no-subs'],
    scale: args.scale !== undefined ? Number(args.scale) : 1,
    format: args.format === 'png' ? 'png' : 'jpeg',
    quality: args.quality !== undefined ? parseInt(args.quality, 10) : 95,
    crf: args.crf !== undefined ? parseInt(args.crf, 10) : 15,
    preset: args.preset || 'slow',
    framesDir: args['frames-dir'] ? path.resolve(process.cwd(), String(args['frames-dir'])) : undefined,
    out: args.out ? path.resolve(process.cwd(), String(args.out)) : undefined,
    statsPath: args.stats ? path.resolve(process.cwd(), String(args.stats)) : undefined,
    audioPath: state.paths.masterWav,
    clean: !!args.clean,
  };
  if (args.from !== undefined) opts.from = Number(args.from);
  if (args.to !== undefined) opts.to = Number(args.to);
  await renderProject(state, opts);
  return 0;
}

async function cmdVoice(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen voice <slug> [--force] [--only c01,c02]');
  const state = await loadProject(slug, absOut(args) ? { outDir: absOut(args) } : {});
  if (!fs.existsSync(state.paths.timelineBase)) saveTimelineBase(state);
  const cfgPath = ensureAudioConfig(state);
  const cmd = ['-m', 'lumen.audio.voice', '--timeline', state.paths.timelineBase, '--out', state.outDir, '--config', cfgPath];
  if (args.force) cmd.push('--force');
  if (args.only) cmd.push('--only', ...String(args.only).split(',').map((s) => s.trim()).filter(Boolean));
  runPython(cmd, `voice: ${state.project.slug}`);
  return 0;
}

async function cmdAudio(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen audio <slug> [--use-cache] [--force-voice]');
  const state = await loadProject(slug, absOut(args) ? { outDir: absOut(args) } : {});
  if (!fs.existsSync(state.paths.timelineBase)) saveTimelineBase(state);
  const cfgPath = ensureAudioConfig(state);
  const cmd = ['-m', 'lumen.audio.build', '--timeline', state.paths.timelineBase, '--out', state.outDir, '--config', cfgPath];
  if (args['use-cache']) cmd.push('--use-cache');
  if (args['force-voice']) cmd.push('--force-voice');
  runPython(cmd, `audio: ${state.project.slug}`);
  return 0;
}

async function cmdStills(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen stills <slug> [t...] [--scale S] [--nosubs] [--dir DIR]');
  const state = await loadProject(slug, absOut(args) ? { outDir: absOut(args) } : {});
  let times = args._.slice(1).map(Number).filter(Number.isFinite);
  if (args.times) times = String(args.times).split(',').map(Number).filter(Number.isFinite);
  if (!times.length) {
    const d = state.project.delivery || {};
    if (Array.isArray(d.stills) && d.stills.length) times = d.stills;
  }
  if (!times.length) throw new Error('no times given (pass t... or define project.delivery.stills)');
  const files = await renderStills(state, {
    times,
    scale: args.scale !== undefined ? Number(args.scale) : 1,
    subtitles: !args.nosubs,
    name: args.name || 'still',
    dir: args.dir ? path.resolve(process.cwd(), String(args.dir)) : path.join(state.outDir, 'stills'),
  });
  for (const f of files) console.log(path.relative(process.cwd(), f));
  return 0;
}

async function cmdServe(args) {
  const slug = args._[0] || 'the_last_light';
  // imported lazily so studio server only loads when needed
  const { startStudioServer } = await import('./studio/server.js');
  const outDir = absOut(args);
  const server = await startStudioServer(slug, {
    port: args.port || 4321,
    host: args.host || '127.0.0.1',
    noBuild: !!args['no-build'],
    outDir,
  });
  attachShutdown(server);
  return null; // keep process alive until signal
}

async function cmdCheck(args) {
  const slug = args._[0];
  if (!slug) throw new Error('usage: lumen check <slug> [--strict] [--only sections]');
  const state = await loadProject(slug, absOut(args) ? { outDir: absOut(args) } : {});
  console.log(`[check] ${state.project.slug} — outDir ${path.relative(state.root, state.outDir) || '.'}${args.strict ? ' (strict)' : ''}`);
  const summary = runChecks(state, { strict: !!args.strict, only: args.only });
  return summary.fail ? 1 : 0;
}

async function cmdVoices(args) {
  const sub = args._[0] || 'providers';
  const cmd = ['-m', 'lumen.audio.voices', sub];
  if (sub === 'providers') {
    if (args.json) cmd.push('--json');
  } else if (sub === 'list') {
    if (args.provider) cmd.push('--provider', String(args.provider));
    if (args.lang) cmd.push('--lang', String(args.lang));
    if (args.installed) cmd.push('--installed');
    if (args.limit) cmd.push('--limit', String(args.limit));
    if (args.json) cmd.push('--json');
  } else if (sub === 'pull') {
    if (args._[1]) cmd.push(String(args._[1]));
    if (args._[2]) cmd.push(String(args._[2]));
  } else {
    throw new Error(`unknown voices subcommand: ${sub} (use providers | list | pull)`);
  }
  const r = spawnSync(PYTHON, cmd, { cwd: REPO_ROOT, stdio: 'inherit', env: process.env });
  if (r.error) throw r.error;
  return r.status ?? 1;
}

async function main(argv = process.argv.slice(2)) {
  if (!argv.length || argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h') {
    console.log(USAGE);
    return 0;
  }
  const cmd = argv[0];
  const args = parseArgs(argv.slice(1));
  if (args.help) { console.log(USAGE); return 0; }
  try {
    switch (cmd) {
      case 'projects': return await cmdProjects(args);
      case 'new': return await cmdNew(args);
      case 'import': return await cmdImport(args);
      case 'animatic': return await cmdAnimatic(args);
      case 'episode': return await cmdEpisode(args);
      case 'doctor': return await cmdDoctor(args);
      case 'build': return await cmdBuild(args);
      case 'render': return await cmdRender(args);
      case 'voice': return await cmdVoice(args);
      case 'audio': return await cmdAudio(args);
      case 'stills': return await cmdStills(args);
      case 'serve': return await cmdServe(args);
      case 'check': return await cmdCheck(args);
      case 'voices': return await cmdVoices(args);
      default:
        console.error(`Unknown command: ${cmd}\n`);
        console.log(USAGE);
        return 2;
    }
  } catch (err) {
    console.error(`[lumen] error: ${err && err.message ? err.message : err}`);
    if (process.env.LUMEN_DEBUG && err && err.stack) console.error(err.stack);
    return 1;
  }
}

export { main, USAGE, parseArgs };

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (invokedDirectly) {
  main().then((code) => { if (typeof code === 'number' && code !== 0) process.exit(code); else if (typeof code === 'number') process.exit(0); });
}
