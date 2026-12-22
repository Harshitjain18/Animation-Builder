// Timing tokens: kit validation + pure timing mapping + rendered impact/smear layers.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCreativeKit, CreativeError, TIMING_KEYS } from '../lumen/creative/kit.js';
import { resolveTiming, mapTiming, DEFAULT_HIT_FRACTION, SMEAR_TRUE_SECONDS } from '../lumen/packs/anime/timing.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { createVisualRegistry } from '../lumen/core/registry.js';
import { renderFrame } from '../lumen/core/compose.js';

const EXTERNAL_RE = /<image\b|<foreignObject|data:image|(?:xlink:href|href)\s*=\s*["'](?!#)|url\(\s*["']?https?:|@import|fonts\.googleapis/i;
const BROKEN_RE = /NaN|Infinity|undefined/;
const FACE_HEAD = 'C 52 -124 92 -92 94 -34';

function kitWith(shot, extra = {}) {
  return {
    slug: 'timing_test',
    cast: { a: { name: 'A' } },
    scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'sh', duration: 4, ...shot }] }],
    ...extra,
  };
}

function render(shot, t, scene = {}) {
  const man = defineCreativeProject(kitWith(shot, { scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'sh', duration: 4, ...shot }], ...scene }] }));
  const tl = compileScreenplay(man.screenplay);
  const reg = createVisualRegistry(man.packs);
  return renderFrame(t, tl, reg, { style: man.style, subtitles: false });
}

function assertClean(svg, label) {
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${label}: wrapper`);
  assert.ok(!EXTERNAL_RE.test(svg), `${label}: no external refs`);
  assert.ok(!BROKEN_RE.test(svg), `${label}: no NaN/Infinity/undefined`);
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const dups = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  assert.deepEqual(dups, [], `${label}: unique ids`);
}

test('timing kit validation: defaults, smear true, explicit values, aggregation', () => {
  assert.ok(TIMING_KEYS.includes('hitAt'));
  const plain = normalizeCreativeKit(kitWith({}));
  assert.equal(plain.scenes[0].shots[0].art.timing, undefined, 'omitted timing stays omitted');

  const k = normalizeCreativeKit(kitWith({ timing: { hold: 0.3, anticipation: 0.2, impact: 0.1, smear: true } }));
  assert.deepEqual(k.scenes[0].shots[0].art.timing, { hold: 0.3, anticipation: 0.2, impact: 0.1, smear: SMEAR_TRUE_SECONDS, hitAt: +(4 * DEFAULT_HIT_FRACTION).toFixed(3) });
  const k2 = normalizeCreativeKit(kitWith({ timing: { hitAt: 2.5, smear: 0.2, impact: 0.2 } }));
  assert.deepEqual(k2.scenes[0].shots[0].art.timing, { hold: 0, anticipation: 0, impact: 0.2, smear: 0.2, hitAt: 2.5 });

  let err;
  try {
    normalizeCreativeKit(kitWith({ duration: 2, timing: { hold: -1, anticipation: 'x', impact: 0.5, smear: 'yes', hitAt: -0.2 } }));
  } catch (e) { err = e; }
  assert.ok(err instanceof CreativeError);
  const txt = err.problems.join('\n');
  for (const needle of ['.timing.hold', '.timing.anticipation', '.timing.smear', '.timing.hitAt']) assert.ok(txt.includes(needle), `problem mentions ${needle}: ${txt}`);
  assert.throws(() => normalizeCreativeKit(kitWith({ timing: 5 })), /timing: expected an object/);

  let over;
  try { normalizeCreativeKit(kitWith({ duration: 2, timing: { hold: 0.6, anticipation: 0.4, impact: 0.5, hitAt: 1.7 } })); } catch (e) { over = e; }
  assert.ok(over instanceof CreativeError);
  assert.ok(over.problems.some((p) => /hitAt \+ impact/.test(p)), 'impact overflow checked');
  assert.throws(() => normalizeCreativeKit(kitWith({ duration: 2, timing: { hold: 1.4, anticipation: 0.8 } })), /hold \+ anticipation .* must be less than/);
  assert.throws(() => normalizeCreativeKit(kitWith({ duration: 2, timing: { hold: 1.2, anticipation: 0.4, hitAt: 1.0 } })), /at or after hold \+ anticipation/);
  assert.throws(() => normalizeCreativeKit(kitWith({ duration: 2, timing: { hitAt: 1, smear: 1.4 } })), /cannot be longer than hitAt/);
});

test('mapTiming phases: frozen hold/anticipation, ease-in action, impact freeze/flash, ease-out settle', () => {
  const timing = { hold: 0.4, anticipation: 0.3, impact: 0.18, smear: 0.12, hitAt: 1.5 };
  const f = (t) => mapTiming(timing, t, 4, 24);
  const hold = f(0.2);
  assert.equal(hold.phase, 'hold');
  assert.equal(hold.te, 0);
  assert.equal(hold.windup, 0);
  const ant = f(0.55);
  assert.equal(ant.phase, 'anticipation');
  assert.equal(ant.te, 0, 'animation clock paused during anticipation');
  assert.ok(ant.windup > 0.45, 'windup rises through anticipation');
  assert.ok(f(0.69).windup > 0.9, 'windup peaks at the end of anticipation');
  assert.equal(ant.prog, 0);
  const a1 = f(0.8), a2 = f(1.3), a3 = f(1.499);
  assert.equal(a1.phase, 'action');
  const s0 = f(0.7).te, s1 = f(0.9).te, s2 = f(1.4).te;
  assert.ok(s1 - s0 < s2 - s1, 'ease-in-cubic: spacing widens toward contact');
  assert.ok(a3.te > a2.te && a2.te > a1.te);
  assert.ok(a3.te > 0.75, 'action clock accelerates toward contact');
  const imp0 = mapTiming(timing, 1.5, 4, 24);
  assert.equal(imp0.phase, 'impact');
  assert.equal(imp0.te, 0.8, 'contact reaches full action clock (hitAt - a0)');
  assert.equal(mapTiming(timing, 1.65, 4, 24).te, imp0.te, 'hit-stop freezes animation clock');
  assert.ok(Math.abs(f(1.4999).te - imp0.te) < 0.01, 'action clock is continuous into contact');
  assert.equal(imp0.flash.frame, 0);
  assert.equal(imp0.flash.color, 'white');
  const imp1 = mapTiming(timing, 1.5 + 1 / 24, 4, 24);
  assert.equal(imp1.flash.frame, 1);
  assert.equal(imp1.flash.color, 'black');
  const imp2 = mapTiming(timing, 1.5 + 2 / 24, 4, 24);
  assert.equal(imp2.flash.frame, 2);
  assert.equal(imp2.flash.color, 'white');
  const st = mapTiming(timing, 3.9, 4, 24);
  assert.equal(st.phase, 'settle');
  assert.ok(st.te > f(1.68).te, 'clock resumes after hit-stop');
  assert.equal(st.drive, 1);
  assert.ok(st.prog > 0.95);
  // smear window is [hitAt - smear, hitAt)
  assert.equal(mapTiming(timing, 1.37, 4, 24).smearU, 0);
  assert.ok(mapTiming(timing, 1.44, 4, 24).smearU > 0.4);
  assert.ok(mapTiming(timing, 1.499, 4, 24).smearU > 0.9);
  // inactive passthrough
  const free = mapTiming(undefined, 1.25, 4, 24);
  assert.equal(free.active, false);
  assert.equal(free.phase, 'free');
  assert.equal(free.te, 1.25);
  assert.equal(free.flash, null);
  // defensive clamping for inconsistent direct-manifest timing
  const bad = resolveTiming({ hold: 3, anticipation: 3, impact: 3, hitAt: 0.1 }, 2);
  assert.ok(bad.hitAt >= bad.hold + bad.anticipation - 1e-9 || bad.hold + bad.anticipation <= 2);
  assert.ok(mapTiming({ hold: 3, anticipation: 3, hitAt: 0.1 }, 0.5, 2, 24).te >= 0);
});

test('rendered timing: impact flash alternates white/black with radial lines; smear draws two ghosts', () => {
  const shot = {
    framing: 'action', focus: 'a', expression: 'resolve', pose: 'run', duration: 4,
    timing: { hold: 0.4, anticipation: 0.3, impact: 0.18, smear: 0.12, hitAt: 1.5 },
  };
  const white = render(shot, 1.5, { time: 'night' });
  const black = render(shot, 1.5 + 1 / 24, { time: 'night' });
  const outside = render(shot, 0.2, { time: 'night' });
  const smearF = render(shot, 1.46, { time: 'night' });
  const after = render(shot, 3.0, { time: 'night' });
  for (const [label, svg] of [['white', white], ['black', black], ['outside', outside], ['smear', smearF], ['after', after]]) assertClean(svg, label);
  assert.ok(white.includes('fill="#f8f9ff"'), 'white impact flash rect on frame 0');
  assert.ok(black.includes('stroke="#ffffff"'), 'black impact frame draws white radial lines');
  assert.ok(!black.includes('fill="#f8f9ff"'), 'frame 1 is not white flash');
  assert.ok(!outside.includes('fill="#f8f9ff"'), 'no impact flash during hold');
  assert.ok(!after.includes('fill="#f8f9ff"'), 'no impact flash after impact');
  const rigs = (s) => s.split(FACE_HEAD).length - 1;
  // each full rig draws FACE twice (clipPath + face path); ghosts omit <defs>
  assert.equal(rigs(outside), 2);
  assert.equal(rigs(smearF), 4, 'smear window draws two ghost copies + main');
  assert.equal(rigs(after), 2);
  assert.equal(render(shot, 1.46, { time: 'night' }), smearF, 'deterministic');
});

test('hold and anticipation still render clean SVG for every framing', () => {
  for (const framing of ['wide', 'medium', 'close', 'two', 'insert', 'action']) {
    const shot = {
      framing, duration: 3, focus: 'a', pair: ['a', 'b'],
      timing: { hold: 0.2, anticipation: 0.25, impact: 0.08, smear: false, hitAt: 1.5 },
    };
    const raw = kitWith(shot);
    raw.cast.b = { name: 'B', silent: true };
    const man = defineCreativeProject(raw);
    const tl = compileScreenplay(man.screenplay);
    const reg = createVisualRegistry(man.packs);
    for (const t of [0.1, 0.35, 1.0, 1.5, 1.53, 2.6]) {
      const svg = renderFrame(t, tl, reg, { style: man.style, subtitles: false });
      assertClean(svg, `${framing}@${t}`);
      assert.equal(svg, renderFrame(t, tl, reg, { style: man.style, subtitles: false }), `${framing}@${t} deterministic`);
    }
  }
});
