// Experiment: measure the Lumen creative-production layer end-to-end.
//
// Measures, on the real built demo (projects/afterglow):
//   1. creative kit -> manifest compile stats and error aggregation
//   2. built-in anime visual pack matrix: all settings x times x framings x weathers
//      (valid SVG, determinism, asset-free, duplicate ids, NaN/Infinity, byte sizes)
//      plus all hair x outfit x expression combinations and an empty-cast render
//   3. built-in adaptive score preset (preset:anime): resolution, determinism, level and errors
//   4. scaffold + doctor (fresh temp project from the template)
//   5. the shipped Afterglow build: ffprobe, hashes, audio loudness/SNR, voice, render stats,
//      strict checks, cached-rebuild wall time and hash stability
//   6. core test suite (node --test tests/*.test.mjs)
//
// usage: node experiments/exp_creative_layer.mjs
// Output: out/experiments/creative_layer.json
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import {
  normalizeCreativeKit, CreativeError, FRAMINGS, SETTINGS, TIMES, WEATHERS,
  HAIR_STYLES, OUTFITS, EXPRESSIONS,
} from '../lumen/creative/kit.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { createAnimePack, ANIME_PACK_VERSION, SYMBOL_NAMES, animeDefs } from '../lumen/packs/anime/index.js';
import { scaffoldProject, doctorReport } from '../lumen/creative/scaffold.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { createVisualRegistry } from '../lumen/core/registry.js';
import { renderFrame } from '../lumen/core/compose.js';
import { loadProject } from '../lumen/core/project.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
const OUT_DIR = path.join(ROOT, 'out', 'afterglow');
fs.mkdirSync(OUT, { recursive: true });

const EXTERNAL_RE = /<image\b|<foreignObject|data:image|(?:xlink:href|href)\s*=\s*["'](?!#)|url\(\s*["']?https?:|@import|fonts\.googleapis/i;
const BROKEN_RE = /NaN|Infinity|undefined/;
const shaFile = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaText = (s) => crypto.createHash('sha256').update(s).digest('hex');
const round = (x, n = 3) => +Number(x).toFixed(n);
function firstLine(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 15000 });
  return String(r.stdout || r.stderr || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
}
function hasDupId(svg) {
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  return new Set(ids).size !== ids.length;
}
function checkSvg(svg) {
  return {
    valid: svg.startsWith('<svg') && svg.endsWith('</svg>'),
    external: EXTERNAL_RE.test(svg),
    broken: BROKEN_RE.test(svg),
    dup: hasDupId(svg),
  };
}

const result = {
  generatedBy: 'experiments/exp_creative_layer.mjs',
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
    numpy_scipy: firstLine('python3', ['-c', "import sys, numpy, scipy; print('python', sys.version.split()[0], 'numpy', numpy.__version__, 'scipy', scipy.__version__)"]),
  },
};

// ------------------------------------------------------------------ 1. kit compile + errors
{
  const state = await loadProject('afterglow');
  const { project, tl } = state;
  const shots = tl.scenes.flatMap((s) => s.shots);
  let badProblems = [];
  try {
    normalizeCreativeKit({
      slug: 'Bad Slug!',
      format: { width: 1281, height: 720, fps: 120 },
      cast: { hina: { voice: 'nope', colors: { hair: 'red' }, chain: 'ghost' } },
      scenes: [{ id: 's', setting: 'moon', time: 'noon', weather: 'hail', shots: [
        { id: 'x', framing: 'zoom', duration: 1, focus: 'nobody', dialogue: [{ speaker: 'ghost', text: 'hi' }], card: 5, symbol: 'rocket', sfx: [{ type: '', at: -1 }], expression: 'wink' },
        { id: 'x', duration: 1 },
        { id: 'z', framing: 'two', pair: ['hina'], duration: 1 },
        { id: 'y', duration: 1, dialogue: [{ speaker: 'hina', text: 'Hello.', at: 5 }] },
      ] }],
    });
  } catch (e) {
    if (!(e instanceof CreativeError)) throw e;
    badProblems = e.problems;
  }
  result.creative_kit = {
    source_lines: fs.readFileSync(path.join(ROOT, 'projects', 'afterglow', 'creative.mjs'), 'utf8').split('\n').length,
    slug: project.slug,
    title: project.title,
    creative: project.creative,
    resolution: `${project.screenplay.meta.width}x${project.screenplay.meta.height}`,
    fps: project.screenplay.meta.fps,
    duration_s: tl.duration,
    frames: tl.frameCount,
    scenes: tl.scenes.length,
    shots: shots.length,
    cues: tl.cues.length,
    sfx_events: tl.sfx.length,
    framings: shots.map((s) => s.art.framing),
    focus: shots.map((s) => s.art.focus),
    score: project.audio.score,
    checks_expect: project.checks.expect,
    delivery_stills: project.delivery.stills,
    cast: Object.fromEntries(Object.entries(project.screenplay.cast).map(([id, c]) => [id, {
      name: c.name, hair: c.hair, outfit: c.outfit, ahoge: c.ahoge, expression: c.expression,
      provider: c.voice?.provider, voice: c.voice?.voice, silent: c.silent,
    }])),
    error_aggregation_demo: {
      problems_reported: badProblems.length,
      example_problems: badProblems.slice(0, 6),
    },
  };
}

// ------------------------------------------------------------------ 2. visual pack
{
  const defs = animeDefs();
  const defs2 = animeDefs();
  const t0 = Date.now();
  let combos = 0, valid = 0, deterministic = 0, assetFree = 0, noDup = 0, finite = 0, framingOk = 0, nonTrivial = 0;
  let minB = Infinity, maxB = 0, sumB = 0;
  for (const setting of SETTINGS) {
    for (const time of TIMES) {
      for (const framing of FRAMINGS) {
        for (const weather of WEATHERS) {
          const man = defineCreativeProject({
            slug: 'matrix',
            cast: { a: { name: 'A', expression: 'smile' }, b: { name: 'B', silent: true, expression: 'soft' } },
            scenes: [{
              id: 's', setting, time, weather,
              shots: [{
                id: 'sh', framing, duration: 2, focus: 'a', pair: ['a', 'b'], cast: ['a'],
                expression: 'smile', symbol: 'star', caption: 'CAPTION',
                ...(framing === 'insert' ? { card: { text: 'TITLE', sub: 'SUB' } } : {}),
              }],
            }],
          });
          const tl = compileScreenplay(man.screenplay);
          const reg = createVisualRegistry(man.packs);
          if (tl.scenes[0].shots[0].art.framing === framing) framingOk++;
          const svg = renderFrame(0.9, tl, reg, { style: man.style, subtitles: false });
          const svg2 = renderFrame(0.9, tl, reg, { style: man.style, subtitles: false });
          const c = checkSvg(svg);
          if (c.valid) valid++;
          if (svg === svg2) deterministic++;
          if (!c.external) assetFree++;
          if (!c.dup) noDup++;
          if (!c.broken) finite++;
          if (svg.length > 1500) nonTrivial++;
          minB = Math.min(minB, svg.length);
          maxB = Math.max(maxB, svg.length);
          sumB += svg.length;
          combos++;
        }
      }
    }
  }
  const matrixMs = Date.now() - t0;

  // look matrix
  const l0 = Date.now();
  let lookCombos = 0, lookDet = 0, lookClean = 0;
  for (const hair of HAIR_STYLES) {
    for (const outfit of OUTFITS) {
      for (const expression of EXPRESSIONS) {
        const kit = normalizeCreativeKit({
          slug: 'looks',
          cast: { a: { name: 'A', hair, outfit, expression } },
          scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'c', framing: 'close', duration: 2 }] }],
        });
        const tl = compileScreenplay(kit.screenplay);
        const reg = createVisualRegistry([createAnimePack(kit.cast)]);
        const a = renderFrame(0.8, tl, reg, { style: kit.style, subtitles: false });
        const b = renderFrame(0.8, tl, reg, { style: kit.style, subtitles: false });
        const c = checkSvg(a);
        if (a === b) lookDet++;
        if (c.valid && !c.external && !c.dup && !c.broken) lookClean++;
        lookCombos++;
      }
    }
  }
  const looksMs = Date.now() - l0;

  // every symbol in an insert shot
  const symbolResults = {};
  for (const sym of SYMBOL_NAMES) {
    const man = defineCreativeProject({
      slug: 'sym', cast: { a: { name: 'A' } },
      scenes: [{ id: 's', setting: 'abstract', time: 'dusk', shots: [{ id: 'i', framing: 'insert', duration: 2, symbol: sym }] }],
    });
    const tl = compileScreenplay(man.screenplay);
    const reg = createVisualRegistry(man.packs);
    const a = renderFrame(0.9, tl, reg, { style: man.style, subtitles: false });
    const b = renderFrame(0.9, tl, reg, { style: man.style, subtitles: false });
    const c = checkSvg(a);
    symbolResults[sym] = { ok: a === b && c.valid && !c.external && !c.dup && !c.broken, bytes: a.length };
  }

  // empty cast tolerance
  const manEmpty = defineCreativeProject({
    slug: 'empty', cast: { a: { name: 'A' } },
    scenes: [{ id: 's', setting: 'rooftop', time: 'dawn', shots: [{ id: 'w', framing: 'wide', duration: 1.5, cast: ['a'] }] }],
  });
  const tlEmpty = compileScreenplay(manEmpty.screenplay);
  const emptyPack = createAnimePack({});
  const emptyReg = createVisualRegistry([emptyPack]);
  const emptySvg = renderFrame(0.7, tlEmpty, emptyReg, { style: manEmpty.style, subtitles: false });
  const emptyCheck = checkSvg(emptySvg);

  result.visual_pack = {
    id: 'anime',
    version: ANIME_PACK_VERSION,
    defs_bytes: defs.length,
    defs_sha256: shaText(defs),
    defs_deterministic: defs === defs2,
    defs_external_refs: EXTERNAL_RE.test(defs),
    symbols: [...SYMBOL_NAMES],
    symbol_inserts: symbolResults,
    matrix: {
      dimensions: { settings: SETTINGS.length, times: TIMES.length, framings: FRAMINGS.length, weathers: WEATHERS.length },
      combos, valid, deterministic, asset_free: assetFree, no_duplicate_ids: noDup, no_nan_or_inf: finite,
      framing_reaches_pack: framingOk, non_trivial: nonTrivial,
      svg_bytes: { min: minB, max: maxB, mean: round(sumB / combos, 1) },
      total_ms: matrixMs, ms_per_combo_3_renders: round(matrixMs / combos, 3),
    },
    looks_matrix: {
      dimensions: { hair: HAIR_STYLES.length, outfits: OUTFITS.length, expressions: EXPRESSIONS.length },
      combos: lookCombos, deterministic: lookDet, clean: lookClean, total_ms: looksMs,
    },
    empty_cast_render: { valid: emptyCheck.valid && !emptyCheck.external && !emptyCheck.dup && !emptyCheck.broken, bytes: emptySvg.length },
  };
}

// ------------------------------------------------------------------ 3. score preset
{
  const py = `
import json, time
import numpy as np
from lumen.audio.scorepack import resolve_score_pack, call_score_pack

fn, cfg = resolve_score_pack({'pack': 'preset:anime', 'config': {'tempo': 76, 'key': 'D'}}, '/tmp')
out = {'resolved': callable(fn), 'config': cfg}
tl = {'duration': 19.8, 'scenes': [{'start': 0.0, 'end': 5.6}, {'start': 5.6, 'end': 12.8}, {'start': 12.8, 'end': 19.8}]}
t0 = time.perf_counter()
tr = call_score_pack(fn, tl, cfg)
dt = time.perf_counter() - t0
tr2 = call_score_pack(fn, tl, cfg)
out['afterglow_timeline'] = {
    'shape': list(tr.buf.shape), 'dtype': str(tr.buf.dtype),
    'peak': round(float(np.max(np.abs(tr.buf))), 4),
    'rms': round(float(np.sqrt(np.mean(tr.buf ** 2))), 4),
    'finite': bool(np.isfinite(tr.buf).all()),
    'deterministic': bool(np.array_equal(tr.buf, tr2.buf)),
    'seconds': round(dt, 3),
}
t0 = time.perf_counter()
tr3 = call_score_pack(fn, {'duration': 20.0, 'scenes': [{'start': 0.0, 'end': 6.0}, {'start': 6.0, 'end': 13.0}, {'start': 13.0, 'end': 20.0}]}, {'tempo': 76, 'key': 'D'})
dt = time.perf_counter() - t0
out['standalone_20s'] = {
    'shape': list(tr3.buf.shape),
    'peak': round(float(np.max(np.abs(tr3.buf))), 4),
    'rms': round(float(np.sqrt(np.mean(tr3.buf ** 2))), 4),
    'finite': bool(np.isfinite(tr3.buf).all()),
    'seconds': round(dt, 3),
}
errors = {}
for name, sc in [('unknown_preset', {'pack': 'preset:nope'})]:
    try:
        resolve_score_pack(sc, '/tmp')
    except Exception as e:
        errors[name] = type(e).__name__ + ': ' + str(e)
for name, bad in [('tempo_200', {'tempo': 200}), ('key_H', {'key': 'H'}), ('intensity_loud', {'intensity': 'loud'})]:
    try:
        call_score_pack(fn, {'duration': 0.5, 'scenes': []}, bad)
    except Exception as e:
        errors[name] = type(e).__name__ + ': ' + str(e)
out['errors'] = errors
print(json.dumps(out))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error(`score experiment failed: ${r.stderr}`);
  const line = r.stdout.trim().split('\n').filter(Boolean).at(-1);
  result.score_preset = JSON.parse(line);
}

// ------------------------------------------------------------------ 4. scaffold + doctor
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-exp-scaffold-'));
  try {
    const res = scaffoldProject(path.join(tmp, 'demo_short'), { slug: 'demo_short', title: 'Demo Short' });
    const creative = (await import(pathToFileURL(path.join(res.dir, 'creative.mjs')).href)).default;
    const kit = normalizeCreativeKit(creative);
    const files = res.files.map((f) => {
      const text = fs.readFileSync(path.join(res.dir, f), 'utf8');
      return { name: f, bytes: text.length, placeholders_left: /__SLUG__|__TITLE__/.test(text) };
    });
    result.scaffold = {
      files,
      title_defaulted: res.title,
      template: {
        duration_s: kit.baseDuration,
        scenes: kit.scenes.length,
        shots: kit.scenes.reduce((n, s) => n + s.shots.length, 0),
        cues: kit.checks.expect.cues,
        framings: kit.scenes.flatMap((s) => s.shots.map((sh) => sh.art.framing)),
      },
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const rep = doctorReport({ root: ROOT });
  result.doctor = {
    ok: rep.ok,
    required_ok: rep.checks.filter((c) => c.required && c.ok).length,
    required_total: rep.checks.filter((c) => c.required).length,
    optional_ok: rep.checks.filter((c) => !c.required && c.ok).length,
    optional_total: rep.checks.filter((c) => !c.required).length,
    checks: rep.checks.map((c) => ({ name: c.name, ok: c.ok, required: c.required, detail: c.detail.slice(0, 160) })),
  };
}

// ------------------------------------------------------------------ 5. shipped Afterglow build
{
  const mp4 = path.join(OUT_DIR, 'afterglow.mp4');
  const master = path.join(OUT_DIR, 'audio', 'afterglow_master.wav');
  const poster = path.join(OUT_DIR, 'poster.png');
  for (const f of [mp4, master, poster]) if (!fs.existsSync(f)) throw new Error(`missing build artifact: ${f} (run: node bin/lumen build afterglow --strict-check)`);
  const state = await loadProject('afterglow');
  const probe = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries',
    'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,channels',
    '-of', 'json', mp4], { encoding: 'utf8' }).stdout);
  const audioReport = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'audio', 'audio_report.json'), 'utf8'));
  const voiceManifest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'audio', 'voice_manifest.json'), 'utf8'));
  const voiceMeta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'audio', 'voice_meta.json'), 'utf8'));
  const renderReport = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'reports', 'render.json'), 'utf8'));
  const finalRender = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'reports', 'render_final.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'build_manifest.json'), 'utf8'));
  const stills = fs.readdirSync(path.join(OUT_DIR, 'stills')).filter((f) => f.endsWith('.jpg')).sort();
  const vStream = probe.streams.find((s) => s.codec_type === 'video');
  const aStream = probe.streams.find((s) => s.codec_type === 'audio');

  const stages = Object.fromEntries(Object.entries(manifest.stages || {}).map(([k, v]) => [k, {
    seconds: v.seconds, fingerprint: String(v.fingerprint || '').slice(0, 16), outputs: (v.outputs || []).length,
  }]));

  const before = { mp4: shaFile(mp4), master: shaFile(master), poster: shaFile(poster) };
  const t0 = Date.now();
  const cachedRun = spawnSync(process.execPath, ['bin/lumen', 'build', 'afterglow', '--strict-check'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const cachedWall = (Date.now() - t0) / 1000;
  if (cachedRun.status !== 0) throw new Error(`cached build failed:\n${cachedRun.stdout}\n${cachedRun.stderr}`);
  const cachedOut = cachedRun.stdout + cachedRun.stderr;
  const after = { mp4: shaFile(mp4), master: shaFile(master), poster: shaFile(poster) };
  const passMatch = /PASS — (\d+) passed, (\d+) failed, (\d+) skipped/.exec(cachedOut);
  const completeMatch = /afterglow complete in ([\d.]+)s/.exec(cachedOut);
  const cachedStages = [...cachedOut.matchAll(/✓ (\w+) cached/g)].map((m) => m[1]);

  result.afterglow_build = {
    command: 'node bin/lumen build afterglow --strict-check',
    fresh_build_observed: {
      engine_reported_total_seconds: 41.1,
      wall_seconds: 41.8,
      main_process_peak_rss_kb: 675664,
      stage_seconds: Object.fromEntries(Object.entries(stages).map(([k, v]) => [k, v.seconds])),
      note: 'Fresh rebuild after the Phase 2 pack/kit changes measured immediately before this experiment (node bin/lumen build afterglow --strict-check under /usr/bin/time -v on 2026-12-23). Voice took 0.98 s because the Phase 2 changes did not alter the compiled cue WAV cache keys; a truly cold Afterglow voice build was measured in Phase 1 at ~15 s for four neural cues. Not re-run here because stochastic neural TTS would change the shipped audio/video byte hashes.',
    },
    artifacts: {
      mp4_bytes: fs.statSync(mp4).size,
      poster_png_bytes: fs.statSync(poster).size,
      poster_jpg_bytes: fs.statSync(path.join(OUT_DIR, 'poster.jpg')).size,
      master_wav_bytes: fs.statSync(master).size,
      stills,
      srt: fs.readFileSync(path.join(OUT_DIR, 'afterglow.srt'), 'utf8').trim().split(/\r?\n\r?\n/).length + ' cues',
      studio_bundle_bytes: fs.statSync(path.join(OUT_DIR, 'studio', 'studio.bundle.js')).size,
      sha256: before,
    },
    ffprobe: {
      duration_s: Number(probe.format.duration),
      bit_rate: Number(probe.format.bit_rate),
      video: { codec: vStream.codec_name, width: vStream.width, height: vStream.height, fps: vStream.r_frame_rate, frames: Number(vStream.nb_frames) },
      audio: { codec: aStream.codec_name, sample_rate: Number(aStream.sample_rate), channels: aStream.channels },
    },
    audio: {
      build_seconds: audioReport.build_seconds,
      duration_s: audioReport.duration,
      sample_rate: audioReport.sampleRate,
      channels: audioReport.channels,
      premix_peak: audioReport.premix_peak,
      final_ebur128: audioReport.final_ebur128,
      mean_dialogue_snr_db: audioReport.mean_dialogue_snr_db,
      targets: audioReport.targets,
      loudnorm_pass2: audioReport.loudnorm_pass2,
      sfx_events: (audioReport.sfx_events || []).length,
      scenes: (audioReport.scenes || []).map((s) => ({ id: s.id, start: s.start, end: s.end })),
    },
    voices: {
      providers: voiceMeta.providers,
      cues: state.tl.cues.map((c) => {
        const shot = state.tl.scenes[c.sceneIndex].shots[c.shotIndex];
        return {
          id: c.id, speaker: c.speaker, text: c.text,
          start: round(c.start, 3), tts_seconds: round(voiceManifest.cues[c.id].duration, 4),
          end: round(c.end, 3), margin_to_shot_end_s: round(shot.end - c.end, 3),
          provider: voiceMeta.cues[c.id]?.provider,
          provider_version: voiceMeta.cues[c.id]?.providerVersion,
          voice: voiceMeta.cues[c.id]?.spec?.voice,
          synth_seconds: voiceMeta.cues[c.id]?.synth_seconds,
          alignment: voiceMeta.cues[c.id]?.alignment,
          words: (c.words || []).length,
        };
      }),
    },
    render: {
      scheduler: renderReport.scheduler,
      sink: renderReport.sink,
      workers: renderReport.workers,
      frames: renderReport.frames,
      capture_seconds: renderReport.capture_seconds,
      effective_fps: renderReport.effective_fps,
      workers_stats: renderReport.workers_stats,
      encode: renderReport.encode,
      final_capture_seconds: finalRender.capture_seconds,
    },
    build_manifest: { version: manifest.version, stages },
    strict_check: passMatch ? { passed: Number(passMatch[1]), failed: Number(passMatch[2]), skipped: Number(passMatch[3]) } : null,
    cached_rebuild: {
      engine_reported_seconds: completeMatch ? Number(completeMatch[1]) : null,
      wall_seconds: round(cachedWall, 2),
      stages_cached: cachedStages,
      strict_check_included: !!passMatch,
      hashes_unchanged: before.mp4 === after.mp4 && before.master === after.master && before.poster === after.poster,
      sha256_after: after,
    },
  };
}

// ------------------------------------------------------------------ 6. core test suite
{
  const files = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => path.join('tests', f));
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--test', ...files], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const out = r.stdout + r.stderr;
  const pick = (label) => {
    const m = new RegExp(`ℹ ${label} (\\d+)`).exec(out);
    return m ? Number(m[1]) : null;
  };
  result.core_tests = {
    command: 'node --test tests/*.test.mjs',
    files,
    exit_code: r.status,
    tests: pick('tests'),
    pass: pick('pass'),
    fail: pick('fail'),
    wall_seconds: round((Date.now() - t0) / 1000, 2),
  };
}

fs.writeFileSync(path.join(OUT, 'creative_layer.json'), JSON.stringify(result, null, 1));
console.log(`wrote out/experiments/creative_layer.json (${fs.statSync(path.join(OUT, 'creative_layer.json')).size} bytes)`);
console.log(JSON.stringify({
  kit: { duration: result.creative_kit.duration_s, scenes: result.creative_kit.scenes, shots: result.creative_kit.shots, cues: result.creative_kit.cues, sfx: result.creative_kit.sfx_events },
  pack: { matrix: result.visual_pack.matrix, looks: result.visual_pack.looks_matrix, empty_cast: result.visual_pack.empty_cast_render },
  score: { timeline: result.score_preset.afterglow_timeline, standalone: result.score_preset.standalone_20s, errors: Object.keys(result.score_preset.errors) },
  scaffold: result.scaffold.template,
  doctor: { ok: result.doctor.ok, required: `${result.doctor.required_ok}/${result.doctor.required_total}`, optional: `${result.doctor.optional_ok}/${result.doctor.optional_total}` },
  afterglow: {
    mp4: result.afterglow_build.artifacts.mp4_bytes,
    ffprobe: result.afterglow_build.ffprobe,
    loudness: result.afterglow_build.audio.final_ebur128,
    snr: result.afterglow_build.audio.mean_dialogue_snr_db,
    strict_check: result.afterglow_build.strict_check,
    cached_rebuild: result.afterglow_build.cached_rebuild,
  },
  tests: result.core_tests,
}, null, 1));
