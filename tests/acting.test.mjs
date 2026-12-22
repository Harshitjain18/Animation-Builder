// Acting tests: poses, gestures, gaze, eyelids, Rhubarb mouth shapes.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCreativeKit, CreativeError, POSES, GESTURES, GAZES, EYES,
} from '../lumen/creative/kit.js';
import { speechAt, RHUBARB_FROM_LEGACY, characterRig } from '../lumen/packs/anime/rig.js';
import { getPalette } from '../lumen/packs/anime/palette.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { createVisualRegistry } from '../lumen/core/registry.js';
import { renderFrame } from '../lumen/core/compose.js';

const EXTERNAL_RE = /<image\b|<foreignObject|data:image|(?:xlink:href|href)\s*=\s*["'](?!#)|url\(\s*["']?https?:|@import|fonts\.googleapis/i;
const BROKEN_RE = /NaN|Infinity|undefined/;

function kitWith(shot, cast) {
  return {
    slug: 'acting_test',
    cast: cast || { a: { name: 'A' }, b: { name: 'B', silent: true } },
    scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'sh', duration: 3, ...shot }] }],
  };
}

function render(t, shot) {
  const man = defineCreativeProject(kitWith(shot));
  const tl = compileScreenplay(man.screenplay);
  const reg = createVisualRegistry(man.packs);
  return renderFrame(t, tl, reg, { style: man.style, subtitles: false });
}

function assertClean(svg, label) {
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${label}: wrapper`);
  assert.ok(!EXTERNAL_RE.test(svg), `${label}: no external refs`);
  assert.ok(!BROKEN_RE.test(svg), `${label}: no NaN/Infinity/undefined`);
  assert.equal(svg, svg.replace(/\r/g, ''), `${label}: single-line-safe`);
}

test('acting kit validation: scalar + maps, defaults, errors and normalized art', () => {
  assert.deepEqual(POSES, ['stand', 'lookUp', 'turn', 'reach', 'run', 'walk', 'point', 'bow']);
  assert.deepEqual(GESTURES, ['none', 'wave', 'point', 'handOnHip', 'bothArms', 'handToHeart']);
  assert.deepEqual(GAZES, ['camera', 'partner', 'left', 'right', 'up', 'down']);
  assert.deepEqual(EYES, ['auto', 'half', 'narrow', 'wide', 'closed']);

  const plain = normalizeCreativeKit(kitWith({ focus: 'a' }));
  const pa = plain.scenes[0].shots[0].art;
  assert.equal(pa.pose, 'stand');
  assert.equal(pa.gesture, 'none');
  assert.deepEqual(pa.gestures, {});
  assert.equal(pa.gaze, 'camera');
  assert.deepEqual(pa.gazes, {});
  assert.equal(pa.eyes, 'auto');
  assert.deepEqual(pa.eyeStates, {});

  // scalar defaults overridden per character; `gaze`/`eyes` also accept direct maps
  const k = normalizeCreativeKit(kitWith({
    focus: 'a', gesture: 'wave', gestures: { a: 'handOnHip', b: 'bothArms' },
    gaze: { a: 'partner', b: 'down' }, eyes: { a: 'narrow', b: 'closed' },
  }));
  const art = k.scenes[0].shots[0].art;
  assert.equal(art.gesture, 'wave');
  assert.deepEqual(art.gestures, { a: 'handOnHip', b: 'bothArms' });
  assert.equal(art.gaze, 'camera');
  assert.deepEqual(art.gazes, { a: 'partner', b: 'down' });
  assert.equal(art.eyes, 'auto');
  assert.deepEqual(art.eyeStates, { a: 'narrow', b: 'closed' });

  const k2 = normalizeCreativeKit(kitWith({ focus: 'a', gaze: 'left', eyes: 'wide', pose: 'bow' }));
  const art2 = k2.scenes[0].shots[0].art;
  assert.equal(art2.gaze, 'left');
  assert.equal(art2.eyes, 'wide');
  assert.equal(art2.pose, 'bow');

  // action framing still defaults pose to run unless overridden
  const k3 = normalizeCreativeKit(kitWith({ focus: 'a', framing: 'action' }));
  assert.equal(k3.scenes[0].shots[0].art.pose, 'run');

  let err;
  try {
    normalizeCreativeKit(kitWith({
      focus: 'a', gesture: 'dance', gestures: { ghost: 'wave' },
      gaze: { a: 'sideways' }, gazes: 'up', eyes: 'squint', eyeStates: { z: 'closed' },
    }));
  } catch (e) { err = e; }
  assert.ok(err instanceof CreativeError);
  const txt = err.problems.join('\n');
  assert.ok(txt.includes('scenes[0].shots[0].gesture: unknown gesture "dance"'), txt);
  assert.ok(txt.includes('gestures: unknown character "ghost"'), txt);
  assert.ok(txt.includes('gaze.a: unknown gaze "sideways"'), txt);
  assert.ok(txt.includes('gazes: expected { characterId: gaze }'), txt);
  assert.ok(txt.includes('eyes: unknown eyes "squint"'), txt);
  assert.ok(txt.includes('eyeStates: unknown character "z"'), txt);

  assert.throws(() => normalizeCreativeKit(kitWith({ focus: 'a', gestures: [] })), /gestures: expected \{ characterId: gesture \}/);
  assert.throws(() => normalizeCreativeKit(kitWith({ focus: 'a', eyes: { a: 'glazed' } })), /eyes\.a: unknown eyes "glazed"/);
});

test('poses, gestures, gazes and eye states render clean, deterministic, distinct', () => {
  const one = (shot, t = 0.8) => render(t, shot);
  const baseShot = { framing: 'medium', focus: 'a' };
  const baseline = one(baseShot);
  assertClean(baseline, 'baseline');

  for (const pose of POSES) {
    const svg = one({ ...baseShot, pose });
    assertClean(svg, `pose ${pose}`);
    assert.equal(svg, one({ ...baseShot, pose }), `pose ${pose} deterministic`);
    if (pose === 'stand') assert.equal(svg, baseline, 'stand equals default');
    else assert.notEqual(svg, baseline, `pose ${pose} changes the rig`);
  }
  for (const gesture of GESTURES) {
    const svg = one({ ...baseShot, gesture });
    assertClean(svg, `gesture ${gesture}`);
    assert.equal(svg, one({ ...baseShot, gesture }), `gesture ${gesture} deterministic`);
    if (gesture === 'none') assert.equal(svg, baseline, 'none equals default');
    else assert.notEqual(svg, baseline, `gesture ${gesture} changes the rig`);
  }
  for (const gaze of ['left', 'right', 'up', 'down']) {
    const svg = one({ ...baseShot, gaze });
    assertClean(svg, `gaze ${gaze}`);
    assert.notEqual(svg, baseline, `gaze ${gaze} changes the rig`);
    assert.equal(svg, one({ ...baseShot, gaze }), `gaze ${gaze} deterministic`);
  }
  assert.equal(one({ ...baseShot, gaze: 'camera' }), baseline, 'camera gaze equals default');
  for (const eyes of ['half', 'narrow', 'wide', 'closed']) {
    const svg = one({ ...baseShot, eyes });
    assertClean(svg, `eyes ${eyes}`);
    assert.notEqual(svg, baseline, `eyes ${eyes} changes the rig`);
    assert.equal(svg, one({ ...baseShot, eyes }), `eyes ${eyes} deterministic`);
  }
  assert.equal(one({ ...baseShot, eyes: 'auto' }), baseline, 'auto eyes equal default');
  // the point gesture reuses the pointing arm and does not double-draw with pose point
  assert.equal(one({ ...baseShot, gesture: 'point' }), one({ ...baseShot, pose: 'point' }), 'gesture point matches pose point');
  assert.equal(one({ ...baseShot, pose: 'point', gesture: 'point' }), one({ ...baseShot, pose: 'point' }), 'gesture point skips when pose points');
});

test('sampled acting combinations render clean across framings', () => {
  const combos = [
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
  combos.forEach((shot, i) => {
    for (const t of [0.2, 0.8, 2.2]) {
      const svg = render(t, shot);
      assertClean(svg, `combo ${i}@${t}`);
      assert.equal(svg, render(t, shot), `combo ${i}@${t} deterministic`);
    }
  });
});

test('partner gaze resolves to the staged partner side for the flipped right character', () => {
  function seedOf(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) >>> 0;
    return (h % 10000) / 10000;
  }
  const pair = ['a', 'b'];
  const swapped = seedOf(pair.join('+')) > 0.5;
  const leftId = swapped ? 'b' : 'a';
  const rightId = swapped ? 'a' : 'b';
  const base = { framing: 'two', pair, duration: 3 };
  const partner = render(0.8, { ...base, gazes: { a: 'partner', b: 'partner' } });
  const expected = render(0.8, { ...base, gazes: { [leftId]: 'right', [rightId]: 'left' } });
  assertClean(partner, 'partner gaze');
  assert.equal(partner, expected, 'partner gaze equals explicit screen directions');
  assert.notEqual(partner, render(0.8, { ...base, gazes: { a: 'camera', b: 'camera' } }), 'partner differs from camera');
  // no partner on screen -> camera fallback
  const solo = { framing: 'medium', focus: 'a', duration: 3 };
  assert.equal(render(0.8, { ...solo, gaze: 'partner' }), render(0.8, solo), 'solo partner gaze falls back to camera');
});

test('speechAt maps legacy visemes to Rhubarb shapes, passes Rhubarb through, falls back to C', () => {
  const ctxFor = (shape, extra = {}) => ({
    shot: {
      dialogue: [{
        speaker: 'a', start: 0, envelope: new Array(10).fill(1), envRate: 30,
        words: [{ start: 0, end: 0.6, vis: [[shape, 0, 1]] }], ...extra,
      }],
    },
    tg: 0.1,
  });
  const expected = { A: 'D', E: 'B', O: 'E', U: 'F', F: 'G', M: 'A' };
  assert.deepEqual(RHUBARB_FROM_LEGACY, expected);
  for (const [legacy, rhubarb] of Object.entries(expected)) {
    const out = speechAt(ctxFor(legacy), 'a');
    assert.equal(out.talking, true, `${legacy} talking`);
    assert.equal(out.shape, rhubarb, `${legacy} -> ${rhubarb}`);
  }
  for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X']) {
    assert.equal(speechAt(ctxFor(s, { visemeSet: 'rhubarb' }), 'a').shape, s, `rhubarb passthrough ${s}`);
  }
  assert.equal(speechAt(ctxFor('Z'), 'a').shape, 'C', 'unknown shape fallback');
  const noWords = {
    shot: { dialogue: [{ speaker: 'a', start: 0, envelope: new Array(10).fill(1), envRate: 30 }] },
    tg: 0.1,
  };
  const talk = speechAt(noWords, 'a');
  assert.equal(talk.talking, true);
  assert.equal(talk.shape, 'C', 'talking without a shape uses C');
  const off = speechAt({ shot: { dialogue: [{ speaker: 'a', start: 2, envelope: [1, 1, 1], envRate: 30 }] }, tg: 0.1 }, 'a');
  assert.equal(off.talking, false);
  assert.equal(off.shape, null);
});

test('Rhubarb mouth shapes render nine distinct clean rigs', () => {
  const char = {
    name: 'A', role: 'lead', hair: 'long', outfit: 'sailor', ahoge: false, expression: 'neutral', silent: true,
    colors: { skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5', outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d' },
  };
  const palette = getPalette('dusk');
  const rig = (shape) => characterRig({
    id: 'a', char, palette, time: 'dusk', tg: 0.8, t: 0.8, expression: 'neutral', pose: 'stand',
    x: 640, y: 360, speech: { talking: true, amp: 0.9, shape },
  });
  const seen = new Map();
  const assertRigClean = (svg, label) => {
    assert.ok(svg.startsWith('<g') && svg.endsWith('</g>'), `${label}: rig wrapper`);
    assert.ok(!EXTERNAL_RE.test(svg), `${label}: no external refs`);
    assert.ok(!BROKEN_RE.test(svg), `${label}: no NaN/Infinity/undefined`);
  };
  for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X']) {
    const svg = rig(s);
    assertRigClean(svg, `mouth ${s}`);
    assert.equal(svg, rig(s), `mouth ${s} deterministic`);
    assert.ok(!seen.has(svg), `mouth ${s} unique (collides with ${seen.get(svg)})`);
    seen.set(svg, s);
  }
  // gaze flip compensation: same world direction renders mirrored local look
  const plain = characterRig({ id: 'a', char, palette, time: 'dusk', tg: 0.8, t: 0.8, pose: 'stand', gaze: 'right' });
  const flipped = characterRig({ id: 'a', char, palette, time: 'dusk', tg: 0.8, t: 0.8, pose: 'stand', gaze: 'right', flip: true });
  assert.match(plain, /scale\(1 1\)/);
  assert.ok(flipped.includes('scale(-1 1)'));
  assert.notEqual(plain, flipped);
  const rightEyeCx = (svg) => (svg.match(/clip-path="url\(#an-eye-a-r\)"><ellipse cx="([-\d.]+)"/) || [])[1];
  assert.equal(rightEyeCx(plain), '5', 'looking right moves the iris +5 locally');
  assert.equal(rightEyeCx(flipped), '-5', 'flipped rig compensates so world gaze is still right');
});
