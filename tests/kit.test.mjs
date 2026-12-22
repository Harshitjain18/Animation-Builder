// Unit tests for the creator-facing Creative Kit compiler (lumen/creative/kit.js).
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCreativeKit, CreativeError, estimateSpeech, wrapSubtitle, parseVoiceSpec,
  FRAMINGS, SETTINGS, TIMES, WEATHERS, STAGING,
} from '../lumen/creative/kit.js';

function minimal(overrides = {}) {
  return {
    slug: 'test_short',
    cast: { hina: {} },
    scenes: [{ id: 's1', shots: [{ id: 'a', duration: 2 }] }],
    ...overrides,
  };
}

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

test('minimal kit fills technical defaults and derives screenplay', () => {
  const kit = normalizeCreativeKit(minimal());
  assert.equal(kit.slug, 'test_short');
  assert.equal(kit.title, 'Test Short');
  assert.equal(kit.outDir, 'out/test_short');
  assert.deepEqual(kit.format, { width: 1280, height: 720, fps: 24, sampleRate: 48000, aspect: '16:9' });
  assert.equal(kit.baseDuration, 2);
  assert.equal(kit.screenplay.meta.width, 1280);
  assert.equal(kit.screenplay.meta.slug, 'test_short');

  // cast defaults
  const hina = kit.cast.hina;
  assert.equal(hina.name, 'Hina');
  assert.equal(hina.role, 'lead');
  assert.equal(hina.hair, 'long');
  assert.equal(hina.outfit, 'sailor');
  assert.equal(hina.ahoge, false);
  assert.equal(hina.expression, 'neutral');
  assert.equal(hina.silent, false);
  assert.deepEqual(hina.voice, { provider: 'piper', voice: 'en_US-lessac-high', lengthScale: 1.02 });

  // scene + shot defaults, including framing passed through to shot.art
  const sc = kit.scenes[0];
  assert.equal(sc.setting, 'rooftop');
  assert.equal(sc.time, 'dusk');
  assert.equal(sc.weather, 'none');
  assert.equal(sc.ambience.wind, 0.16);
  assert.equal(sc.ambience.airy, 0.16);
  assert.equal(kit.audio.ambienceTargets.s1, -30);
  const sh = sc.shots[0];
  assert.equal(sh.kind, 'anime');
  assert.equal(sh.framing, 'medium');
  assert.equal(sh.art.framing, 'medium');
  assert.equal(sh.art.setting, 'rooftop');
  assert.equal(sh.art.time, 'dusk');
  assert.equal(sh.art.weather, 'none');
  assert.equal(sh.art.focus, 'hina');
  assert.equal(sh.art.pose, 'stand');

  // audio / delivery / checks derived from the compiled timeline
  assert.equal(kit.audio.score.pack, 'preset:anime');
  assert.equal(kit.audio.score.config.tempo, 76);
  assert.deepEqual(kit.delivery.stills, [1.1]);
  assert.deepEqual(kit.delivery.poster, { at: 1, nosubs: true });
  assert.equal(kit.delivery.srt, true);
  assert.equal(kit.delivery.stillsSubtitles, false);
  assert.deepEqual(kit.checks.expect, {
    width: 1280, height: 720, fps: 24, duration: 2,
    scenes: 1, shots: 1, cues: 0, sfxEvents: 0,
  });
  assert.equal(kit.checks.minDialogueSnr, 7);
  assert.equal(kit.style.subtitles.centerX, 640);
  assert.equal(kit.style.subtitles.baselineY, 659);
  assert.equal(kit.style.subtitles.fontSize, 28.67);
  assert.equal(kit.screenplay.scenes[0].shots[0].art.framing, 'medium');
});

test('normalization is deterministic and does not mutate or freeze-choke its input', () => {
  const raw = deepFreeze(minimal({
    cast: { a: { colors: { hair: '#112233' }, voice: 'kokoro:af_heart' }, b: { silent: true } },
    scenes: [{ id: 's', setting: 'street', time: 'night', weather: 'rain', shots: [
      { id: 'x', framing: 'two', pair: ['a', 'b'], duration: 3, dialogue: [{ speaker: 'a', text: 'Hello there.' }] },
    ] }],
  }));
  const before = JSON.stringify(raw);
  const k1 = normalizeCreativeKit(raw);
  const k2 = normalizeCreativeKit(raw);
  assert.deepEqual(k1, k2);
  assert.equal(JSON.stringify(raw), before, 'input kit must not be mutated');
  assert.equal(k1.cast.b.silent, true);
  assert.equal(k1.cast.b.voice, undefined);
  assert.equal(k1.cast.b.ahoge, false); // long hair never gets an ahoge by default
});

test('settings aliases, ambience derivation and ambience targets', () => {
  const kit = normalizeCreativeKit(minimal({
    scenes: [
      { id: 'class', setting: 'classroom', time: 'night', weather: 'rain', shots: [{ id: 'a', duration: 1 }] },
      { id: 'field', setting: 'field', time: 'dawn', weather: 'petals', shots: [{ id: 'b', duration: 1 }] },
      { id: 'city', setting: 'city', time: 'night', weather: 'none', shots: [{ id: 'c', duration: 1 }] },
      { id: 'int', label: 'INT. HALL — DAY', time: 'day', weather: 'none', shots: [{ id: 'd', duration: 1 }] },
    ],
  }));
  const [classroom, field, city, interior] = kit.scenes;
  assert.equal(classroom.setting, 'classroom');
  assert.deepEqual(classroom.ambience, { roomTone: 0.28, rain: 0.24, muffle: true });
  assert.equal(kit.audio.ambienceTargets.class, -32);
  assert.equal(field.setting, 'hill');
  assert.deepEqual(field.ambience, { wind: 0.26, airy: 0.16 });
  assert.equal(kit.audio.ambienceTargets.field, -30);
  assert.equal(city.setting, 'street');
  assert.deepEqual(city.ambience, { wind: 0.26, airy: 0.16, night: 0.18 });
  assert.equal(kit.audio.ambienceTargets.city, -31);
  assert.equal(interior.setting, 'room');
  assert.equal(interior.label, 'INT. HALL — DAY');
  assert.deepEqual(interior.ambience, { roomTone: 0.22 });
  assert.equal(kit.audio.ambienceTargets.int, -32);
});

test('focus, pair, expressions, pose, card and symbol normalization', () => {
  const kit = normalizeCreativeKit(minimal({
    cast: { a: { expression: 'soft' }, b: {}, c: { expression: 'smile' } },
    scenes: [{ id: 's', shots: [
      { id: 'cl', framing: 'close', duration: 3, dialogue: [{ speaker: 'b', text: 'Line one.' }] },
      { id: 'tw', framing: 'two', duration: 2, pair: ['c', 'a'], expressions: { c: 'sad' } },
      { id: 'wd', framing: 'wide', duration: 2, cast: ['a'], expression: 'smile' },
      { id: 'in', framing: 'insert', duration: 2, symbol: 'letter', card: 'THE END' },
      { id: 'in2', framing: 'insert', duration: 2, card: { text: 'Title', sub: 'Sub' } },
      { id: 'ac', framing: 'action', duration: 2, focus: 'a' },
    ] }],
  }));
  const [cl, tw, wd, ins, ins2, ac] = kit.scenes[0].shots;
  assert.equal(cl.art.focus, 'b');
  assert.deepEqual(cl.art.moods, {});
  assert.equal(tw.art.pair[0], 'c');
  assert.deepEqual(tw.art.cast, ['c', 'a']);
  assert.deepEqual(tw.art.moods, { c: 'sad' });
  assert.equal(wd.art.focus, null);
  assert.deepEqual(wd.art.cast, ['a']);
  assert.deepEqual(wd.art.moods, { a: 'smile' });
  assert.equal(wd.art.expressions, undefined);
  assert.equal(ins.art.symbol, 'letter');
  assert.deepEqual(ins.art.card, { text: 'THE END' });
  assert.deepEqual(ins2.art.card, { text: 'Title', sub: 'Sub' });
  assert.equal(ac.art.pose, 'run');
  assert.equal(ac.art.focus, 'a');
});

test('two framing derives a pair from cast when omitted; expression applies to both', () => {
  const kit = normalizeCreativeKit(minimal({
    cast: { a: {}, b: {}, c: {} },
    scenes: [{ id: 's', shots: [{ id: 't', framing: 'two', duration: 2, expression: 'smile' }] }],
  }));
  const art = kit.scenes[0].shots[0].art;
  assert.deepEqual(art.pair, ['a', 'b']);
  assert.deepEqual(art.cast, ['a', 'b']);
  assert.deepEqual(art.moods, { a: 'smile', b: 'smile' });
});

test('dialogue auto-timing, explicit at, subtitle overrides and wrapping', () => {
  const kit = normalizeCreativeKit(minimal({
    cast: { a: {}, b: {} },
    scenes: [{ id: 's', shots: [
      {
        id: 'talk', duration: 7, framing: 'two', pair: ['a', 'b'],
        dialogue: [
          { speaker: 'a', text: 'One two three four five.' },
          { speaker: 'b', text: 'Six seven.' },
        ],
      },
      {
        id: 'explicit', duration: 4, focus: 'a',
        dialogue: [
          { speaker: 'a', text: 'Timed line.', at: 1.5, subtitle: 'Custom sub' },
          { speaker: 'a', text: 'Second line.', at: 2.6 },
        ],
      },
    ] }],
  }));
  const [talk, explicit] = kit.scenes[0].shots;
  assert.equal(talk.dialogue.length, 2);
  assert.equal(talk.dialogue[0].at, 0.65);
  assert.equal(talk.dialogue[0].subtitle, 'One two three four five.');
  assert.equal(estimateSpeech('One two three four five.'), 2.68);
  assert.equal(talk.dialogue[1].at, 3.78);
  assert.equal(estimateSpeech('Six seven.'), 1.4);
  // ids are assigned later by compileScreenplay
  assert.equal(talk.dialogue[0].id, undefined);
  assert.equal(explicit.dialogue[0].at, 1.5);
  assert.equal(explicit.dialogue[0].subtitle, 'Custom sub');
  assert.equal(explicit.dialogue[1].at, 2.6);
  assert.equal(explicit.dialogue[1].subtitle, 'Second line.');
  // explicit `at` does not move the auto cursor for following lines: cursor = 1.5+est+0.45 but line 2 explicit anyway
  assert.equal(kit.checks.expect.cues, 4);
});

test('wrapSubtitle balances long lines, preserves explicit line breaks and short text', () => {
  assert.equal(wrapSubtitle('Short line.'), 'Short line.');
  assert.equal(wrapSubtitle('Line one.\nLine two.'), 'Line one.\nLine two.');
  const raw = 'This is a deliberately long subtitle line that should be split across two readable rows.';
  const wrapped = wrapSubtitle(raw, 40);
  const lines = wrapped.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines.every((l) => l.length < raw.length));
  assert.equal(lines.join(' ').replace(/\s+/g, ' '), raw);
  assert.ok(Math.abs(lines[0].length - lines[1].length) <= 12, 'balanced line lengths');
});

test('parseVoiceSpec handles strings, objects and errors', () => {
  assert.deepEqual(parseVoiceSpec(undefined), { provider: 'piper', voice: 'en_US-lessac-high', lengthScale: 1.02 });
  assert.deepEqual(parseVoiceSpec('kokoro:af_heart'), { provider: 'kokoro', voice: 'af_heart' });
  assert.deepEqual(parseVoiceSpec('Piper:en_US-ryan-high'), { provider: 'piper', voice: 'en_US-ryan-high' });
  assert.deepEqual(parseVoiceSpec({ voice: 'en_US-lessac-high', lengthScale: 1.1 }), { provider: 'piper', voice: 'en_US-lessac-high', lengthScale: 1.1 });
  assert.throws(() => parseVoiceSpec('no-provider'), /provider:voice/);
  assert.throws(() => parseVoiceSpec({ provider: 'piper' }), /voice\.voice is required/);
  assert.throws(() => parseVoiceSpec(42), /string or object/);
});

test('audio score branches: preset config merge, custom pack, disabled score', () => {
  const custom = normalizeCreativeKit(minimal({
    cast: { a: {} },
    audio: { score: { tempo: 90, key: 'G' } },
    scenes: [{ id: 's', shots: [{ id: 'x', duration: 1 }] }],
  }));
  assert.equal(custom.audio.score.pack, 'preset:anime');
  assert.deepEqual(custom.audio.score.config, { tempo: 90, key: 'G' });

  const explicit = normalizeCreativeKit(minimal({
    audio: { score: { pack: 'my_score.py', config: { tempo: 60 } } },
  }));
  assert.deepEqual(explicit.audio.score, { pack: 'my_score.py', config: { tempo: 60 } });

  const none = normalizeCreativeKit(minimal({ audio: { score: false } }));
  assert.equal(none.audio.score, undefined);
});

test('delivery overrides and check thresholds', () => {
  const kit = normalizeCreativeKit(minimal({
    delivery: { stills: [0.5, 1.5], poster: false, srt: false, stillsSubtitles: true },
    checks: { minDialogueSnr: 10, expect: { shots: 1 } },
    outDir: 'custom/out',
  }));
  assert.deepEqual(kit.delivery, { srt: false, poster: false, stills: [0.5, 1.5], stillsSubtitles: true });
  assert.equal(kit.checks.minDialogueSnr, 10);
  assert.equal(kit.checks.expect.shots, 1);
  assert.equal(kit.outDir, 'custom/out');
});

test('invalid kit reports all problems in one CreativeError', () => {
  const bad = {
    slug: 'Bad Slug!',
    format: { width: 1281, height: 720, fps: 120 },
    cast: { hina: { voice: 'nope', colors: { hair: 'red' }, chain: 'ghost' } },
    scenes: [{
      id: 's', setting: 'moon', time: 'noon', weather: 'hail',
      shots: [
        {
          id: 'x', framing: 'zoom', duration: 1, focus: 'nobody', pair: ['hina'],
          dialogue: [{ speaker: 'ghost', text: 'hi' }, { speaker: 'hina', text: '' }],
          card: 5, symbol: 'rocket', sfx: [{ type: '', at: -1 }], expression: 'wink',
        },
        { id: 'x', duration: 1 },
        { id: 'z', framing: 'two', pair: ['hina'], duration: 1 },
        { id: 'y', duration: 1, dialogue: [{ speaker: 'hina', text: 'Hello.', at: 5 }] },
      ],
    }],
  };
  let err;
  try { normalizeCreativeKit(bad); } catch (e) { err = e; }
  assert.ok(err instanceof CreativeError, 'throws CreativeError');
  assert.ok(err.problems.length >= 14, `expected many problems, got ${err.problems.length}`);
  const text = err.problems.join('\n');
  for (const needle of ['slug:', 'format.width', 'format.fps', 'cast.hina', '.colors.hair', '.chain', '.setting', '.time', '.weather', '.framing', '.focus', '.pair', '.expression', '.card', '.symbol', 'sfx[0]', 'duplicate shot id', '.dialogue']) {
    assert.ok(text.includes(needle), `missing problem for ${needle}`);
  }
  assert.throws(() => normalizeCreativeKit(null), /kit: expected a plain object/);
  assert.throws(() => normalizeCreativeKit({}), (e) => e instanceof CreativeError && e.problems.length >= 3);
});

test('auto-timed dialogue that overruns its shot is rejected with guidance', () => {
  const kit = {
    slug: 'tight',
    cast: { a: {} },
    scenes: [{ id: 's', shots: [{ id: 'x', framing: 'close', duration: 1.5, dialogue: [{ speaker: 'a', text: 'This line cannot possibly fit in the shot.' }] }] }],
  };
  let err;
  try { normalizeCreativeKit(kit); } catch (e) { err = e; }
  assert.ok(err instanceof CreativeError);
  assert.ok(err.problems.some((p) => /auto-timed line needs/.test(p)));
});

test('exported enum tables are complete', () => {
  assert.deepEqual(FRAMINGS, ['wide', 'medium', 'close', 'two', 'insert', 'action']);
  assert.deepEqual(SETTINGS, ['rooftop', 'hill', 'room', 'street', 'abstract', 'classroom', 'train', 'shrine', 'seaside', 'nightcity']);
  assert.deepEqual(TIMES, ['dawn', 'day', 'dusk', 'night']);
  assert.deepEqual(WEATHERS, ['none', 'rain', 'snow', 'petals', 'storm']);
  assert.deepEqual(STAGING, ['split', 'faceOff', 'overShoulder', 'apart']);
});

test('new settings and storm weather derive interior/exterior ambience from existing beds', () => {
  const kit = normalizeCreativeKit(minimal({
    scenes: [
      { id: 'train', setting: 'train', time: 'day', weather: 'none', shots: [{ id: 't1', duration: 1 }] },
      { id: 'sea', setting: 'seaside', time: 'day', weather: 'storm', shots: [{ id: 's1', duration: 1 }] },
      { id: 'shrine', setting: 'shrine', time: 'night', weather: 'storm', shots: [{ id: 'h1', duration: 1 }] },
      { id: 'roomstorm', setting: 'interior', time: 'dusk', weather: 'storm', shots: [{ id: 'r1', duration: 1 }] },
    ],
  }));
  const [train, sea, shrine, room] = kit.scenes;
  assert.deepEqual(train.ambience, { roomTone: 0.22 });
  assert.equal(train.label, 'INT. TRAIN — DAY');
  assert.deepEqual(sea.ambience, { waves: 0.5, airy: 0.16, wind: 0.46, rain: 0.58, seaStorm: true });
  assert.equal(sea.label, 'EXT. SEA — DAY');
  assert.deepEqual(shrine.ambience, { wind: 0.46, airy: 0.16, rain: 0.58, night: 0.18 });
  assert.deepEqual(room.ambience, { roomTone: 0.22, rain: 0.34, muffle: true });
  // only the Python bridge's existing bed keys may appear
  const allowed = new Set(['rain', 'wind', 'waves', 'seaStorm', 'muffle', 'roomTone', 'airy', 'night']);
  for (const sc of kit.scenes) for (const k of Object.keys(sc.ambience)) assert.ok(allowed.has(k), `bed key ${k}`);
  assert.equal(kit.audio.ambienceTargets.sea, -27.9);
  assert.equal(kit.audio.ambienceTargets.shrine, -29.4);
  assert.equal(kit.audio.ambienceTargets.train, -32);
  assert.equal(kit.audio.ambienceTargets.roomstorm, -30.4);
  // classroom is now a real setting, no longer an alias of room
  assert.throws(() => normalizeCreativeKit(minimal({
    scenes: [{ id: 's', setting: 'school', shots: [{ id: 'x', duration: 1 }] }],
  })), /unknown setting "school"/);
});
