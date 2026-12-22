// Experiment: static analysis of the SVGs Lumen emits (size, node mix, SVG feature usage,
// generation time, boundary behaviour, determinism) + scalability arithmetic.
// usage: node experiments/exp_svg_profile.mjs
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { loadTimeline } from '../tools/timeline.js';
import { renderFrame, shotAt } from '../src/film/render.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
fs.mkdirSync(OUT, { recursive: true });
const tl = loadTimeline();

const SAMPLES = [
  ['storm', 'stormWide', 3.0],
  ['lamp_room', 'lampRoomTalk', 13.0],
  ['lamp_room', 'lampRoomLuma', 24.0],
  ['gallery', 'galleryAction', 35.0],
  ['sky', 'skyReveal', 45.0],
  ['sky', 'whaleEncounter', 56.0],
  ['dawn', 'dawnFinale', 70.0],
  ['dawn', 'dawnFinale (end card)', 77.0],
];

function countMatches(s, re) {
  const m = s.match(re);
  return m ? m.length : 0;
}

function profile(svg) {
  const tags = ['svg', 'defs', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polygon', 'polyline', 'text', 'radialGradient', 'linearGradient', 'stop', 'filter', 'feDropShadow', 'feGaussianBlur', 'feOffset', 'feBlend', 'feMerge', 'feTurbulence', 'feDisplacementMap', 'clipPath', 'mask', 'pattern', 'use', 'image', 'foreignObject'];
  const tagCounts = {};
  for (const t of tags) {
    const n = countMatches(svg, new RegExp(`<${t}\\b`, 'g'));
    if (n) tagCounts[t] = n;
  }
  const totalNodes = Object.values(tagCounts).reduce((a, b) => a + b, 0);
  return {
    bytes: Buffer.byteLength(svg),
    totalNodes,
    tagCounts,
    filterRefs: countMatches(svg, /\bfilter="url\(#/g),
    cssDropShadow: countMatches(svg, /drop-shadow\(/g),
    blendModeUses: countMatches(svg, /mix-blend-mode:/g),
    opacityAttrs: countMatches(svg, /\bopacity="/g),
    transformAttrs: countMatches(svg, /\btransform="/g),
    styleAttrs: countMatches(svg, /\bstyle="/g),
    gradientDefs: countMatches(svg, /<(?:radialGradient|linearGradient)\b/g),
    textNodes: tagCounts.text || 0,
    hasImageTag: /<image\b/.test(svg),
    hasDataUri: /data:image\//.test(svg),
  };
}

function median(a) { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }

const samples = [];
for (const [sceneId, kind, t] of SAMPLES) {
  const at = shotAt(tl, t);
  let svg = renderFrame(t, tl);
  // repeat 15 times for generation timing + exact determinism
  const times = [];
  let same = true;
  for (let i = 0; i < 15; i++) {
    const a = performance.now();
    const s = renderFrame(t, tl);
    times.push(performance.now() - a);
    if (s !== svg) same = false;
  }
  const p = profile(svg);
  samples.push({
    t, scene: at.scene.id, shot: at.shot.kind, expectedKind: kind,
    shotMatches: at.shot.kind === kind,
    gen_ms_median: +median(times).toFixed(2),
    gen_ms_min: +Math.min(...times).toFixed(2),
    gen_ms_max: +Math.max(...times).toFixed(2),
    deterministic: same,
    sha256: sha(svg).slice(0, 16),
    ...p,
  });
}

// Shot boundary sanity: every boundary +-1ms resolves to the shot that owns it.
const boundaries = [];
const flat = tl.scenes.flatMap((scene) => scene.shots.map((shot) => ({ scene, shot })));
for (let i = 0; i < flat.length; i++) {
  const { scene, shot } = flat[i];
  const before = shotAt(tl, Math.max(0, shot.start - 0.001));
  const at = shotAt(tl, shot.start + 0.0001);
  boundaries.push({
    index: i + 1, shot: shot.kind, start: shot.start, end: shot.end,
    atStart: at.shot.kind, atStartScene: at.scene.id,
    beforeStart: i === 0 ? null : before.shot.kind,
    ok: at.shot.kind === shot.kind && (i === 0 || before.shot.kind === flat[i - 1].shot.kind),
  });
}

// Subtitles: present inside cue, absent outside; SVG byte delta and node delta.
const cue = tl.cues[0];
const subOn = renderFrame(cue.start + 1, tl, { subtitles: true });
const subOff = renderFrame(cue.start + 1, tl, { subtitles: false });
const gapOn = renderFrame(cue.start - 0.1, tl, { subtitles: true });
const gapOff = renderFrame(cue.start - 0.1, tl, { subtitles: false });

// Scaling arithmetic (clearly labelled as extrapolation, using measured final-render numbers when present).
let finalStats = null;
const finalPath = path.join(ROOT, 'out', 'reports', 'render_final.json');
if (fs.existsSync(finalPath)) finalStats = JSON.parse(fs.readFileSync(finalPath, 'utf8'));
const secPerFrame1w = 0.4; // rough measured single-worker mean across shots (see render_bench.json)
const secPerFrame2w = finalStats ? (finalStats.capture_seconds * finalStats.workers) / finalStats.frames : null; // worker-seconds per frame
const projection = {
  note: 'Extrapolations from the measured final render; not measured at these lengths.',
  measured_final: finalStats ? {
    frames: finalStats.frames, fps: finalStats.fps, duration_s: finalStats.from === 0 ? finalStats.to : null,
    capture_seconds: finalStats.capture_seconds, workers: finalStats.workers,
    effective_fps: finalStats.effective_fps,
    worker_seconds_per_frame: secPerFrame2w ? +(secPerFrame2w).toFixed(3) : null,
  } : null,
  extrapolated: {
    feature_90min: {
      frames: 90 * 60 * tl.meta.fps,
      hours_1_worker_at_0_4s: +((90 * 60 * tl.meta.fps * secPerFrame1w) / 3600).toFixed(1),
      hours_2_workers_at_measured: finalStats ? +((90 * 60 * tl.meta.fps) / finalStats.effective_fps / 3600).toFixed(1) : null,
      jpeg_GB_at_200KB_avg: +((90 * 60 * tl.meta.fps * 190 * 1024) / 1e9).toFixed(1),
    },
  },
};

const result = {
  generatedBy: 'experiments/exp_svg_profile.mjs',
  timestamp: new Date().toISOString(),
  timeline: { duration: tl.duration, fps: tl.fps || tl.meta.fps, frameCount: tl.frameCount, cues: tl.cues.length, sfx: tl.sfx.length },
  samples,
  shapes: {
    min_bytes: Math.min(...samples.map((s) => s.bytes)),
    max_bytes: Math.max(...samples.map((s) => s.bytes)),
    min_nodes: Math.min(...samples.map((s) => s.totalNodes)),
    max_nodes: Math.max(...samples.map((s) => s.totalNodes)),
    any_raster_image: samples.some((s) => s.hasImageTag || s.hasDataUri),
    any_foreign_object: samples.some((s) => (s.tagCounts.foreignObject || 0) > 0),
    any_mask: samples.some((s) => (s.tagCounts.mask || 0) > 0),
    all_deterministic: samples.every((s) => s.deterministic),
  },
  boundaries,
  all_boundaries_ok: boundaries.every((b) => b.ok),
  subtitle_toggle: {
    cue: cue.id,
    insideCue_bytes_on: Buffer.byteLength(subOn),
    insideCue_bytes_off: Buffer.byteLength(subOff),
    delta_bytes: Buffer.byteLength(subOn) - Buffer.byteLength(subOff),
    outsideCue_identical: gapOn === gapOff,
  },
  projection,
};
fs.writeFileSync(path.join(OUT, 'svg_profile.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify({
  shapes: result.shapes,
  samples: samples.map((s) => ({ t: s.t, shot: s.shot, bytes: s.bytes, nodes: s.totalNodes, gen_ms: s.gen_ms_median, filters: s.filterRefs, blends: s.blendModeUses, texts: s.textNodes })),
  boundaries_ok: result.all_boundaries_ok,
  subtitle: result.subtitle_toggle,
  projection: result.projection,
}, null, 1));
