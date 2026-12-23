// Series bible + episode compiler/report/layout checks (lumen/creative/series.js, episode.js).
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CreativeError } from '../lumen/creative/kit.js';
import { normalizeSeriesBible, applySeriesBible } from '../lumen/creative/series.js';
import {
  defineEpisodeProject, buildEpisodeReport, validateEpisodeLayout, EPISODE_SEGMENT_KINDS,
} from '../lumen/creative/episode.js';
import { compileScreenplay } from '../lumen/core/timeline.js';
import { runChecks } from '../lumen/checks.js';

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

const sceneLine = (id, dur, text = 'Hi.') => ({
  id, setting: 'rooftop', time: 'dusk',
  shots: [{ id: `${id}_sh`, duration: dur, framing: 'medium', dialogue: [{ speaker: 'hina', text }] }],
});

function episodeRaw(overrides = {}) {
  return {
    slug: 'ep_test',
    title: 'Test Episode',
    series: {
      slug: 'lanterns',
      title: 'Lanterns',
      cast: { hina: { hair: 'long', outfit: 'sailor', role: 'lead' }, sora: { hair: 'short', outfit: 'coat' } },
      style: { grain: 0.12, subtitles: { fontSize: 30 } },
      audio: { score: { pack: 'preset:anime', config: { tempo: 84, key: 'A' } }, mix: { targets: { lufs: -16 } } },
      delivery: { stills: [1.5, 6.5] },
      format: { width: 1280, height: 720, fps: 24 },
    },
    cast: { hina: { expression: 'smile' } },
    targetDuration: 10,
    titleCard: { text: 'Episode One', sub: 'The Lantern' },
    endCard: { text: 'To Be Continued', duration: 2 },
    segments: [
      { id: 'act1', title: 'Dusk', kind: 'act', duration: 2, scenes: [sceneLine('a1', 2)] },
      { id: 'inter', title: 'Interlude', kind: 'interlude', duration: 3, scenes: [sceneLine('i1', 3, 'Later.')] },
    ],
    delivery: { poster: false, srt: false, stills: [] },
    ...overrides,
  };
}

test('series bible merges cast/style/audio per key into a kit without mutation', () => {
  const bible = deepFreeze({
    slug: 'lanterns',
    cast: {
      hina: { hair: 'long', outfit: 'sailor', colors: { hair: '#112233' } },
      sora: { hair: 'short', outfit: 'coat' },
    },
    style: { grain: 0.1, subtitles: { fontSize: 28, baselineY: 650 } },
    audio: { score: { pack: 'preset:anime', config: { tempo: 84, key: 'A', brightness: 0.4 } }, mix: { targets: { lufs: -16 } } },
    delivery: { stills: [1, 5], poster: { at: 2 } },
    format: { width: 1280, height: 720, fps: 24 },
  });
  const kit = deepFreeze({
    slug: 'ep1',
    cast: { hina: { expression: 'resolve', colors: { hair: '#445566' } }, newbie: { hair: 'bob' } },
    style: { grain: 0.2, subtitles: { fontSize: 32 } },
    audio: { score: { config: { tempo: 92 } } },
    delivery: { stills: [9] },
    format: { width: 1920 },
  });
  const before = JSON.stringify([bible, kit]);
  const merged = applySeriesBible(kit, bible);
  assert.equal(JSON.stringify([bible, kit]), before, 'inputs untouched');

  assert.equal(merged.cast.hina.hair, 'long');
  assert.equal(merged.cast.hina.outfit, 'sailor');
  assert.equal(merged.cast.hina.expression, 'resolve');
  assert.deepEqual(merged.cast.hina.colors, { hair: '#445566' }, 'episode colors override bible colors as a unit');
  assert.equal(merged.cast.sora.hair, 'short');
  assert.equal(merged.cast.newbie.hair, 'bob');
  assert.equal(merged.style.grain, 0.2);
  assert.deepEqual(merged.style.subtitles, { fontSize: 32, baselineY: 650 });
  assert.equal(merged.audio.score.pack, 'preset:anime');
  assert.deepEqual(merged.audio.score.config, { tempo: 92, key: 'A', brightness: 0.4 });
  assert.deepEqual(merged.audio.mix, { targets: { lufs: -16 } });
  assert.deepEqual(merged.delivery, { stills: [9], poster: { at: 2 } });
  assert.deepEqual(merged.format, { width: 1920, height: 720, fps: 24 });
  assert.equal(merged.slug, 'ep1');

  // A kit without a series passes straight through validation with sane errors.
  const bad = [];
  for (const raw of [null, { slug: 'Bad Slug' }, { slug: 'ok', cast: [], style: 'x', format: 4, delivery: [], audio: 1 }, { slug: 'ok', cast: { a: 3 } }]) {
    try { normalizeSeriesBible(raw); } catch (e) { bad.push(e.problems.length); }
  }
  assert.equal(bad.length, 4);
  assert.ok(bad.every((n) => n >= 1));
});

test('episode compiler flattens cards and segments with series defaults and declared durations', () => {
  const raw = episodeRaw();
  const manifest = defineEpisodeProject(raw);
  const ep = manifest.episode;
  assert.equal(ep.version, 1);
  assert.equal(ep.series, 'lanterns');
  assert.equal(ep.targetDuration, 10);
  assert.equal(ep.totalDuration, 10);
  assert.deepEqual(ep.segments.map((s) => s.id), ['title_card', 'act1', 'inter', 'end_card']);
  assert.deepEqual(ep.segments.map((s) => s.kind), ['title', 'act', 'interlude', 'credits']);
  assert.deepEqual(ep.segments.map((s) => s.start), [0, 3, 5, 8]);
  assert.deepEqual(ep.segments.map((s) => s.end), [3, 5, 8,10]);
  assert.equal(ep.segments[1].declaredDuration, 2);
  assert.equal(ep.segments[0].declaredDuration, undefined);
  assert.deepEqual(ep.segments.map((s) => s.scene_range), [[0, 0], [1, 1], [2, 2], [3, 3]]);
  assert.deepEqual(ep.segments.map((s) => s.shots), [1, 1, 1, 1]);
  assert.deepEqual(ep.segments.map((s) => s.cues), [0, 1, 1, 0]);

  // Flattened order: title card, segments, end card; series values applied.
  assert.deepEqual(manifest.screenplay.scenes.map((s) => s.id), ['title_card', 'a1', 'i1', 'end_card']);
  const title = manifest.screenplay.scenes[0];
  assert.equal(title.setting, 'abstract');
  assert.equal(title.time, 'night');
  assert.equal(title.shots[0].duration, 3, 'default title card length');
  assert.deepEqual(title.shots[0].art.card, { text: 'Episode One', sub: 'The Lantern' });
  assert.equal(manifest.screenplay.scenes[3].shots[0].art.card.text, 'To Be Continued');
  assert.equal(manifest.screenplay.scenes[3].shots[0].duration, 2);
  assert.equal(manifest.screenplay.cast.hina.hair, 'long');
  assert.equal(manifest.screenplay.cast.hina.expression, 'smile');
  assert.equal(manifest.audio.score.config.tempo, 84);
  assert.equal(manifest.audio.score.config.key, 'A');

  const tl = compileScreenplay(manifest.screenplay);
  assert.deepEqual(validateEpisodeLayout(tl, ep), []);
  const rep1 = buildEpisodeReport(tl, ep, manifest);
  const rep2 = buildEpisodeReport(tl, ep, manifest);
  assert.equal(JSON.stringify(rep1), JSON.stringify(rep2), 'report is deterministic');
  assert.equal(rep1.duration, 10);
  assert.equal(rep1.frames, 240);
  assert.equal(rep1.scenes, 4);
  assert.equal(rep1.chapters.length, 4);
  assert.deepEqual(rep1.segments.map((s) => s.id), ['title_card', 'act1', 'inter', 'end_card']);
  assert.equal(rep1.segments.every((s) => !('scene_range' in s) && !('declaredDuration' in s)), true);
  assert.equal(rep1.chapters[1].start, 3);
  assert.equal(rep1.chapters[1].title, 'A1', 'scene title defaults from its id');
});

test('episode errors aggregate and map kit scene errors to their owning segment', () => {
  const raw = episodeRaw({
    titleCard: { text: '' },
    endCard: { text: 'End', duration: -1 },
    segments: [
      { id: 'dup', kind: 'bogus', scenes: [{ id: 'x', shots: [{ id: 'sh', duration: 2 }] }] },
      { id: 'dup', title: 42, cast: [], scenes: [{ id: 'x', shots: [{ id: 'sh', duration: 2 }] }] },
      { id: '', scenes: [] },
    ],
  });
  let err = null;
  try { defineEpisodeProject(raw); } catch (e) { err = e; }
  assert.ok(err instanceof CreativeError);
  const text = err.problems.join('\n');
  for (const needle of ['titleCard.text', 'endCard.duration', 'duplicate segment id "dup"', 'unknown kind "bogus"', 'segments[1].title', 'segments[1].cast', 'duplicate scene id "x"', 'duplicate shot id "sh"', 'segments[2].id', 'segments[2].scenes']) {
    assert.ok(text.includes(needle), `missing problem: ${needle}\n${text}`);
  }

  // Valid shape but declared duration does not match the compiled duration.
  const mismatch = episodeRaw({ titleCard: false, endCard: false });
  mismatch.segments[0].duration = 5;
  assert.throws(() => defineEpisodeProject(mismatch), (e) => e instanceof CreativeError && /declared duration 5s != compiled 2s/.test(e.problems.join('\n')));

  // Kit validation errors for nested scenes are reported with the segment owner.
  const badShot = episodeRaw({ titleCard: false, endCard: false });
  badShot.segments[1].scenes[0].shots[0].framing = 'not-a-framing';
  assert.throws(() => defineEpisodeProject(badShot), (e) =>
    e instanceof CreativeError && e.problems.some((p) => p.startsWith('segment "inter": scenes[1]') && p.includes('framing')));

  // Invalid top-level shapes are rejected with aggregated paths.
  assert.throws(() => defineEpisodeProject('nope'), (e) => e instanceof CreativeError && /episode: expected/.test(e.problems[0]));
  assert.throws(() => defineEpisodeProject({ slug: 'Bad', segments: [], targetDuration: 0 }), (e) => {
    const t = e.problems.join('\n');
    return /slug:/.test(t) && /segments:/.test(t) && /targetDuration:/.test(t);
  });
  assert.ok(EPISODE_SEGMENT_KINDS.includes('eyecatch') && EPISODE_SEGMENT_KINDS.includes('credits'));
});

test('validateEpisodeLayout reports boundary, coverage, total and chapter problems', () => {
  const manifest = defineEpisodeProject(episodeRaw());
  const tl = compileScreenplay(manifest.screenplay);
  const ep = structuredClone(manifest.episode);
  assert.deepEqual(validateEpisodeLayout(tl, ep), []);
  assert.deepEqual(validateEpisodeLayout(tl, { ...ep, segments: [] }), ['episode: no segments']);

  ep.totalDuration = 99;
  ep.segments[1].start = 2.5;
  ep.segments[2].scene_range = [3, 3];
  ep.segments[3].end = 9.5;
  const problems = validateEpisodeLayout(tl, ep).join('\n');
  assert.ok(/totalDuration 99s != timeline 10s/.test(problems), problems);
  assert.ok(/segment "act1": starts at 2.5s, expected 3s/.test(problems), problems);
  assert.ok(/segment "inter": scene range starts at 3, expected 2/.test(problems), problems);
  assert.ok(/segment "end_card": end 9.5s != scene end_card end 10s/.test(problems), problems);
  assert.ok(/segments end at 9.5s, timeline duration is 10s/.test(problems), problems);
  const epShort = structuredClone(manifest.episode);
  epShort.segments.pop();
  assert.ok(/segments cover 3\/4 scenes/.test(validateEpisodeLayout(tl, epShort).join('\n')), 'coverage problem reported');

  const tlBad = structuredClone(tl);
  tlBad.chapters[1].start = 3.2;
  tlBad.chapters.pop();
  const chProblems = validateEpisodeLayout(tlBad, manifest.episode).join('\n');
  assert.ok(/chapter "a1": starts at 3.2s, expected 3s/.test(chProblems), chProblems);
  assert.ok(/chapters end at 8s, timeline duration is 10s/.test(chProblems), chProblems);
});

test('checks add episode layout, target-runtime and report checks only for episode projects', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-episode-checks-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const manifest = defineEpisodeProject(episodeRaw());
  const tl = compileScreenplay(manifest.screenplay);
  const epPath = path.join(dir, 'reports', 'episode.json');
  const state = {
    project: manifest,
    tl,
    registry: { has: () => true },
    root: dir,
    outDir: dir,
    paths: {
      voiceManifest: path.join(dir, 'voice_manifest.json'),
      episodeReport: epPath,
      srt: path.join(dir, 'ep.srt'),
      studioBundle: path.join(dir, 'studio', 'studio.bundle.js'),
      studioDir: path.join(dir, 'studio'),
      posterPng: path.join(dir, 'poster.png'),
      posterJpg: path.join(dir, 'poster.jpg'),
      stillsDir: path.join(dir, 'stills'),
      mp4: path.join(dir, 'ep.mp4'),
    },
  };

  const good = runChecks(state, { only: 'timeline', quiet: true });
  assert.deepEqual(good.failures, [], `timeline checks pass: ${good.failures.join('; ')}`);
  assert.equal(good.pass, 10, 'episode adds 2 checks over the 8 base timeline checks');

  // Stretched timeline breaks both the layout and the target-runtime check.
  const tlStretched = structuredClone(tl);
  tlStretched.duration += 1.5;
  tlStretched.scenes.at(-1).end += 1.5;
  tlStretched.scenes.at(-1).shots.at(-1).end += 1.5;
  const bad = runChecks({ ...state, tl: tlStretched }, { only: 'timeline', quiet: true });
  assert.ok(bad.failures.includes('episode segments cover the timeline contiguously'), bad.failures.join('; '));
  assert.ok(bad.failures.some((f) => /within tolerance of 10s target/.test(f)), bad.failures.join('; '));

  // Missing report: warning normally, failure in strict mode.
  const missing = runChecks(state, { only: 'delivery', quiet: true });
  assert.deepEqual(missing.failures, []);
  assert.ok(missing.warnings.includes('episode report generated'), missing.warnings.join('; '));
  const missingStrict = runChecks(state, { only: 'delivery', quiet: true, strict: true });
  assert.ok(missingStrict.failures.includes('episode report generated'), missingStrict.failures.join('; '));
  assert.ok(!missingStrict.failures.includes('episode report matches timeline segments and chapters'));

  // Written report passes; a stale report fails.
  fs.mkdirSync(path.dirname(epPath), { recursive: true });
  const rep = buildEpisodeReport(tl, manifest.episode, manifest);
  fs.writeFileSync(epPath, JSON.stringify(rep));
  const present = runChecks(state, { only: 'delivery', quiet: true });
  assert.ok(!present.failures.includes('episode report matches timeline segments and chapters'), present.failures.join('; '));
  assert.ok(!present.warnings.includes('episode report generated'));
  assert.equal(present.pass, missing.pass + 1, 'report check adds one pass');
  const stale = structuredClone(rep);
  stale.segments[1].end = 4.5;
  fs.writeFileSync(epPath, JSON.stringify(stale));
  const staleRes = runChecks(state, { only: 'delivery', quiet: true });
  assert.ok(staleRes.failures.includes('episode report matches timeline segments and chapters'), staleRes.failures.join('; '));
});
