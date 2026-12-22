// Experiment: measure the Lumen Phase 2 (Directable Craft) layer.
//
// Measures:
//   1. timing tokens: validation, pure phase mapping (hold/anticipation/action/impact/settle),
//      rendered impact flash + smear ghosts, and clean deterministic SVG across framings
//   2. acting: pose/gesture/gaze/eye-state sheets + matrix, partner gaze, Rhubarb visemes
//   3. backdrops: 10 settings x 4 times x 6 framings x 5 weathers matrix, new settings,
//      storm rain/gust/lightning determinism, ambience derivation
//   4. staging & continuity: 4 two-shot stagings, back-view rigs (hair x outfit),
//      scene/shot outfit continuity, role validation, doctor optional probes
//   5. Fountain importer: parse/compile stats, rendered shots, errors, scaffoldFromKit
//   6. animatic preview: out/afterglow/animatic vs the final render
//   7. score structure checks: scene alignment + RMS dynamics on all four built films
//   8. Afterglow rebuild: cached rebuild hash stability, strict check, reports
//   9. Paper Lanterns 1080p pilot: build reports, composition, strict check, observed runs,
//      and the latent `-shortest` frame-trim edge found during the first pilot build
//  10. core test suite (node --test tests/*.test.mjs)
//  11. legacy guard: published SHA-256 hashes and reference-project checks
//
// usage: node experiments/exp_phase2_craft.mjs
// Prerequisites: out/afterglow and out/paper_lanterns built; published out/ artifacts untouched.
// Output: out/experiments/phase2_craft.json
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import {
  normalizeCreativeKit, FRAMINGS, SETTINGS, SETTING_ALIASES, INTERIOR_SETTINGS,
  TIMES, WEATHERS, HAIR_STYLES, OUTFITS, EXPRESSIONS, POSES, GESTURES, GAZES, EYES,
  STAGING, SYMBOLS, ROLES, TIMING_KEYS,
} from '../lumen/creative/kit.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { parseFountain, FountainError } from '../lumen/creative/fountain.js';
import { scaffoldFromKit, doctorReport } from '../lumen/creative/scaffold.js';
import { createVisualRegistry } from '../lumen/core/registry.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { renderFrame } from '../lumen/core/compose.js';
import { loadProject } from '../lumen/core/project.js';
import { resolveTiming, mapTiming, DEFAULT_HIT_FRACTION, SMEAR_TRUE_SECONDS } from '../lumen/packs/anime/timing.js';
import { speechAt, RHUBARB_FROM_LEGACY, characterRig } from '../lumen/packs/anime/rig.js';
import { getPalette } from '../lumen/packs/anime/palette.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
const AGLOW = path.join(ROOT, 'out', 'afterglow');
const PILOT = path.join(ROOT, 'out', 'paper_lanterns');
fs.mkdirSync(OUT, { recursive: true });

const EXTERNAL_RE = /<image\b|<foreignObject|data:image|(?:xlink:href|href)\s*=\s*["'](?!#)|url\(\s*["']?https?:|@import|fonts\.googleapis/i;
const BROKEN_RE = /NaN|Infinity|undefined/;
const shaFile = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaText = (s) => crypto.createHash('sha256').update(s).digest('hex');
const round = (x, n = 3) => (Number.isFinite(Number(x)) ? +Number(x).toFixed(n) : null);
const pct = (n, d) => (d ? round((n / d) * 100, 1) : null);
function firstLine(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 20000 });
  return String(r.stdout || r.stderr || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
}
function hasDupId(svg) {
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  return new Set(ids).size !== ids.length;
}
function svgChecks(svg) {
  return {
    valid: svg.startsWith('<svg') && svg.endsWith('</svg>'),
    external: EXTERNAL_RE.test(svg),
    broken: BROKEN_RE.test(svg),
    dup: hasDupId(svg),
  };
}
const isClean = (svg) => { const c = svgChecks(svg); return c.valid && !c.external && !c.broken && !c.dup; };
function ffprobe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries',
    'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,channels',
    '-of', 'json', file], { encoding: 'utf8', timeout: 20000 });
  return JSON.parse(r.stdout || '{}');
}
function buildState(kit, opts = {}) {
  const man = defineCreativeProject(kit);
  const tl = compileScreenplay(man.screenplay);
  const reg = createVisualRegistry(man.packs);
  return { man, tl, reg, opts };
}
function renderWith(cast, shot, t = 0.8, sceneExtra = {}) {
  const { tl, reg, man } = buildState({
    slug: 'exp_craft', cast,
    scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'sh', duration: 3, ...shot }], ...sceneExtra }],
  });
  return renderFrame(t, tl, reg, { style: man.style, subtitles: false });
}

const result = {
  generatedBy: 'experiments/exp_phase2_craft.mjs',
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

// ------------------------------------------------------------------ 1. timing tokens
result.timing_tokens = {
  keys: TIMING_KEYS,
  default_hit_fraction: DEFAULT_HIT_FRACTION,
  smear_true_seconds: SMEAR_TRUE_SECONDS,
};
{
  const raw = { hold: 0.4, anticipation: 0.3, impact: 0.18, smear: 0.12, hitAt: 1.5 };
  const dur = 4;
  const resolved = resolveTiming(raw, dur);
  const times = [0.2, 0.55, 0.69, 0.8, 1.3, 1.44, 1.499, 1.5, 1.5 + 1 / 24, 1.5 + 2 / 24, 1.68, 2.0, 3.9];
  const samples = times.map((t) => {
    const m = mapTiming(raw, t, dur, 24);
    return {
      t: round(t, 4), phase: m.phase, te: round(m.te, 3), prog: round(m.prog, 3),
      windup: round(m.windup, 3), drive: round(m.drive, 3), hit: round(m.hit, 3),
      flash: m.flash ? { frame: m.flash.frame, color: m.flash.color, decay: round(m.flash.decay, 3) } : null,
      smearU: round(m.smearU, 3),
    };
  });
  const f = (t) => mapTiming(raw, t, dur, 24);
  const imp0 = f(1.5), imp1 = f(1.5 + 1 / 24), imp2 = f(1.5 + 2 / 24);
  const checks = {
    phases_seen: [...new Set(samples.map((s) => s.phase))],
    hold_frozen: f(0.2).phase === 'hold' && f(0.2).te === 0 && f(0.2).windup === 0,
    anticipation_paused_clock: f(0.55).phase === 'anticipation' && f(0.55).te === 0 && f(0.69).windup > 0.9,
    ease_in_spacing_widens: (f(1.4).te - f(0.9).te) > (f(0.9).te - f(0.7).te),
    contact_hits_action_clock: imp0.phase === 'impact' && Math.abs(imp0.te - (1.5 - 0.7)) < 1e-6,
    impact_clock_frozen: f(1.65).te === imp0.te,
    flash_alternates_white_black_white: imp0.flash?.color === 'white' && imp1.flash?.color === 'black' && imp2.flash?.color === 'white'
      && imp0.flash?.frame === 0 && imp1.flash?.frame === 1 && imp2.flash?.frame === 2,
    settle_resumes_and_arrives: f(3.9).phase === 'settle' && f(3.9).te > f(1.68).te && f(3.9).prog > 0.95 && f(3.9).drive === 1,
    smear_window_half_open: f(1.37).smearU === 0 && f(1.44).smearU > 0.4 && f(1.499).smearU > 0.9 && f(1.5).smearU === 0,
  };
  const free = mapTiming(undefined, 1.25, 4, 24);
  checks.inactive_passthrough = free.active === false && free.phase === 'free' && free.te === 1.25 && free.flash === null;
  checks.defensive_clamp = (() => {
    const bad = resolveTiming({ hold: 3, anticipation: 3, impact: 3, hitAt: 0.1 }, 2);
    return Number.isFinite(bad.hitAt) && bad.hitAt >= bad.a0 - 1e-9 || bad.a0 <= 2;
  })();

  // Rendered impact/smear layers on a real action shot.
  const FACE_HEAD = 'C 52 -124 92 -92 94 -34';
  const rigs = (svg) => svg.split(FACE_HEAD).length - 1;
  const shot = {
    framing: 'action', focus: 'a', expression: 'resolve', pose: 'run', duration: 4,
    timing: { hold: 0.4, anticipation: 0.3, impact: 0.18, smear: 0.12, hitAt: 1.5 },
  };
  const { tl, reg, man } = buildState({
    slug: 'timing_exp', cast: { a: { name: 'A' } },
    scenes: [{ id: 's', time: 'night', shots: [shot] }],
  });
  const frame = (t) => renderFrame(t, tl, reg, { style: man.style, subtitles: false });
  const white = frame(1.5), black = frame(1.5 + 1 / 24), smear = frame(1.46), hold = frame(0.2), after = frame(3.0);
  const rendered = {
    white_flash_rect: white.includes('fill="#f8f9ff"'),
    black_has_white_radials: black.includes('stroke="#ffffff"'),
    black_not_white_flash: !black.includes('fill="#f8f9ff"'),
    hold_no_flash: !hold.includes('fill="#f8f9ff"'),
    after_no_flash: !after.includes('fill="#f8f9ff"'),
    rig_heads: { hold: rigs(hold), white: rigs(white), black: rigs(black), smear: rigs(smear), after: rigs(after) },
    smear_adds_two_ghosts: rigs(smear) === rigs(hold) + 2,
    deterministic: smear === frame(1.46) && white === frame(1.5),
    clean: [white, black, smear, hold, after].every(isClean),
    bytes: { white: white.length, black: black.length, smear: smear.length, hold: hold.length, after: after.length },
  };

  // Hold/anticipation/impact sweep across every framing.
  let combos = 0, clean = 0, det = 0, minB = Infinity, maxB = 0, sumB = 0;
  const t0 = Date.now();
  for (const framing of FRAMINGS) {
    const cand = {
      slug: 'timing_sweep', cast: { a: { name: 'A' }, b: { name: 'B', silent: true } },
      scenes: [{ id: 's', time: 'night', shots: [{
        id: 'sh', framing, duration: 3, focus: 'a', pair: ['a', 'b'],
        timing: { hold: 0.2, anticipation: 0.25, impact: 0.08, smear: false, hitAt: 1.5 },
      }] }],
    };
    const st = buildState(cand);
    for (const t of [0.1, 0.35, 1.0, 1.5, 1.53, 2.6]) {
      const a = renderFrame(t, st.tl, st.reg, { style: st.man.style, subtitles: false });
      const b = renderFrame(t, st.tl, st.reg, { style: st.man.style, subtitles: false });
      if (isClean(a)) clean++;
      if (a === b) det++;
      minB = Math.min(minB, a.length); maxB = Math.max(maxB, a.length); sumB += a.length;
      combos++;
    }
  }
  result.timing_tokens.resolved = resolved;
  result.timing_tokens.samples = samples;
  result.timing_tokens.checks = checks;
  result.timing_tokens.rendered = rendered;
  result.timing_tokens.framing_sweep = {
    framings: FRAMINGS.length, times_per_framing: 6, combos, clean, deterministic: det,
    bytes: { min: minB, max: maxB, mean: round(sumB / combos, 1) }, total_ms: Date.now() - t0,
  };
  const bad = [];
  try { normalizeCreativeKit({ slug: 't', cast: { a: {} }, scenes: [{ id: 's', shots: [{ id: 'x', duration: 2, timing: { hold: -1, anticipation: 'x', impact: 0.5, smear: 'yes', hitAt: -0.2 } }] }] }); } catch (e) { bad.push(...(e.problems || [])); }
  result.timing_tokens.validation_errors = { count: bad.length, examples: bad.slice(0, 5) };
}

// ------------------------------------------------------------------ 2. acting
result.acting = {
  enums: { POSES, GESTURES, GAZES, EYES },
  counts: { poses: POSES.length, gestures: GESTURES.length, gazes: GAZES.length, eyes: EYES.length },
};
{
  const cast2 = { a: { name: 'A' }, b: { name: 'B', silent: true } };
  const one = (shot, t = 0.8) => renderWith(cast2, shot, t);
  const baseShot = { framing: 'medium', focus: 'a' };
  const baseline = one(baseShot);
  const sheet = (shots) => {
    const seen = new Map();
    const items = [];
    let clean = 0, det = 0, minB = Infinity, maxB = 0, sumB = 0;
    for (const [name, shot] of shots) {
      const svg = one(shot);
      const ok = isClean(svg);
      const same = svg === one(shot);
      const hash = shaText(svg).slice(0, 12);
      const dupOf = seen.get(hash) || null;
      if (!dupOf) seen.set(hash, name);
      if (ok) clean++;
      if (same) det++;
      minB = Math.min(minB, svg.length); maxB = Math.max(maxB, svg.length); sumB += svg.length;
      items.push({ name, bytes: svg.length, hash, clean: ok, deterministic: same, equals_baseline: svg === baseline, duplicate_of: dupOf });
    }
    return {
      count: items.length, clean, deterministic: det, unique_outputs: seen.size,
      bytes: { min: minB, max: maxB, mean: round(sumB / items.length, 1) },
      items,
    };
  };
  const poseSheet = sheet(POSES.map((p) => [p, { ...baseShot, pose: p }]));
  const gestureSheet = sheet(GESTURES.map((g) => [g, { ...baseShot, gesture: g }]));
  const gazeSheet = sheet(GAZES.map((g) => [g, { ...baseShot, gaze: g }]));
  const eyesSheet = sheet(EYES.map((e) => [e, { ...baseShot, eyes: e }]));

  // Pose x gesture matrix (48 combinations): clean, deterministic, unique outputs.
  const seenPG = new Map();
  let pgCombos = 0, pgClean = 0, pgDet = 0, pgMin = Infinity, pgMax = 0, pgSum = 0;
  const pgCollisions = [];
  for (const pose of POSES) {
    for (const gesture of GESTURES) {
      const shot = { ...baseShot, pose, gesture };
      const svg = one(shot);
      if (isClean(svg)) pgClean++;
      if (svg === one(shot)) pgDet++;
      const h = shaText(svg).slice(0, 12);
      if (seenPG.has(h)) pgCollisions.push(`${pose}+${gesture} == ${seenPG.get(h)}`);
      else seenPG.set(h, `${pose}+${gesture}`);
      pgMin = Math.min(pgMin, svg.length); pgMax = Math.max(pgMax, svg.length); pgSum += svg.length;
      pgCombos++;
    }
  }

  // Sampled acting combinations across framings and times.
  const crossCombos = [
    { framing: 'two', pair: ['a', 'b'], focus: 'a', pose: 'walk', gesture: 'wave', gaze: 'partner', eyes: 'half' },
    { framing: 'close', focus: 'a', pose: 'point', gesture: 'point', gaze: 'left', eyes: 'narrow', expressions: { a: 'angry' } },
    { framing: 'wide', cast: ['a', 'b'], focus: 'a', pose: 'bow', gestures: { a: 'wave', b: 'handOnHip' }, gazes: { a: 'down', b: 'up' }, eyes: { a: 'closed', b: 'wide' } },
    { framing: 'action', focus: 'a', pose: 'run', gesture: 'bothArms', gaze: 'right', eyes: 'wide' },
    { framing: 'medium', focus: 'a', pose: 'reach', gesture: 'handToHeart', gaze: 'up', eyes: 'half' },
    { framing: 'medium', focus: 'a', pose: 'turn', gesture: 'handOnHip', gaze: 'left', eyes: 'narrow' },
    { framing: 'close', focus: 'a', pose: 'stand', gesture: 'point', gaze: 'down', eyes: 'closed' },
    { framing: 'medium', focus: 'a', pose: 'walk', gesture: 'none', gaze: 'right', eyes: 'auto' },
    { framing: 'wide', cast: ['a', 'b'], pose: 'walk', gestures: { b: 'bothArms' }, gazes: { a: 'partner', b: 'partner' }, eyeStates: { a: 'half', b: 'narrow' } },
  ];
  let crossRenders = 0, crossClean = 0, crossDet = 0;
  for (const comb of crossCombos) {
    for (const t of [0.2, 0.8, 2.2]) {
      const a = one(comb, t), b = one(comb, t);
      if (isClean(a)) crossClean++;
      if (a === b) crossDet++;
      crossRenders++;
    }
  }

  // Partner gaze resolves to the staged partner side.
  const seedOf = (str) => {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) >>> 0;
    return (h % 10000) / 10000;
  };
  const pair = ['a', 'b'];
  const swapped = seedOf(pair.join('+')) > 0.5;
  const leftId = swapped ? 'b' : 'a';
  const rightId = swapped ? 'a' : 'b';
  const baseTwo = { framing: 'two', pair, duration: 3 };
  const partner = one({ ...baseTwo, gazes: { a: 'partner', b: 'partner' } });
  const expectedGaze = one({ ...baseTwo, gazes: { [leftId]: 'right', [rightId]: 'left' } });
  const partnerGaze = {
    pair_swapped: swapped,
    left_id: leftId, right_id: rightId,
    matches_explicit_screen_directions: partner === expectedGaze,
    differs_from_camera: partner !== one({ ...baseTwo, gazes: { a: 'camera', b: 'camera' } }),
    solo_partner_falls_back_to_camera: one({ framing: 'medium', focus: 'a', gaze: 'partner' }) === baseline,
    clean: isClean(partner),
  };

  // Rhubarb visemes: legacy mapping, passthrough, fallback, nine rendered mouths.
  const ctxFor = (shape, extra = {}) => ({
    shot: { dialogue: [{ speaker: 'a', start: 0, envelope: new Array(10).fill(1), envRate: 30, words: [{ start: 0, end: 0.6, vis: [[shape, 0, 1]] }], ...extra }] },
    tg: 0.1,
  });
  const mappingOk = Object.entries(RHUBARB_FROM_LEGACY).every(([legacy, rhubarb]) => {
    const o = speechAt(ctxFor(legacy), 'a'); return o.talking && o.shape === rhubarb;
  });
  const passthroughOk = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'].every((s) => speechAt(ctxFor(s, { visemeSet: 'rhubarb' }), 'a').shape === s);
  const noWordsTalk = speechAt({ shot: { dialogue: [{ speaker: 'a', start: 0, envelope: new Array(10).fill(1), envRate: 30 }] }, tg: 0.1 }, 'a');
  const offSpeech = speechAt({ shot: { dialogue: [{ speaker: 'a', start: 2, envelope: [1, 1, 1], envRate: 30 }] }, tg: 0.1 }, 'a');
  const mouthChar = {
    name: 'A', role: 'lead', hair: 'long', outfit: 'sailor', ahoge: false, expression: 'neutral', silent: true,
    colors: { skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5', outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d' },
  };
  const palette = getPalette('dusk');
  const rigFor = (shape) => characterRig({
    id: 'a', char: mouthChar, palette, time: 'dusk', tg: 0.8, t: 0.8, expression: 'neutral', pose: 'stand',
    x: 640, y: 360, speech: { talking: true, amp: 0.9, shape },
  });
  const seenMouths = new Map();
  let mouthClean = 0, mouthDet = 0;
  const mouthBytes = [];
  for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X']) {
    const rig = rigFor(s);
    const ok = rig.startsWith('<g') && rig.endsWith('</g>') && !EXTERNAL_RE.test(rig) && !BROKEN_RE.test(rig);
    if (ok) mouthClean++;
    if (rig === rigFor(s)) mouthDet++;
    mouthBytes.push(rig.length);
    if (!seenMouths.has(rig)) seenMouths.set(rig, s);
  }
  const flipPlain = characterRig({ id: 'a', char: mouthChar, palette, time: 'dusk', tg: 0.8, t: 0.8, pose: 'stand', gaze: 'right' });
  const flipBack = characterRig({ id: 'a', char: mouthChar, palette, time: 'dusk', tg: 0.8, t: 0.8, pose: 'stand', gaze: 'right', flip: true });
  const eyeCx = (svg) => (svg.match(/clip-path="url\(#an-eye-a-r\)"><ellipse cx="([-\d.]+)"/) || [])[1];

  result.acting.sheets = { pose: poseSheet, gesture: gestureSheet, gaze: gazeSheet, eyes: eyesSheet };
  result.acting.pose_gesture_matrix = {
    combos: pgCombos, clean: pgClean, deterministic: pgDet, unique_outputs: seenPG.size,
    collisions: pgCollisions,
    bytes: { min: pgMin, max: pgMax, mean: round(pgSum / pgCombos, 1) },
  };
  result.acting.cross_framing = { combinations: crossCombos.length, times_per_combo: 3, renders: crossRenders, clean: crossClean, deterministic: crossDet };
  result.acting.partner_gaze = partnerGaze;
  result.acting.visemes = {
    rhubarb_from_legacy: RHUBARB_FROM_LEGACY,
    legacy_mapping_ok: mappingOk,
    rhubarb_passthrough_ok: passthroughOk,
    unknown_shape_fallback: speechAt(ctxFor('Z'), 'a').shape,
    no_words_fallback_shape: noWordsTalk.shape,
    off_speech: { talking: offSpeech.talking, shape: offSpeech.shape },
    rendered_mouths: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'].length,
    clean: mouthClean, deterministic: mouthDet, unique_rigs: seenMouths.size,
    bytes: { min: Math.min(...mouthBytes), max: Math.max(...mouthBytes), mean: round(mouthBytes.reduce((a, b) => a + b, 0) / mouthBytes.length, 1) },
    flip_compensation: { plain_world_right_iris_cx: eyeCx(flipPlain), flipped_world_right_iris_cx: eyeCx(flipBack), differs: flipPlain !== flipBack },
  };
}

// ------------------------------------------------------------------ 3. backdrops
result.backdrops = {
  settings: SETTINGS,
  setting_aliases: SETTING_ALIASES,
  interior_settings: INTERIOR_SETTINGS,
  times: TIMES,
  weathers: WEATHERS,
};
{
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
          const c = svgChecks(svg);
          if (c.valid) valid++;
          if (svg === svg2) deterministic++;
          if (!c.external) assetFree++;
          if (!c.dup) noDup++;
          if (!c.broken) finite++;
          if (svg.length > 1500) nonTrivial++;
          minB = Math.min(minB, svg.length); maxB = Math.max(maxB, svg.length); sumB += svg.length;
          combos++;
        }
      }
    }
  }
  const matrixMs = Date.now() - t0;

  const renderScene = (setting, time, weather, t, framing = 'wide') => {
    const man = defineCreativeProject({
      slug: 'scene_exp', cast: { a: { name: 'A' } },
      scenes: [{ id: 's', setting, time, weather, shots: [{ id: 'sh', framing, duration: 3, focus: 'a', cast: ['a'] }] }],
    });
    const tl = compileScreenplay(man.screenplay);
    const reg = createVisualRegistry(man.packs);
    return renderFrame(t, tl, reg, { style: man.style, subtitles: false });
  };

  // Distinctness of all ten settings at the same time/weather/framing.
  const settingSamples = {};
  for (const setting of SETTINGS) {
    const svg = renderScene(setting, 'dusk', 'none', 0.9);
    settingSamples[setting] = { bytes: svg.length, hash12: shaText(svg).slice(0, 12), clean: isClean(svg) };
  }
  const distinctSettings = new Set(Object.values(settingSamples).map((s) => s.hash12)).size;

  // Ambience derivation + targets.
  const ambienceRows = [
    ['room', 'day', 'none'], ['classroom', 'night', 'rain'], ['train', 'night', 'storm'],
    ['seaside', 'day', 'none'], ['seaside', 'day', 'storm'], ['rooftop', 'day', 'none'],
    ['street', 'night', 'none'], ['hill', 'day', 'rain'], ['nightcity', 'night', 'storm'],
  ].map(([setting, time, weather]) => {
    const k = normalizeCreativeKit({
      slug: 'amb', cast: { a: {} },
      scenes: [{ id: 's', setting, time, weather, shots: [{ id: 'x', duration: 1 }] }],
    });
    return { setting, time, weather, ambience: k.scenes[0].ambience, target_db: k.audio.ambienceTargets.s };
  });

  // Storm vs rain and deterministic lightning scan.
  const roofStorm = renderScene('rooftop', 'night', 'storm', 0.8);
  const roofRain = renderScene('rooftop', 'night', 'rain', 0.8);
  const seaStorm = renderScene('seaside', 'night', 'storm', 0.8);
  const seaRain = renderScene('seaside', 'night', 'rain', 0.8);
  // Scan the full 30 s on a 32 s storm shot: the 3 s helper shot above would clamp
  // every t after 3 s to the final frame and only sample cycle 0.
  const stormMan = defineCreativeProject({
    slug: 'storm_scan', cast: { a: { name: 'A' } },
    scenes: [{ id: 's', setting: 'rooftop', time: 'night', weather: 'storm', shots: [{ id: 'sh', framing: 'wide', duration: 32, focus: 'a', cast: ['a'] }] }],
  });
  const stormTl = compileScreenplay(stormMan.screenplay);
  const stormReg = createVisualRegistry(stormMan.packs);
  const renderStorm = (t) => renderFrame(t, stormTl, stormReg, { style: stormMan.style, subtitles: false });
  const boltTimes = [], flashTimes = [];
  let stormDet = true, stormClean = true;
  for (let i = 0; i < 300; i++) {
    const t = +(i * 0.1 + 0.05).toFixed(2);
    const svg = renderStorm(t);
    if (i % 40 === 0) {
      if (svg !== renderStorm(t)) stormDet = false;
      if (!isClean(svg)) stormClean = false;
    }
    if (svg.includes('stroke="#9fc4ff"')) boltTimes.push(t);
    if (svg.includes('fill="#dce9ff"')) flashTimes.push(t);
  }
  const firstBolt = boltTimes[0];
  result.backdrops.matrix = {
    dimensions: { settings: SETTINGS.length, times: TIMES.length, framings: FRAMINGS.length, weathers: WEATHERS.length },
    combos, valid, deterministic, asset_free: assetFree, no_duplicate_ids: noDup, no_nan_or_inf: finite,
    framing_reaches_pack: framingOk, non_trivial: nonTrivial,
    svg_bytes: { min: minB, max: maxB, mean: round(sumB / combos, 1) },
    total_ms: matrixMs, ms_per_combo_2_renders: round(matrixMs / combos, 3),
  };
  result.backdrops.settings_sample = {
    framing: 'wide', time: 'dusk', weather: 'none', samples: settingSamples,
    distinct_outputs: distinctSettings, all_clean: Object.values(settingSamples).every((s) => s.clean),
  };
  result.backdrops.ambience = ambienceRows;
  result.backdrops.storm = {
    cycle_seconds: 3.1,
    rooftop_storm_bytes: roofStorm.length, rooftop_rain_bytes: roofRain.length,
    rooftop_storm_differs_from_rain: roofStorm !== roofRain,
    seaside_storm_bytes: seaStorm.length, seaside_rain_bytes: seaRain.length,
    seaside_storm_differs_from_rain: seaStorm !== seaRain,
    clean: isClean(roofStorm) && isClean(seaStorm) && stormClean,
    deterministic: roofStorm === renderScene('rooftop', 'night', 'storm', 0.8) && stormDet,
    lightning_scan: {
      window_s: 30, step_s: 0.1, renders: 300, shot_duration_s: 32,
      scan_note: 'Scanned on a 32 s rooftop storm shot so t is not clamped to the end of a 3 s shot.',
      bolt_frames: boltTimes.length, flash_frames: flashTimes.length,
      strike_cycles: new Set(boltTimes.map((t) => Math.floor(t / 3.1))).size,
      first_bolt_t: firstBolt ?? null,
      sample_bolt_times: boltTimes.slice(0, 6),
      first_bolt_frame_deterministic: firstBolt !== undefined ? renderStorm(firstBolt) === renderStorm(firstBolt) : null,
      first_bolt_has_flash: firstBolt !== undefined ? renderStorm(firstBolt).includes('fill="#dce9ff"') : null,
    },
  };
}

// ------------------------------------------------------------------ 4. staging, continuity, roles, doctor
result.staging_continuity = {
  staging: STAGING, roles: ROLES, hair_styles: HAIR_STYLES, outfits: OUTFITS,
};
{
  const twoCast = {
    a: { name: 'Aoi', hair: 'long', outfit: 'sailor', silent: true },
    b: { name: 'B', hair: 'short', outfit: 'coat', silent: true },
  };
  const seen = new Map();
  const rows = [];
  let clean = 0, det = 0, minB = Infinity, maxB = 0, sumB = 0;
  for (const staging of STAGING) {
    const shot = { framing: 'two', focus: 'a', staging, duration: 3 };
    const svg = renderWith(twoCast, shot, 0.8);
    const ok = isClean(svg);
    const same = svg === renderWith(twoCast, shot, 0.8);
    const hash = shaText(svg).slice(0, 12);
    const dupOf = seen.get(hash) || null;
    if (!dupOf) seen.set(hash, staging);
    if (ok) clean++;
    if (same) det++;
    minB = Math.min(minB, svg.length); maxB = Math.max(maxB, svg.length); sumB += svg.length;
    rows.push({ staging, bytes: svg.length, hash, clean: ok, deterministic: same, duplicate_of: dupOf });
  }
  const defaultStaging = renderWith(twoCast, { framing: 'two', focus: 'a', duration: 3 }, 0.8);
  const splitSvg = renderWith(twoCast, { framing: 'two', focus: 'a', staging: 'split', duration: 3 }, 0.8);

  // Back-view rig matrix: HAIR_STYLES x OUTFITS.
  const seenBack = new Set();
  let backClean = 0, backDistinct = 0, noFace = 0, bMin = Infinity, bMax = 0, bSum = 0;
  const charColors = { skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5', outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d' };
  for (const hair of HAIR_STYLES) {
    for (const outfit of OUTFITS) {
      const char = { name: 'X', role: 'lead', hair, outfit, ahoge: hair === 'short', expression: 'neutral', silent: true, colors: charColors };
      const svg = characterRig({ id: 'bk', char, palette: getPalette('dusk'), time: 'dusk', tg: 0.8, x: 200, y: 500, scale: 1.5, back: true });
      const ok = svg.startsWith('<g') && svg.endsWith('</g>') && !BROKEN_RE.test(svg) && !EXTERNAL_RE.test(svg);
      const faceFree = !svg.includes('clipPath') && !svg.includes('an-eye-');
      if (ok) backClean++;
      if (faceFree) noFace++;
      if (!seenBack.has(svg)) { backDistinct++; seenBack.add(svg); }
      bMin = Math.min(bMin, svg.length); bMax = Math.max(bMax, svg.length); bSum += svg.length;
    }
  }
  const frontChar = { name: 'X', role: 'lead', hair: 'long', outfit: 'sailor', ahoge: false, expression: 'neutral', silent: true, colors: charColors };
  const frontRig = characterRig({ id: 'f', char: frontChar, palette: getPalette('dusk'), tg: 0.8 });
  const backRig = characterRig({ id: 'f', char: frontChar, palette: getPalette('dusk'), tg: 0.8, back: true });

  // Costume continuity snapshots + rendered equivalence.
  const contScenes = [
    { id: 's1', outfits: { a: 'hoodie' }, shots: [{ id: 'x1', duration: 2, focus: 'a' }] },
    { id: 's2', shots: [{ id: 'x2', duration: 2, focus: 'a', outfits: { a: 'dress' } }, { id: 'x3', duration: 2, focus: 'a' }] },
    { id: 's3', outfits: { b: 'shirt' }, shots: [{ id: 'x4', duration: 2, focus: 'a' }] },
  ];
  const contKit = normalizeCreativeKit({ slug: 'outfit_exp', cast: twoCast, scenes: contScenes });
  const snapshots = contKit.scenes.flatMap((s) => s.shots.map((sh) => ({ shot: sh.id, outfits: sh.art.outfits })));
  const renderKit = (kit) => {
    const st = buildState(kit);
    return renderFrame(0.8, st.tl, st.reg, { style: st.man.style, subtitles: false });
  };
  const makeOutfitKit = (outfitA, sceneOutfits) => ({
    slug: 'outfit_render',
    cast: { a: { ...twoCast.a, outfit: outfitA }, b: twoCast.b },
    scenes: [{
      id: 's', setting: 'rooftop', time: 'dusk', ...(sceneOutfits ? { outfits: sceneOutfits } : {}),
      shots: [{ id: 'same_shot', duration: 2, focus: 'a', framing: 'medium' }],
    }],
  });
  const carried = renderKit(makeOutfitKit('sailor', { a: 'dress' }));
  const baselineOutfit = renderKit(makeOutfitKit('dress'));
  const baselineSailor = renderKit(makeOutfitKit('sailor'));

  // Validation errors aggregated in one CreativeError.
  let valProblems = [];
  try {
    normalizeCreativeKit({
      slug: 'bad_stage',
      cast: { ...twoCast, c: { name: 'C', role: 'hero', outfit: 'cape' } },
      scenes: [{
        id: 's', outfits: { ghost: 'coat' }, shots: [
          { id: 'a', duration: 3, framing: 'medium', staging: 'apart' },
          { id: 'b', duration: 3, framing: 'two', staging: 'sideways', outfits: { a: 'cape' } },
          { id: 'c', duration: 3, framing: 'two', pair: ['a', 'b'], outfits: 'coat' },
        ],
      }],
    });
  } catch (e) { valProblems = e.problems || []; }

  const doc = doctorReport({ root: ROOT });
  result.staging_continuity.two_shots = {
    count: STAGING.length, clean, deterministic: det, unique_outputs: seen.size,
    bytes: { min: minB, max: maxB, mean: round(sumB / STAGING.length, 1) },
    rows, default_staging_equals_split: defaultStaging === splitSvg,
  };
  result.staging_continuity.back_view = {
    combos: HAIR_STYLES.length * OUTFITS.length, clean: backClean, distinct: backDistinct, face_free: noFace,
    bytes: { min: bMin, max: bMax, mean: round(bSum / (HAIR_STYLES.length * OUTFITS.length), 1) },
    front_differs_from_back: frontRig !== backRig,
  };
  result.staging_continuity.outfits = {
    snapshots,
    scene_outfit_carries_forward: JSON.stringify(snapshots.map((s) => s.outfits.a)) === JSON.stringify(['hoodie', 'dress', 'hoodie', 'hoodie']),
    shot_outfit_overrides_one_shot: snapshots[2].outfits.a === 'hoodie',
    later_scene_outfit_persists: snapshots[3].outfits.b === 'shirt',
    carried_renders_like_baseline: carried === baselineOutfit && isClean(carried),
    carried_differs_from_original_cast_outfit: carried !== baselineSailor,
  };
  result.staging_continuity.validation = { problems: valProblems };
  result.staging_continuity.doctor = {
    ok: doc.ok,
    required_ok: doc.checks.filter((c) => c.required && c.ok).length,
    required_total: doc.checks.filter((c) => c.required).length,
    optional_ok: doc.checks.filter((c) => !c.required && c.ok).length,
    optional_total: doc.checks.filter((c) => !c.required).length,
    checks: doc.checks.map((c) => ({ name: c.name, ok: c.ok, required: c.required, detail: c.detail.slice(0, 140) })),
    has_optional_probes: doc.checks.some((c) => c.name === 'ffmpeg rubberband filter (optional)') && doc.checks.some((c) => c.name === 'chrome headless launch (optional)'),
  };
}

// ------------------------------------------------------------------ 5. Fountain importer
const FOUNTAIN_SAMPLE = `Title: Paper Lanterns
Author: Someone Else
Director: Another Person
Logline: Two friends meet on the roof before the last train.
Draft date: 2026-01-02

/* a boneyard comment
spanning lines */

# Act One
= A synopsis line.

EXT. ROOFTOP - DUSK - PETALS
The wind lifts a paper lantern over the city skyline and keeps going until the sentence is definitely longer than ninety characters long.
[[a note that must vanish]]

HINA (V.O.) (softly)
You came back. ^

@SORA
(beat)
I said I would.

CUT TO:

INT. CLASSROOM - NIGHT - RAIN
Rain streaks the windows.

HINA
It's late.

SORA
We should go.

INT. CLASSROOM - NIGHT
Still here.

HINA
Still here.

EXT. TRAIN STATION - CONTINUOUS - STORM
The last train pulls away.

> THE END <

EXT. BEACH - STORM RAIN
Waves break.
`;
result.fountain = {};
{
  const kitF = parseFountain(FOUNTAIN_SAMPLE);
  const kitF2 = parseFountain(FOUNTAIN_SAMPLE);
  const st = buildState(kitF);
  let shotsRendered = 0, shotsClean = 0, shotsDet = 0;
  for (const sc of st.tl.scenes) {
    for (const sh of sc.shots) {
      const t = sh.start + Math.min(0.8, sh.duration * 0.5);
      const a = renderFrame(t, st.tl, st.reg, { style: st.man.style, subtitles: false });
      const b = renderFrame(t, st.tl, st.reg, { style: st.man.style, subtitles: false });
      if (isClean(a)) shotsClean++;
      if (a === b) shotsDet++;
      shotsRendered++;
    }
  }
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) defineCreativeProject(parseFountain(FOUNTAIN_SAMPLE));
  const parseCompileMs = round((Date.now() - t0) / 20, 2);

  const errorCases = {};
  const captureErr = (label, fn) => {
    try { fn(); errorCases[label] = { threw: false }; } catch (e) {
      errorCases[label] = { threw: true, name: e.name, is_fountain_error: e instanceof FountainError, problems: e.problems || null, message: String(e.message).split('\n')[0] };
    }
  };
  captureErr('aggregate', () => parseFountain('Slug: Bad Slug!\n\nEXT. ROOFTOP - NIGHT\n\n@ghost\n(beat)\n\nEXT. MOON BASE - NIGHT\n'));
  captureErr('missing_title', () => parseFountain('EXT. ROOFTOP - NIGHT\n'));
  captureErr('no_scene_headings', () => parseFountain('Title: Nothing\n\nJust action.\n'));
  captureErr('non_string', () => parseFountain(null));

  let scaffold = null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-exp-p2-'));
  try {
    const dest = path.join(tmp, kitF.slug);
    const res = scaffoldFromKit(dest, kitF);
    const files = res.files.map((f) => ({ name: f, bytes: fs.statSync(path.join(dest, f)).size }));
    const creativeSrc = fs.readFileSync(path.join(dest, 'creative.mjs'), 'utf8');
    const mod = await import(pathToFileURL(path.join(dest, 'creative.mjs')).href);
    const refusals = {};
    const cap = (label, fn) => { try { fn(); refusals[label] = null; } catch (e) { refusals[label] = String(e.message).split('\n')[0]; } };
    cap('existing_dir', () => scaffoldFromKit(dest, kitF));
    cap('invalid_slug', () => scaffoldFromKit(path.join(tmp, 'x'), { slug: 'Bad Slug', title: 'X', scenes: [] }));
    cap('null_kit', () => scaffoldFromKit(path.join(tmp, 'y'), null));
    scaffold = {
      slug: res.slug, title: res.title, files,
      warnings_stripped: !/"warnings"/.test(creativeSrc),
      header_mentions_animatic: creativeSrc.includes('lumen animatic'),
      module_slug: mod.default.slug, module_scenes: mod.default.scenes.length,
      project_mjs_imports_compiler: fs.readFileSync(path.join(dest, 'project.mjs'), 'utf8').includes('../../lumen/creative/project.js'),
      normalized_scenes: normalizeCreativeKit(mod.default).scenes.length,
      refusals,
    };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }

  result.fountain = {
    source_lines: FOUNTAIN_SAMPLE.split('\n').length,
    title: kitF.title, logline: kitF.logline, slug: kitF.slug,
    cast: kitF.cast,
    warnings: kitF.warnings,
    scenes: kitF.scenes.map((s) => ({ id: s.id, setting: s.setting, time: s.time, weather: s.weather, shots: s.shots.length })),
    shots: kitF.scenes.reduce((n, s) => n + s.shots.length, 0),
    cues: st.tl.cues.length,
    dialogue_lines: kitF.scenes.reduce((n, s) => n + s.shots.reduce((m, sh) => m + (sh.dialogue?.length || 0), 0), 0),
    compiled: { duration_s: st.tl.duration, frameCount: st.tl.frameCount, scenes: st.tl.scenes.length, shots: st.tl.scenes.reduce((n, s) => n + s.shots.length, 0), cues: st.tl.cues.length },
    deterministic_parse: JSON.stringify(kitF) === JSON.stringify(kitF2),
    rendered_shots: { shots: shotsRendered, clean: shotsClean, deterministic: shotsDet },
    parse_compile_ms_per_iteration: parseCompileMs,
    errors: errorCases,
    scaffold,
  };
}

// ------------------------------------------------------------------ 6. animatic preview
result.animatic = {};
{
  const t0 = Date.now();
  const run = spawnSync(process.execPath, ['bin/lumen', 'animatic', 'afterglow'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const wall = round((Date.now() - t0) / 1000, 2);
  if (run.status !== 0) throw new Error(`animatic failed:\n${run.stdout}\n${run.stderr}`);
  const dir = path.join(AGLOW, 'animatic');
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'animatic_report.json'), 'utf8'));
  const mp4 = path.join(dir, 'afterglow_animatic.mp4');
  const probe = ffprobe(mp4);
  const finalReport = JSON.parse(fs.readFileSync(path.join(AGLOW, 'reports', 'render.json'), 'utf8'));
  const v = (probe.streams || []).find((s) => s.codec_type === 'video');
  const a = (probe.streams || []).find((s) => s.codec_type === 'audio');
  const finalMp4 = path.join(AGLOW, 'afterglow.mp4');
  result.animatic = {
    command: 'node bin/lumen animatic afterglow',
    exit_code: run.status,
    wall_seconds: wall,
    settings: {
      frames: report.frames, fps: report.fps, from: report.from, to: report.to, scale: report.scale,
      format: report.format, quality: report.quality, sink: report.sink, workers: report.workers,
      crf: report.encode?.crf, preset: report.encode?.preset, audio_codec: report.encode?.audio?.codec,
      subtitles_burned_in: report.subtitles_burned_in,
    },
    capture_seconds: report.capture_seconds,
    effective_fps: report.effective_fps,
    workers_stats: report.workers_stats,
    frames_requested: report.frames,
    frames_muxed_ffprobe: v ? Number(v.nb_frames) : null,
    shortest_trimmed_last_frame: v ? Number(v.nb_frames) < report.frames : null,
    frame_trim_note: 'ffmpeg -shortest drops the final video frame when round(duration*fps)/fps > audio duration; 238 requested at 12 fps spans 19.8333 s > 19.8 s, so 237 are muxed (animatic preview only).',
    output: {
      bytes: fs.statSync(mp4).size, sha256: shaFile(mp4),
      ffprobe: {
        duration_s: round(Number(probe.format?.duration), 3),
        video: v ? { codec: v.codec_name, width: v.width, height: v.height, fps: v.r_frame_rate, frames: Number(v.nb_frames) } : null,
        audio: a ? { codec: a.codec_name, sample_rate: Number(a.sample_rate), channels: a.channels } : null,
      },
    },
    final_render: {
      frames: finalReport.frames, capture_seconds: finalReport.capture_seconds,
      effective_fps: finalReport.effective_fps, sink: finalReport.sink, workers: finalReport.workers,
      workers_stats: finalReport.workers_stats,
    },
    comparison: {
      capture_ratio_animatic_over_final: round(report.capture_seconds / finalReport.capture_seconds, 3),
      speedup_capture: round(finalReport.capture_seconds / report.capture_seconds, 2),
      effective_fps_ratio: round(report.effective_fps / finalReport.effective_fps, 2),
      size_ratio_animatic_over_final: round(fs.statSync(mp4).size / fs.statSync(finalMp4).size, 3),
      wall_to_capture_ratio: round(wall / report.capture_seconds, 2),
    },
  };
}

// ------------------------------------------------------------------ 7. score structure checks
const AUDIO_REPORTS = {
  afterglow: path.join(AGLOW, 'audio', 'audio_report.json'),
  signal: path.join(ROOT, 'out', 'signal', 'audio', 'audio_report.json'),
  the_last_light: path.join(ROOT, 'out', 'audio', 'audio_report.json'),
  paper_lanterns: path.join(PILOT, 'audio', 'audio_report.json'),
};
result.score_checks = {};
for (const [slug, file] of Object.entries(AUDIO_REPORTS)) {
  const state = await loadProject(slug);
  const rep = JSON.parse(fs.readFileSync(file, 'utf8'));
  const repScenes = Array.isArray(rep.scenes) ? rep.scenes : [];
  const aligned = repScenes.length === state.tl.scenes.length && state.tl.scenes.every((sc, i) => {
    const r = repScenes[i];
    return !!r && r.id === sc.id && Math.abs(Number(r.start) - sc.start) <= 0.05 && Math.abs(Number(r.end) - sc.end) <= 0.05;
  });
  let maxDelta = 0;
  if (repScenes.length === state.tl.scenes.length) {
    state.tl.scenes.forEach((sc, i) => {
      maxDelta = Math.max(maxDelta, Math.abs(Number(repScenes[i].start) - sc.start), Math.abs(Number(repScenes[i].end) - sc.end));
    });
  }
  const levels = repScenes.map((r) => (r && typeof r.music_db === 'number' ? r.music_db : null));
  const numeric = levels.filter((v) => v !== null);
  const finite = numeric.every((v) => Number.isFinite(v));
  const loud = numeric.length ? Math.max(...numeric) : null;
  const quiet = numeric.length ? Math.min(...numeric) : null;
  const spread = loud !== null ? loud - quiet : null;
  let branch, dynamicsPass;
  if (!numeric.length) { branch = 'not_applicable'; dynamicsPass = true; }
  else if (levels.length >= 2 && levels.every((v) => v !== null)) {
    dynamicsPass = finite && loud > -50 && spread >= 0.5;
    branch = !finite ? 'nonfinite_fail' : loud <= -50 ? 'inaudible_fail' : spread < 0.5 ? 'flat_fail' : 'varied_pass';
  } else { dynamicsPass = finite; branch = finite ? 'partial_finite_pass' : 'partial_nonfinite_fail'; }
  result.score_checks[slug] = {
    audio_report: path.relative(ROOT, file).split(path.sep).join('/'),
    duration_s: state.tl.duration,
    timeline_scenes: state.tl.scenes.length,
    report_scenes: repScenes.length,
    scene_ids: repScenes.map((s) => s.id),
    aligned, aligned_within_s: 0.05, max_boundary_delta_s: round(maxDelta, 4),
    music_db: levels, numeric_levels: numeric.length, finite,
    quiet_db: round(quiet, 2), loud_db: round(loud, 2), spread_db: round(spread, 2),
    peak_above_minus50: loud !== null ? loud > -50 : null,
    spread_min_0_5: spread !== null ? spread >= 0.5 : null,
    check_branch: branch, dynamics_check: dynamicsPass,
    final_ebur128: rep.final_ebur128, mean_dialogue_snr_db: rep.mean_dialogue_snr_db,
  };
}

// ------------------------------------------------------------------ 8. Afterglow rebuild
const AFTERGLOW_FRESH_OBSERVED = {
  note: 'Fresh rebuild after the Phase 2 pack/kit/rig changes, measured immediately before this experiment (node bin/lumen build afterglow --strict-check under /usr/bin/time -v on 2026-12-23). Not re-run inside this script because stochastic neural TTS would change the shipped demo audio/video hashes.',
  wall_seconds: 41.8,
  engine_reported_seconds: 41.1,
  stage_seconds: { compile: 0, voice: 0.98, audio: 11.44, studio: 0.07, srt: 0, stills: 2.27, render: 26.03 },
  main_process_peak_rss_kb: 675664,
  strict_check: { passed: 46, failed: 0, skipped: 0 },
  note_voice_cached: 'Voice took 0.98 s because the Phase 2 changes did not alter the compiled cue WAV cache keys; a truly cold Afterglow voice build was measured in Phase 1 at ~15 s for four neural cues.',
};
function parsePassLine(out) {
  const m = /(PASS|FAIL) — (\d+) passed, (\d+) failed, (\d+) skipped/.exec(out || '');
  if (!m) return null;
  return { verdict: m[1], passed: Number(m[2]), failed: Number(m[3]), skipped: Number(m[4]) };
}
result.afterglow_build = {};
{
  const mp4 = path.join(AGLOW, 'afterglow.mp4');
  const master = path.join(AGLOW, 'audio', 'afterglow_master.wav');
  const poster = path.join(AGLOW, 'poster.png');
  for (const f of [mp4, master, poster]) if (!fs.existsSync(f)) throw new Error(`missing Afterglow artifact: ${f} (run: node bin/lumen build afterglow --strict-check)`);
  const state = await loadProject('afterglow');
  const probe = ffprobe(mp4);
  const vStream = (probe.streams || []).find((s) => s.codec_type === 'video');
  const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
  const audioReport = JSON.parse(fs.readFileSync(path.join(AGLOW, 'audio', 'audio_report.json'), 'utf8'));
  const voiceMeta = JSON.parse(fs.readFileSync(path.join(AGLOW, 'audio', 'voice_meta.json'), 'utf8'));
  const voiceManifest = JSON.parse(fs.readFileSync(path.join(AGLOW, 'audio', 'voice_manifest.json'), 'utf8'));
  const renderReport = JSON.parse(fs.readFileSync(path.join(AGLOW, 'reports', 'render.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(AGLOW, 'build_manifest.json'), 'utf8'));
  const stills = fs.existsSync(path.join(AGLOW, 'stills')) ? fs.readdirSync(path.join(AGLOW, 'stills')).filter((f) => f.endsWith('.jpg')).sort() : [];
  const stages = Object.fromEntries(Object.entries(manifest.stages || {}).map(([k, v]) => [k, { seconds: v.seconds, fingerprint: String(v.fingerprint || '').slice(0, 16), outputs: (v.outputs || []).length }]));
  const before = { mp4: shaFile(mp4), master: shaFile(master), poster: shaFile(poster) };
  const t0 = Date.now();
  const cached = spawnSync(process.execPath, ['bin/lumen', 'build', 'afterglow', '--strict-check'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const cachedWall = round((Date.now() - t0) / 1000, 2);
  if (cached.status !== 0) throw new Error(`cached rebuild failed:\n${cached.stdout}\n${cached.stderr}`);
  const out = cached.stdout + cached.stderr;
  const after = { mp4: shaFile(mp4), master: shaFile(master), poster: shaFile(poster) };
  const completeMatch = /afterglow complete in ([\d.]+)s/.exec(out);
  const cachedStages = [...out.matchAll(/✓ (\w+) cached/g)].map((m) => m[1]);
  result.afterglow_build = {
    command: 'node bin/lumen build afterglow --strict-check',
    fresh_rebuild_observed: AFTERGLOW_FRESH_OBSERVED,
    artifacts: {
      mp4_bytes: fs.statSync(mp4).size,
      master_wav_bytes: fs.statSync(master).size,
      poster_png_bytes: fs.statSync(poster).size,
      poster_jpg_bytes: fs.statSync(path.join(AGLOW, 'poster.jpg')).size,
      stills,
      srt_cues: fs.readFileSync(path.join(AGLOW, 'afterglow.srt'), 'utf8').trim().split(/\r?\n\r?\n/).length,
      studio_bundle_bytes: fs.statSync(path.join(AGLOW, 'studio', 'studio.bundle.js')).size,
      sha256: before,
    },
    ffprobe: {
      duration_s: round(Number(probe.format?.duration), 3),
      bit_rate: Number(probe.format?.bit_rate),
      video: vStream ? { codec: vStream.codec_name, width: vStream.width, height: vStream.height, fps: vStream.r_frame_rate, frames: Number(vStream.nb_frames) } : null,
      audio: aStream ? { codec: aStream.codec_name, sample_rate: Number(aStream.sample_rate), channels: aStream.channels } : null,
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
      sfx_events: (audioReport.sfx_events || []).length,
      scenes: (audioReport.scenes || []).map((s) => ({ id: s.id, start: round(s.start, 3), end: round(s.end, 3), music_db: s.music_db, ambience_db: s.ambience_db, duck_mean_music_db: s.duck_mean_music_db })),
    },
    voices: {
      providers: voiceMeta.providers,
      cues: state.tl.cues.map((c) => {
        const shot = state.tl.scenes[c.sceneIndex].shots[c.shotIndex];
        return {
          id: c.id, speaker: c.speaker, text: c.text,
          start: round(c.start, 3), end: round(c.end, 3),
          duration: round(voiceManifest.cues?.[c.id]?.duration, 3),
          margin_to_shot_end_s: round(shot.end - c.end, 3),
          provider: voiceMeta.cues?.[c.id]?.provider,
          voice: voiceMeta.cues?.[c.id]?.spec?.voice,
          synth_seconds: voiceMeta.cues?.[c.id]?.synth_seconds,
        };
      }),
    },
    render: {
      scheduler: renderReport.scheduler, sink: renderReport.sink, workers: renderReport.workers,
      frames: renderReport.frames, capture_seconds: renderReport.capture_seconds,
      effective_fps: renderReport.effective_fps, workers_stats: renderReport.workers_stats,
      encode: renderReport.encode,
    },
    build_manifest: { version: manifest.version, stages },
    strict_check: parsePassLine(out),
    cached_rebuild: {
      engine_reported_seconds: completeMatch ? Number(completeMatch[1]) : null,
      wall_seconds: cachedWall,
      stages_cached: cachedStages,
      strict_check_included: !!parsePassLine(out),
      hashes_unchanged: before.mp4 === after.mp4 && before.master === after.master && before.poster === after.poster,
      sha256_after: after,
    },
  };
}

// ------------------------------------------------------------------ 9. Paper Lanterns 1080p pilot
result.pilot = {};
{
  const t0 = Date.now();
  const chk = spawnSync(process.execPath, ['bin/lumen', 'check', 'paper_lanterns', '--strict'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const chkOut = chk.stdout + chk.stderr;
  const strictCheck = {
    command: 'node bin/lumen check paper_lanterns --strict',
    exit_code: chk.status,
    wall_seconds: round((Date.now() - t0) / 1000, 2),
    ...(parsePassLine(chkOut) || { verdict: null }),
  };
  const state = await loadProject('paper_lanterns');
  const rawKit = (await import(pathToFileURL(path.join(ROOT, 'projects', 'paper_lanterns', 'creative.mjs')).href)).default;
  const mp4 = path.join(PILOT, 'paper_lanterns.mp4');
  const probe = ffprobe(mp4);
  const vStream = (probe.streams || []).find((s) => s.codec_type === 'video');
  const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
  const renderReport = JSON.parse(fs.readFileSync(path.join(PILOT, 'reports', 'render.json'), 'utf8'));
  const audioReport = JSON.parse(fs.readFileSync(path.join(PILOT, 'audio', 'audio_report.json'), 'utf8'));
  const voiceMeta = JSON.parse(fs.readFileSync(path.join(PILOT, 'audio', 'voice_meta.json'), 'utf8'));
  const voiceManifest = JSON.parse(fs.readFileSync(path.join(PILOT, 'audio', 'voice_manifest.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(PILOT, 'build_manifest.json'), 'utf8'));
  const stages = Object.fromEntries(Object.entries(manifest.stages || {}).map(([k, v]) => [k, { seconds: v.seconds, fingerprint: String(v.fingerprint || '').slice(0, 16), outputs: (v.outputs || []).length }]));
  const stageSeconds = Object.fromEntries(Object.entries(stages).map(([k, v]) => [k, v.seconds]));

  const shots = state.tl.scenes.flatMap((s) => s.shots);
  const framingCounts = {};
  for (const sh of shots) { const f = sh.art?.framing || 'unknown'; framingCounts[f] = (framingCounts[f] || 0) + 1; }
  const outfitSnapshots = state.tl.scenes.flatMap((s) => s.shots.map((sh) => ({ scene: s.id, shot: sh.id, outfits: sh.art?.outfits || null })));

  // Raw explicit craft inventory (before kit defaults fill every value).
  const inv = {
    poses: new Set(), gestures: new Set(), gazes: new Set(), eyes: new Set(),
    stagings: new Set(), symbols: new Set(), timing_shots: [], scene_outfits: [], shot_outfits: [],
  };
  const addVal = (set, val) => {
    if (typeof val === 'string') set.add(val);
    else if (val && typeof val === 'object') for (const v of Object.values(val)) if (typeof v === 'string') set.add(v);
  };
  for (const sc of rawKit.scenes) {
    if (sc.outfits) inv.scene_outfits.push({ scene: sc.id, outfits: sc.outfits });
    for (const sh of sc.shots) {
      if (sh.pose !== undefined) inv.poses.add(sh.pose);
      if (sh.gesture !== undefined) addVal(inv.gestures, sh.gesture);
      if (sh.gestures !== undefined) addVal(inv.gestures, sh.gestures);
      if (sh.gaze !== undefined) addVal(inv.gazes, sh.gaze);
      if (sh.gazes !== undefined) addVal(inv.gazes, sh.gazes);
      if (sh.eyes !== undefined) addVal(inv.eyes, sh.eyes);
      if (sh.eyeStates !== undefined) addVal(inv.eyes, sh.eyeStates);
      if (sh.staging !== undefined) inv.stagings.add(sh.staging);
      if (sh.symbol !== undefined) inv.symbols.add(sh.symbol);
      if (sh.timing !== undefined) inv.timing_shots.push({ shot: sh.id, timing: sh.timing });
      if (sh.outfits !== undefined) inv.shot_outfits.push({ shot: sh.id, outfits: sh.outfits });
    }
  }
  const rawInventory = Object.fromEntries(Object.entries(inv).map(([k, v]) => [k, v instanceof Set ? [...v].sort() : v]));

  const artifact = (rel) => {
    const abs = path.join(PILOT, rel);
    return fs.existsSync(abs) ? { bytes: fs.statSync(abs).size, sha256: shaFile(abs) } : null;
  };
  const musicLevels = (audioReport.scenes || []).map((s) => s.music_db);
  const snrValues = (audioReport.scenes || []).flatMap((s) => (s.dialogue || []).map((d) => d.snr_db));
  const voiceCues = Object.entries(voiceMeta.cues || {}).map(([id, c]) => ({
    id, provider: c.provider, providerVersion: c.providerVersion, voice: c.spec?.voice, speed: c.spec?.speed,
    alignment: c.alignment, synth_seconds: c.synth_seconds, key8: String(c.key || '').slice(0, 8),
    duration: round(voiceManifest.cues?.[id]?.duration, 3),
  }));
  const providerCounts = {};
  for (const c of voiceCues) providerCounts[c.provider] = (providerCounts[c.provider] || 0) + 1;

  const run2Render = {
    capture_seconds: renderReport.capture_seconds,
    effective_fps: renderReport.effective_fps,
    sink: renderReport.sink,
    workers: renderReport.workers,
    workers_stats: renderReport.workers_stats,
  };
  const stagesForRun2 = { ...stageSeconds };
  const framesPilot = renderReport.frames;

  result.pilot = {
    project: { slug: rawKit.slug, title: rawKit.title, logline: rawKit.logline, file: 'projects/paper_lanterns/creative.mjs' },
    strict_check: strictCheck,
    composition: {
      format: { width: state.tl.meta.width, height: state.tl.meta.height, fps: state.tl.meta.fps },
      duration_s: round(state.tl.duration, 2),
      frames: state.tl.frameCount,
      scenes: state.tl.scenes.length,
      shots: shots.length,
      framings: framingCounts,
      framings_covered: Object.keys(framingCounts).length,
      cues: state.tl.cues.length,
      sfx_events: state.tl.sfx.length,
      sfx_types: [...new Set(state.tl.sfx.map((e) => e.type))].sort(),
      score: state.project.audio?.score || null,
      scenes_detail: rawKit.scenes.map((sc) => ({ id: sc.id, title: sc.title, setting: sc.setting, time: sc.time, weather: sc.weather, shots: sc.shots.length, outfits: sc.outfits || null })),
      voices: Object.fromEntries(Object.entries(rawKit.cast).map(([id, c]) => [id, { name: c.name, role: c.role, voice: c.voice }])),
      voice_cues: voiceCues,
      voice_provider_cue_counts: providerCounts,
      explicit_craft: rawInventory,
      outfit_snapshots: outfitSnapshots,
    },
    artifacts: {
      mp4: artifact('paper_lanterns.mp4'),
      master_wav: artifact('audio/paper_lanterns_master.wav'),
      poster_png: artifact('poster.png'),
      poster_jpg: artifact('poster.jpg'),
      srt: artifact('paper_lanterns.srt'),
      srt_cues: fs.readFileSync(path.join(PILOT, 'paper_lanterns.srt'), 'utf8').trim().split(/\r?\n\r?\n/).length,
      studio_bundle: artifact('studio/studio.bundle.js'),
      stills: fs.existsSync(path.join(PILOT, 'stills')) ? fs.readdirSync(path.join(PILOT, 'stills')).filter((f) => f.endsWith('.jpg')).sort() : [],
      frames_dir_files: fs.existsSync(path.join(PILOT, 'frames')) ? fs.readdirSync(path.join(PILOT, 'frames')).length : null,
    },
    ffprobe: {
      duration_s: round(Number(probe.format?.duration), 3),
      size_bytes: Number(probe.format?.size),
      bit_rate: Number(probe.format?.bit_rate),
      video: vStream ? { codec: vStream.codec_name, width: vStream.width, height: vStream.height, fps: vStream.r_frame_rate, frames: Number(vStream.nb_frames) } : null,
      audio: aStream ? { codec: aStream.codec_name, sample_rate: Number(aStream.sample_rate), channels: aStream.channels } : null,
    },
    render: {
      frames: renderReport.frames, fps: renderReport.fps, from: renderReport.from, to: renderReport.to,
      scale: renderReport.scale, format: renderReport.format, quality: renderReport.quality,
      sink: renderReport.sink, workers: renderReport.workers,
      capture_seconds: renderReport.capture_seconds, effective_fps: renderReport.effective_fps,
      workers_stats: renderReport.workers_stats, encode: renderReport.encode,
    },
    audio: {
      build_seconds: audioReport.build_seconds,
      duration_s: audioReport.duration,
      sample_rate: audioReport.sampleRate,
      channels: audioReport.channels,
      premix_peak: audioReport.premix_peak,
      targets: audioReport.targets,
      final_ebur128: audioReport.final_ebur128,
      mean_dialogue_snr_db: audioReport.mean_dialogue_snr_db,
      dialogue_cues: snrValues.length,
      snr_min_db: snrValues.length ? round(Math.min(...snrValues), 2) : null,
      snr_max_db: snrValues.length ? round(Math.max(...snrValues), 2) : null,
      music_db: musicLevels,
      music_spread_db: musicLevels.length ? round(Math.max(...musicLevels) - Math.min(...musicLevels), 2) : null,
      sfx_events: (audioReport.sfx_events || []).length,
      scenes: (audioReport.scenes || []).map((s) => ({
        id: s.id, start: round(s.start, 3), end: round(s.end, 3),
        voice_db: s.voice_db, music_db: s.music_db, ambience_db: s.ambience_db, sfx_db: s.sfx_db,
        duck_mean_music_db: s.duck_mean_music_db,
        dialogue: (s.dialogue || []).map((d) => ({ id: d.id, speaker: d.speaker, snr_db: d.snr_db })),
      })),
    },
    build_manifest: { version: manifest.version, stages },
    throughput: {
      frames: framesPilot,
      capture_seconds: renderReport.capture_seconds,
      capture_fps: renderReport.effective_fps,
      render_stage_seconds: stageSeconds.render,
      render_stage_fps_incl_encode: round(framesPilot / stageSeconds.render, 2),
      end_to_end_fps_run2: round(framesPilot / 140.73, 2),
      full_hd_pixels_vs_720p: round((1920 * 1080) / (1280 * 720), 2),
      per_worker_avg_ms: renderReport.workers_stats.map((w) => round(w.avg_ms_per_frame, 2)),
      per_worker_p50_ms: renderReport.workers_stats.map((w) => round(w.p50_ms, 2)),
      per_worker_p95_ms: renderReport.workers_stats.map((w) => round(w.p95_ms, 2)),
    },
    build_runs_observed: {
      note: 'Console and /usr/bin/time -v observations from the session that built this pilot. Run 1 used duration 47.2 s and failed strict 45/1; run 2 changed city_wide 3.2 -> 3.3 s (duration 47.3 s) and passed 46/46. The second run overwrote reports/render.json, so run 1 render numbers are transcribed (approximate) from the session log; run 2 numbers come from the artifacts above.',
      run_1: {
        duration_s: 47.2,
        strict_check: {
          verdict: 'FAIL', passed: 45, failed: 1, skipped: 0,
          failed_check: 'final MP4: 1920×1080 H.264, 24 fps, 1133 frames, 47.2 s — h264 1920x1080 24/1 1132 frames, 47.200 s',
        },
        wall_seconds: 157.88,
        engine_total_seconds: 157.2,
        stage_seconds: { compile: 0, voice: 15.78, audio: 24.2, studio: 0.07, srt: 0, stills: 3.48, render: 113.2 },
        voice: 'fresh synthesis (before the cue WAV cache warmed)',
        main_process_peak_rss_kb: 1528168,
        render: {
          frames_requested: 1133, frames_muxed_ffprobe: 1132,
          capture_seconds: 49.58, effective_fps: 22.85, sink: 'file', workers: 2,
          p50_ms_approx: 83.8, p95_ms_approx_range: [108, 109], mp4_bytes_approx_mb: 34.1,
        },
      },
      run_2: {
        duration_s: 47.3,
        strict_check: strictCheck,
        wall_seconds: 140.73,
        engine_total_seconds: 140.0,
        stage_seconds: stagesForRun2,
        voice: 'cached cue WAVs (0.85 s)',
        main_process_peak_rss_kb: 1561344,
        render: run2Render,
      },
      rss_caveat: 'Peak RSS is /usr/bin/time -v "Maximum resident set size" for the main node process only. Chrome render workers and ffmpeg children are separate processes and are NOT included; total system memory would be higher.',
    },
    frame_trim_edge: {
      latent_engine_issue: true,
      fixed_in_core: false,
      observation: 'ffmpeg -shortest drops the last video frame when round(duration*fps)/fps exceeds the audio duration',
      failing_case: {
        duration_s: 47.2, fps: 24,
        frames_requested: Math.round(47.2 * 24),
        frames_span_s: round(Math.round(47.2 * 24) / 24, 4),
        audio_duration_s: 47.2,
        frames_muxed_ffprobe: 1132,
        exceeds_by_s: round(Math.round(47.2 * 24) / 24 - 47.2, 4),
      },
      workaround: {
        change: 'city_wide 3.2 -> 3.3 s (total duration 47.3 s)',
        duration_s: 47.3, fps: 24,
        frames_requested: Math.round(47.3 * 24),
        frames_span_s: round(Math.round(47.3 * 24) / 24, 4),
        frames_muxed_ffprobe: 1135,
        exceeds_by_s: round(Math.round(47.3 * 24) / 24 - 47.3, 4),
        works_when_frames_span_le_audio: Math.round(47.3 * 24) / 24 <= 47.3,
      },
      also_observed_on: {
        project: 'afterglow animatic (node bin/lumen animatic afterglow)',
        duration_s: result.animatic.settings.to,
        fps: result.animatic.settings.fps,
        frames_requested: result.animatic.settings.frames,
        frames_span_s: round(result.animatic.settings.frames / result.animatic.settings.fps, 4),
        frames_muxed_ffprobe: result.animatic.output.ffprobe.video ? result.animatic.output.ffprobe.video.frames : null,
        exceeds_by_s: round(result.animatic.settings.frames / result.animatic.settings.fps - result.animatic.settings.to, 4),
        note: 'Animatic preview only. The published Afterglow final requests 475 frames at 24 fps = 19.7917 s <= 19.8 s audio and keeps all 475.',
      },
    },
  };
}

// ------------------------------------------------------------------ 10. core test suite
result.core_tests = {};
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
    cancelled: pick('cancelled'), skipped: pick('skipped'),
    wall_seconds: round((Date.now() - t0) / 1000, 2),
    duration_ms: pick('duration_ms'),
  };
}

// ------------------------------------------------------------------ 11. legacy guard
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
];
for (const [name, args] of legacyChecks) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const out = r.stdout + r.stderr;
  result.legacy_guard.commands[name] = {
    command: `node ${args.join(' ')}`,
    exit_code: r.status,
    wall_seconds: round((Date.now() - t0) / 1000, 2),
    ...(parsePassLine(out) || { verdict: null }),
    last_line: out.trim().split('\n').filter(Boolean).at(-1) || '',
  };
}
result.legacy_guard.commands.paper_lanterns_strict = {
  ...result.pilot.strict_check,
  note: 'same dynamic run recorded in pilot.strict_check',
};

const outFile = path.join(OUT, 'phase2_craft.json');
fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log(`wrote out/experiments/phase2_craft.json (${fs.statSync(outFile).size} bytes)`);
console.log(JSON.stringify({
  timing: { checks: result.timing_tokens.checks, rendered: { clean: result.timing_tokens.rendered.clean, smear_adds_two_ghosts: result.timing_tokens.rendered.smear_adds_two_ghosts, deterministic: result.timing_tokens.rendered.deterministic }, framing_sweep: result.timing_tokens.framing_sweep },
  acting: { pose_gesture: result.acting.pose_gesture_matrix, cross: result.acting.cross_framing, partner_gaze: result.acting.partner_gaze, visemes: { clean: result.acting.visemes.clean, unique_rigs: result.acting.visemes.unique_rigs, fallback: result.acting.visemes.unknown_shape_fallback } },
  backdrops: { matrix: result.backdrops.matrix, distinct_settings: result.backdrops.settings_sample.distinct_outputs, storm: result.backdrops.storm },
  staging: { two_shots: result.staging_continuity.two_shots, back_view: result.staging_continuity.back_view, outfits: { carry: result.staging_continuity.outfits.scene_outfit_carries_forward, override: result.staging_continuity.outfits.shot_outfit_overrides_one_shot, render_eq: result.staging_continuity.outfits.carried_renders_like_baseline }, doctor: { ok: result.staging_continuity.doctor.ok, optional: `${result.staging_continuity.doctor.optional_ok}/${result.staging_continuity.doctor.optional_total}` } },
  fountain: { scenes: result.fountain.scenes.length, shots: result.fountain.shots, cues: result.fountain.cues, rendered: result.fountain.rendered_shots, ms: result.fountain.parse_compile_ms_per_iteration, errors: Object.fromEntries(Object.entries(result.fountain.errors).map(([k, v]) => [k, v.problems ? v.problems.length : v.threw])), scaffold: result.fountain.scaffold && { files: result.fountain.scaffold.files.length, module_scenes: result.fountain.scaffold.module_scenes } },
  animatic: { wall: result.animatic.wall_seconds, capture: result.animatic.capture_seconds, effective_fps: result.animatic.effective_fps, comparison: result.animatic.comparison, ffprobe: result.animatic.output.ffprobe },
  score: Object.fromEntries(Object.entries(result.score_checks).map(([k, v]) => [k, { aligned: v.aligned, branch: v.check_branch, spread: v.spread_db, levels: v.music_db }])),
  afterglow: { strict: result.afterglow_build.strict_check, cached: { wall: result.afterglow_build.cached_rebuild.wall_seconds, cached: result.afterglow_build.cached_rebuild.stages_cached, same: result.afterglow_build.cached_rebuild.hashes_unchanged }, ffprobe: result.afterglow_build.ffprobe, loudness: result.afterglow_build.audio.final_ebur128, snr: result.afterglow_build.audio.mean_dialogue_snr_db },
  pilot: { strict: result.pilot.strict_check, throughput: result.pilot.throughput, audio: { ebu: result.pilot.audio.final_ebur128, snr: result.pilot.audio.mean_dialogue_snr_db, spread: result.pilot.audio.music_spread_db }, composition: { scenes: result.pilot.composition.scenes, shots: result.pilot.composition.shots, framings: result.pilot.composition.framings, timings: result.pilot.composition.explicit_craft.timing_shots.length }, edge: result.pilot.frame_trim_edge },
  core_tests: result.core_tests,
  legacy: { hashes_all_match: Object.values(result.legacy_guard.published_sha256).every((r) => r.match), commands: Object.fromEntries(Object.entries(result.legacy_guard.commands).map(([k, v]) => [k, { verdict: v.verdict, passed: v.passed, failed: v.failed, skipped: v.skipped }])) },
}, null, 1));
