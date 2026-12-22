// Staging, costume continuity and cast-role validation tests.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCreativeKit, CreativeError, STAGING, HAIR_STYLES, OUTFITS, ROLES,
} from '../lumen/creative/kit.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { createVisualRegistry } from '../lumen/core/registry.js';
import { renderFrame } from '../lumen/core/compose.js';
import { characterRig } from '../lumen/packs/anime/rig.js';
import { getPalette } from '../lumen/packs/anime/palette.js';

const EXTERNAL_RE = /<image\b|<foreignObject|data:image|(?:xlink:href|href)\s*=\s*["'](?!#)|url\(\s*["']?https?:|@import|fonts\.googleapis/i;
const BROKEN_RE = /NaN|Infinity|undefined/;

function twoCast(extra = {}) {
  return {
    a: { name: 'Aoi', hair: 'long', outfit: 'sailor', silent: true },
    b: { name: 'B', hair: 'short', outfit: 'coat', silent: true },
    ...extra,
  };
}

function renderKit(kit, shotIndex = 0, t = 0.8) {
  const man = defineCreativeProject(kit);
  const tl = compileScreenplay(man.screenplay);
  const reg = createVisualRegistry(man.packs);
  const shot = tl.scenes.flatMap((s) => s.shots)[shotIndex];
  return renderFrame(shot.start + t, tl, reg, { style: man.style, subtitles: false });
}

function assertClean(svg, label) {
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${label}: wrapper`);
  assert.ok(!EXTERNAL_RE.test(svg), `${label}: no external refs`);
  assert.ok(!BROKEN_RE.test(svg), `${label}: no NaN/Infinity/undefined`);
}

test('staging validation: defaults, all four two-shots, errors on bad values and non-two use', () => {
  const base = (shot, cast) => ({
    slug: 'stage_test',
    cast: cast || twoCast(),
    scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'sh', duration: 3, framing: 'two', ...shot }] }],
  });
  const plain = normalizeCreativeKit(base({}));
  const art = plain.scenes[0].shots[0].art;
  assert.equal(art.staging, 'split');
  assert.deepEqual(art.outfits, { a: 'sailor', b: 'coat' });

  STAGING.forEach((staging, i) => {
    const kit = normalizeCreativeKit({
      slug: 'stage_test',
      cast: twoCast(),
      scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: `sh${i}`, duration: 3, framing: 'two', staging }] }],
    });
    assert.equal(kit.scenes[0].shots[0].art.staging, staging);
  });

  let err;
  try {
    normalizeCreativeKit({
      slug: 'stage_test',
      cast: twoCast({ c: { name: 'C', role: 'hero', outfit: 'cape' } }),
      scenes: [{
        id: 's', outfits: { ghost: 'coat' }, shots: [
          { id: 'a', duration: 3, framing: 'medium', staging: 'apart' },
          { id: 'b', duration: 3, framing: 'two', staging: 'sideways', outfits: { a: 'cape' } },
          { id: 'c', duration: 3, framing: 'two', pair: ['a', 'b'], outfits: 'coat' },
        ],
      }],
    });
  } catch (e) { err = e; }
  assert.ok(err instanceof CreativeError, 'expected CreativeError');
  const txt = err.problems.join('\n');
  assert.ok(txt.includes('cast.c.role: unknown role "hero"'), txt);
  assert.ok(txt.includes('scenes[0].shots[0].staging: only valid when framing is "two"'), txt);
  assert.ok(txt.includes('scenes[0].shots[1].staging: unknown staging "sideways"'), txt);
  assert.ok(txt.includes('outfits: unknown character "ghost"'), txt);
  assert.ok(txt.includes('outfits.a: unknown outfit "cape"'), txt);
  assert.ok(txt.includes('scenes[0].shots[2].outfits: expected { characterId: outfit }'), txt);

  // valid roles pass through; omitted role defaults to lead
  const roles = normalizeCreativeKit({
    slug: 'role_test',
    cast: { a: { name: 'A', silent: true }, b: { name: 'B', role: 'support', silent: true }, c: { name: 'C', role: 'narrator', silent: true } },
    scenes: [{ id: 's', shots: [{ id: 'x', duration: 2 }] }],
  });
  assert.deepEqual(Object.values(roles.cast).map((c) => c.role), ['lead', 'support', 'narrator']);
  assert.deepEqual(ROLES, ['lead', 'support', 'narrator']);
});

test('scene outfits carry forward and shot outfits override one shot only', () => {
  const scenes = [
    { id: 's1', outfits: { a: 'hoodie' }, shots: [{ id: 'x1', duration: 2, focus: 'a' }] },
    {
      id: 's2',
      shots: [
        { id: 'x2', duration: 2, focus: 'a', outfits: { a: 'dress' } },
        { id: 'x3', duration: 2, focus: 'a' },
      ],
    },
    { id: 's3', outfits: { b: 'shirt' }, shots: [{ id: 'x4', duration: 2, focus: 'a' }] },
  ];
  const kit = normalizeCreativeKit({ slug: 'outfit_test', cast: twoCast(), scenes });
  const art = kit.scenes.flatMap((s) => s.shots).map((s) => s.art.outfits);
  assert.deepEqual(art, [
    { a: 'hoodie', b: 'coat' },
    { a: 'dress', b: 'coat' },
    { a: 'hoodie', b: 'coat' },
    { a: 'hoodie', b: 'shirt' },
  ]);

  // Rendering matches a film whose cast starts in the carried outfit (same shot ids).
  const make = (castOutfitA, sceneOutfits) => ({
    slug: 'outfit_render',
    cast: twoCast({ a: { name: 'Aoi', hair: 'long', outfit: castOutfitA, silent: true } }),
    scenes: [{
      id: 's', setting: 'rooftop', time: 'dusk',
      ...(sceneOutfits ? { outfits: sceneOutfits } : {}),
      shots: [{ id: 'same_shot', duration: 2, focus: 'a', framing: 'medium' }],
    }],
  });
  const carried = renderKit(make('sailor', { a: 'dress' }));
  const baseline = renderKit(make('dress'));
  assertClean(carried, 'carried outfit');
  assert.equal(carried, baseline, 'carried scene outfit renders identically to cast outfit');
  assert.notEqual(carried, renderKit(make('sailor')), 'outfit change alters the rig');

  const shotOnly = normalizeCreativeKit({
    slug: 'outfit_shot', cast: twoCast(),
    scenes: [{ id: 's', shots: [{ id: 'one', duration: 2, focus: 'a', outfits: { a: 'hoodie' } }, { id: 'two', duration: 2, focus: 'a' }] }],
  });
  assert.deepEqual(shotOnly.scenes[0].shots[0].art.outfits, { a: 'hoodie', b: 'coat' });
  assert.deepEqual(shotOnly.scenes[0].shots[1].art.outfits, { a: 'sailor', b: 'coat' });
});

test('all four two-shot stagings render clean, deterministic and visually distinct', () => {
  const svgs = {};
  for (const staging of STAGING) {
    const kit = {
      slug: 'stage_render',
      cast: twoCast(),
      scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'pair', duration: 3, framing: 'two', staging, focus: 'a' }] }],
    };
    const svg = renderKit(kit);
    assertClean(svg, `staging ${staging}`);
    assert.equal(svg, renderKit(kit), `staging ${staging} deterministic`);
    svgs[staging] = svg;
  }
  const seen = new Map();
  for (const staging of STAGING) {
    assert.ok(!seen.has(svgs[staging]), `staging ${staging} collides with ${seen.get(svgs[staging])}`);
    seen.set(svgs[staging], staging);
  }
  // default staging (omitted) equals split
  const noStaging = {
    slug: 'stage_render', cast: twoCast(),
    scenes: [{ id: 's', setting: 'rooftop', time: 'dusk', shots: [{ id: 'pair', duration: 3, framing: 'two', focus: 'a' }] }],
  };
  assert.equal(renderKit(noStaging), svgs.split, 'omitted staging defaults to split');
  // walk/gesture layers stay compatible with over-shoulder back view
  const acting = {
    slug: 'stage_render', cast: twoCast(),
    scenes: [{ id: 's', setting: 'rooftop', time: 'night', weather: 'rain', shots: [{
      id: 'pair_act', duration: 3, framing: 'two', staging: 'overShoulder', focus: 'a',
      pose: 'walk', gestures: { a: 'wave', b: 'handOnHip' }, gazes: { a: 'partner', b: 'partner' },
    }] }],
  };
  for (const t of [0.2, 1.1, 2.4]) assertClean(renderKit(acting, 0, t), `overShoulder acting@${t}`);
});

test('back view renders clean distinct rigs across every hair and outfit, without a face', () => {
  const seen = new Set();
  for (const hair of HAIR_STYLES) {
    for (const outfit of OUTFITS) {
      const char = {
        name: 'X', role: 'lead', hair, outfit, ahoge: hair === 'short', expression: 'neutral', silent: true,
        colors: { skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5', outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d' },
      };
      const svg = characterRig({ id: 'bk', char, palette: getPalette('dusk'), time: 'dusk', tg: 0.8, x: 200, y: 500, scale: 1.5, back: true });
      assert.ok(svg.startsWith('<g') && svg.endsWith('</g>'), `back ${hair}/${outfit}: wrapper`);
      assert.ok(!BROKEN_RE.test(svg), `back ${hair}/${outfit}: no NaN/Infinity/undefined`);
      assert.ok(!svg.includes('clipPath') && !svg.includes('an-eye-'), `back ${hair}/${outfit}: no face/eyes`);
      assert.ok(!seen.has(svg), `back ${hair}/${outfit}: unique`);
      seen.add(svg);
    }
  }
  const char = {
    name: 'X', role: 'lead', hair: 'long', outfit: 'sailor', ahoge: false, expression: 'neutral', silent: true,
    colors: { skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5', outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d' },
  };
  const front = characterRig({ id: 'f', char, palette: getPalette('dusk'), tg: 0.8 });
  const back = characterRig({ id: 'f', char, palette: getPalette('dusk'), tg: 0.8, back: true });
  assert.notEqual(front, back);
});
