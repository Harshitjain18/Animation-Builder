// Creative layer integration tests: kit -> manifest compiler -> anime visual pack -> frames.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { normalizeCreativeKit, FRAMINGS, SETTINGS, TIMES, WEATHERS, HAIR_STYLES, OUTFITS, EXPRESSIONS } from '../lumen/creative/kit.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { createAnimePack, ANIME_PACK_VERSION, SYMBOL_NAMES, animeDefs } from '../lumen/packs/anime/index.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { createVisualRegistry } from '../lumen/core/registry.js';
import { renderFrame } from '../lumen/core/compose.js';
import { loadProject } from '../lumen/core/project.js';

const EXTERNAL_RE = /<image\b|<foreignObject|data:image|(?:xlink:href|href)\s*=\s*["'](?!#)|url\(\s*["']?https?:|@import|fonts\.googleapis/i;
const BROKEN_RE = /NaN|Infinity|undefined/;

function duplicateIds(svg) {
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

function assertHygiene(svg, label) {
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${label}: svg wrapper`);
  assert.ok(!EXTERNAL_RE.test(svg), `${label}: no external image/font/url references`);
  assert.ok(!BROKEN_RE.test(svg), `${label}: no NaN/Infinity/undefined`);
  const dup = duplicateIds(svg);
  assert.deepEqual(dup, [], `${label}: duplicate ids`);
}

test('defineCreativeProject returns a normal manifest with a creative descriptor', () => {
  const raw = {
    slug: 'unit_demo',
    title: 'Unit Demo',
    logline: 'A test short.',
    cast: { a: { name: 'A', expression: 'soft' }, b: { name: 'B', silent: true } },
    scenes: [{ id: 's', setting: 'street', time: 'night', weather: 'rain', shots: [
      { id: 'x', framing: 'close', focus: 'a', duration: 3, dialogue: [{ speaker: 'a', text: 'Testing.' }] },
    ] }],
  };
  const man = defineCreativeProject(raw);
  assert.equal(man.slug, 'unit_demo');
  assert.equal(man.title, 'Unit Demo');
  assert.equal(man.outDir, 'out/unit_demo');
  assert.deepEqual(man.creative, { source: 'creative-kit', kitVersion: 1, pack: 'anime', packVersion: ANIME_PACK_VERSION });
  assert.equal(man.packs.length, 1);
  assert.equal(man.packs[0].id, 'anime');
  assert.equal(typeof man.packs[0].shots.anime, 'function');
  assert.equal(typeof man.packs[0].defs, 'function');
  assert.ok(man.screenplay && Array.isArray(man.screenplay.scenes));
  assert.equal(man.screenplay.cast.a.expression, 'soft');
  assert.equal(man.audio.score.pack, 'preset:anime');

  const tl = compileScreenplay(man.screenplay);
  assert.equal(tl.duration, 3);
  assert.equal(tl.cues.length, 1);
  assert.equal(tl.scenes[0].shots[0].art.framing, 'close');
  const reg = createVisualRegistry(man.packs);
  const svg = renderFrame(1.2, tl, reg, { style: man.style, subtitles: false });
  assertHygiene(svg, 'unit_demo');
});

test('pack factory accepts cast or kit and defs/symbols are asset-free', () => {
  const cast = { a: { name: 'A', colors: { skin: '#f6d7c3', hair: '#2a2740', eye: '#5b7bd5', outfit: '#e9e4f2', accent: '#e2607a', line: '#221a2d' }, hair: 'long', outfit: 'sailor', ahoge: false, expression: 'soft' } };
  const p1 = createAnimePack(cast);
  const p2 = createAnimePack({ cast });
  assert.equal(p1.id, 'anime');
  assert.equal(p1.version, ANIME_PACK_VERSION);
  assert.equal(p1.defs(), p2.defs());
  assert.ok(p1.defs().length > 1000);
  assert.ok(!EXTERNAL_RE.test(p1.defs()));
  assert.deepEqual(SYMBOL_NAMES.slice().sort(), ['bird', 'lantern', 'letter', 'petal', 'snow', 'star']);
  // duplicate pack ids are rejected by the registry
  assert.throws(() => createVisualRegistry([p1, p2]), /Duplicate visual pack id: anime/);

  // every insert symbol renders deterministically
  for (const sym of SYMBOL_NAMES) {
    const man = defineCreativeProject({
      slug: 'sym',
      cast: { a: { name: 'A' } },
      scenes: [{ id: 's', setting: 'abstract', time: 'dusk', shots: [{ id: 'i', framing: 'insert', duration: 2, symbol: sym }] }],
    });
    const tl = compileScreenplay(man.screenplay);
    const reg = createVisualRegistry(man.packs);
    const a = renderFrame(0.9, tl, reg, { style: man.style, subtitles: false });
    const b = renderFrame(0.9, tl, reg, { style: man.style, subtitles: false });
    assert.equal(a, b, `symbol ${sym} deterministic`);
    assertHygiene(a, `symbol ${sym}`);
  }
});

test('every setting × time × framing × weather renders deterministic, clean SVG', () => {
  let combos = 0;
  let maxBytes = 0;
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
          assert.equal(man.creative.pack, 'anime');
          const tl = compileScreenplay(man.screenplay);
          const reg = createVisualRegistry(man.packs);
          assert.equal(tl.scenes[0].shots[0].art.framing, framing, `${setting}/${time}/${framing}/${weather}: framing reaches pack`);
          const label = `${setting}/${time}/${framing}/${weather}`;
          const t = 0.9;
          const svg = renderFrame(t, tl, reg, { style: man.style, subtitles: false });
          const svg2 = renderFrame(t, tl, reg, { style: man.style, subtitles: false });
          assert.equal(svg, svg2, `${label}: deterministic`);
          assertHygiene(svg, label);
          assert.ok(svg.length > 1500, `${label}: non-trivial frame`);
          maxBytes = Math.max(maxBytes, svg.length);
          combos++;
        }
      }
    }
  }
  assert.equal(combos, SETTINGS.length * TIMES.length * FRAMINGS.length * WEATHERS.length);
  assert.ok(maxBytes < 400_000, `largest frame ${maxBytes} bytes stays sane`);
});

test('every hair × outfit × expression renders deterministic, clean SVG', () => {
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
        const svg = renderFrame(0.8, tl, reg, { style: kit.style, subtitles: false });
        const svg2 = renderFrame(0.8, tl, reg, { style: kit.style, subtitles: false });
        assert.equal(svg, svg2, `${hair}/${outfit}/${expression}: deterministic`);
        assertHygiene(svg, `${hair}/${outfit}/${expression}`);
      }
    }
  }
});

test('anime pack tolerates an empty cast without crashing', () => {
  const man = defineCreativeProject({
    slug: 'empty',
    cast: { a: { name: 'A' } },
    scenes: [{ id: 's', setting: 'rooftop', time: 'dawn', shots: [{ id: 'w', framing: 'wide', duration: 1.5, cast: ['a'] }] }],
  });
  const tl = compileScreenplay(man.screenplay);
  const reg = createVisualRegistry([createAnimePack({})]);
  const svg = renderFrame(0.7, tl, reg, { style: man.style, subtitles: false });
  assertHygiene(svg, 'empty cast');
});

test('Afterglow demo kit compiles to the shipped 3-scene / 7-shot film', async () => {
  const state = await loadProject('afterglow', {
    outDir: path.join(os.tmpdir(), 'lumen-test-afterglow-no-out'),
    attachVoiceManifest: false,
  });
  const { tl, project, registry } = state;
  assert.equal(project.slug, 'afterglow');
  assert.equal(project.title, 'Afterglow');
  assert.equal(project.creative.source, 'creative-kit');
  assert.equal(tl.duration, 19.8);
  assert.equal(tl.frameCount, 475);
  assert.equal(tl.meta.width, 1280);
  assert.equal(tl.meta.height, 720);
  assert.equal(tl.meta.fps, 24);
  assert.equal(tl.scenes.length, 3);
  const shots = tl.scenes.flatMap((s) => s.shots);
  assert.equal(shots.length, 7);
  assert.equal(tl.cues.length, 4);
  assert.equal(tl.sfx.length, 8);
  assert.deepEqual(shots.map((s) => s.art.framing), ['wide', 'close', 'action', 'insert', 'medium', 'two', 'insert']);
  assert.deepEqual(tl.cues.map((c) => c.speaker), ['hina', 'sora', 'hina', 'sora']);
  assert.equal(project.audio.score.pack, 'preset:anime');
  assert.equal(project.audio.score.config.tempo, 76);
  assert.equal(project.audio.score.config.key, 'D');
  assert.equal(project.checks.expect.duration, 19.8);
  assert.equal(project.checks.expect.shots, 7);
  assert.equal(project.delivery.stills.length, 3);
  assert.ok(registry.has('anime'));
  // cue starts stay inside their shots and dialogue never overruns the shot on the estimate
  for (const c of tl.cues) {
    const sh = tl.scenes[c.sceneIndex].shots[c.shotIndex];
    assert.ok(c.start >= sh.start - 1e-9 && c.start < sh.end, `cue ${c.id} inside shot`);
  }
  for (const sh of shots) {
    const a = renderFrame(sh.start + sh.duration * 0.5, tl, registry, { style: state.style, subtitles: false });
    const b = renderFrame(sh.start + sh.duration * 0.5, tl, registry, { style: state.style, subtitles: false });
    assert.equal(a, b, `${sh.id} deterministic`);
    assertHygiene(a, sh.id);
  }
});
