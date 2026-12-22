// Fountain importer + scaffoldFromKit tests.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseFountain, FountainError } from '../lumen/creative/fountain.js';
import { scaffoldFromKit } from '../lumen/creative/scaffold.js';
import { normalizeCreativeKit, estimateSpeech } from '../lumen/creative/kit.js';
import { defineCreativeProject } from '../lumen/creative/project.js';
import { compileScreenplay } from '../lumen/core/timeline.js';

const SAMPLE = `Title: Paper Lanterns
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

test('parseFountain handles title page, headings, cues, dialogue and ignored syntax', () => {
  const kit = parseFountain(SAMPLE);
  assert.equal(kit.title, 'Paper Lanterns');
  assert.equal(kit.logline, 'Two friends meet on the roof before the last train.');
  assert.equal(kit.slug, 'paper_lanterns');
  assert.ok(kit.warnings.some((w) => /line 3: title page field "director" ignored/.test(w)), kit.warnings.join('; '));
  assert.ok(!kit.warnings.some((w) => /"author"/.test(w)), 'known title-page fields are silently accepted');
  assert.deepEqual(Object.keys(kit.cast), ['hina', 'sora']);
  assert.deepEqual(kit.cast.hina, { name: 'Hina', role: 'lead' });
  assert.deepEqual(kit.cast.sora, { name: 'Sora', role: 'support' });

  assert.equal(kit.scenes.length, 5);
  assert.deepEqual(kit.scenes.map((s) => s.id), ['rooftop', 'classroom', 'classroom2', 'street', 'seaside']);
  assert.deepEqual(kit.scenes.map((s) => [s.setting, s.time, s.weather]), [
    ['rooftop', 'dusk', 'petals'],
    ['classroom', 'night', 'rain'],
    ['classroom', 'night', 'none'], // time carried over from previous scene
    ['street', 'night', 'storm'],  // CONTINUOUS inherits time; storm wins over rain
    ['seaside', 'night', 'storm'], // sea side + storm rain => storm
  ]);

  // Roof scene: establishing wide with clipped caption, then medium/close alternating shots.
  const roof = kit.scenes[0];
  assert.equal(roof.shots.length, 3);
  const [w, a, b] = roof.shots;
  assert.equal(w.framing, 'wide');
  assert.equal(w.duration, 3.0);
  assert.deepEqual(w.cast, ['hina', 'sora']);
  assert.ok(w.caption.length <= 90 && w.caption.endsWith('...'), w.caption);
  assert.ok(w.caption.startsWith('The wind lifts a paper lantern'), w.caption);
  assert.ok(!/\[\[|\]\]/.test(w.caption), 'notes stripped from action');
  assert.equal(a.framing, 'medium');
  assert.equal(a.focus, 'hina');
  assert.equal(a.dialogue[0].text, 'You came back.');
  assert.equal(a.duration, +(estimateSpeech('You came back.') + 1.6).toFixed(2));
  assert.equal(b.framing, 'close');
  assert.equal(b.focus, 'sora');
  assert.equal(b.dialogue[0].text, 'I said I would.');

  const class2 = kit.scenes[2];
  assert.equal(class2.shots[1].focus, 'hina');
  assert.equal(class2.shots[1].framing, 'medium');
  // action-only scene: establishing shot with no cast and no caption
  const beach = kit.scenes[4];
  assert.equal(beach.shots.length, 1);
  assert.equal(beach.shots[0].framing, 'wide');
  assert.equal(beach.shots[0].cast, undefined);
  assert.equal(beach.shots[0].caption, 'Waves break.');

  // Parsed kit is directly usable by the compiler.
  const compiled = normalizeCreativeKit(kit);
  assert.equal(compiled.slug, 'paper_lanterns');
  assert.equal(compiled.scenes.length, 5);
  const man = defineCreativeProject(kit);
  assert.equal(man.title, 'Paper Lanterns');
  const tl = compileScreenplay(man.screenplay);
  assert.equal(tl.cues.length, 5);
  assert.equal(tl.scenes.length, 5);
});

test('parseFountain applies fallbacks, slug title-casing and forced characters', () => {
  const text = `Title: Quiet Morning

EXT. ROOFTOP
An empty roof at first light.

@mckenna
Hi there.

HINA
Good morning.
`;
  const kit = parseFountain(text);
  assert.equal(kit.slug, 'quiet_morning');
  assert.deepEqual(kit.scenes.map((s) => s.time), ['dusk']);
  assert.ok(kit.warnings.some((w) => /no time of day; using dusk/.test(w)));
  assert.deepEqual(kit.cast.mckenna, { name: 'mckenna', role: 'lead' });
  assert.deepEqual(kit.cast.hina, { name: 'Hina', role: 'support' });
  // no blank line between title page fields still parses
  assert.equal(kit.scenes[0].shots[1].focus, 'mckenna');
});

test('parseFountain derives slug, honours explicit Slug, warns on unknown heading tokens and preamble', () => {
  const kit = parseFountain(`Title: 夜の光
Slug: hikari_no_hikari

Some stray text before the first heading.

EXT. ROOFTOP - NOON - RAINY - MONTAGE
HINA
Hello.
`);
  assert.equal(kit.slug, 'hikari_no_hikari');
  assert.equal(kit.title, '夜の光');
  assert.ok(kit.warnings.some((w) => /ignored text before the first scene heading/.test(w)));
  assert.ok(kit.warnings.some((w) => /ignored scene heading token\(s\) "montage"/.test(w)));
  assert.deepEqual(kit.scenes[0], {
    id: 'rooftop', setting: 'rooftop', time: 'day', weather: 'rain',
    shots: [
      { framing: 'wide', duration: 3.0, cast: ['hina'] },
      { framing: 'medium', duration: +(estimateSpeech('Hello.') + 1.6).toFixed(2), focus: 'hina', dialogue: [{ speaker: 'hina', text: 'Hello.' }] },
    ],
  });
  // warning for action-only script (no cast) instead of failing at parse
  const silent = parseFountain('Title: Silent\n\nEXT. HILL - DAY\nWind moves through the grass.\n');
  assert.ok(silent.warnings.some((w) => /no character dialogue found/.test(w)));
});

test('parseFountain aggregates line-numbered errors before building a kit', () => {
  let err;
  try {
    parseFountain(`Slug: Bad Slug!

EXT. ROOFTOP - NIGHT

@ghost
(beat)

EXT. MOON BASE - NIGHT
`);
  } catch (e) { err = e; }
  assert.ok(err instanceof FountainError, 'expected FountainError');
  const txt = err.problems.join('\n');
  assert.ok(txt.includes('line 1: invalid slug "Bad Slug!"'), txt);
  assert.ok(txt.includes('line 5: character cue "ghost" has no dialogue text'), txt);
  assert.ok(txt.includes('line 8: unknown location "MOON BASE"'), txt);

  let missingTitle;
  try { parseFountain('EXT. ROOFTOP - NIGHT\n'); } catch (e) { missingTitle = e; }
  assert.ok(missingTitle instanceof FountainError);
  assert.ok(missingTitle.problems.some((p) => /missing "Title:"/.test(p)));

  let noScenes;
  try { parseFountain('Title: Nothing\n\nJust action.\n'); } catch (e) { noScenes = e; }
  assert.ok(noScenes instanceof FountainError);
  assert.ok(noScenes.problems.some((p) => /no scene headings found/.test(p)));

  assert.throws(() => parseFountain(null), FountainError);
  // title-only script with a scene heading parses fine (blank lines between title fields allowed)
  const simple = parseFountain('Title: Simple\n\nLogline: One line.\n\nEXT. ROOFTOP - DAY\nHINA\nHi.\n');
  assert.equal(simple.scenes.length, 1);
  assert.equal(simple.logline, 'One line.');
});

test('scaffoldFromKit writes a loadable project and refuses bad slugs/existing dirs', async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-import-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const kit = parseFountain(SAMPLE);
  const dest = path.join(base, 'paper_lanterns');
  const res = scaffoldFromKit(dest, kit);
  assert.equal(res.slug, 'paper_lanterns');
  assert.equal(res.title, 'Paper Lanterns');
  assert.deepEqual(res.files, ['creative.mjs', 'project.mjs', 'README.md']);
  const creative = fs.readFileSync(path.join(dest, 'creative.mjs'), 'utf8');
  assert.ok(!creative.includes('warnings'), 'warnings stripped from generated kit');
  assert.ok(creative.includes('lumen animatic paper_lanterns'));
  const projectSrc = fs.readFileSync(path.join(dest, 'project.mjs'), 'utf8');
  assert.ok(projectSrc.includes('../../lumen/creative/project.js'));
  assert.ok(projectSrc.includes("import creative from './creative.mjs'"));
  // generated creative.mjs is valid JavaScript exporting the kit
  const mod = await import(pathToFileURL(path.join(dest, 'creative.mjs')).href);
  assert.equal(mod.default.slug, 'paper_lanterns');
  assert.equal(mod.default.warnings, undefined);
  assert.equal(mod.default.scenes.length, 5);
  assert.equal(normalizeCreativeKit(mod.default).scenes.length, 5);
  assert.throws(() => scaffoldFromKit(dest, kit), /already exists/);
  assert.throws(() => scaffoldFromKit(path.join(base, 'x'), { slug: 'Bad Slug', title: 'X', scenes: [] }), /invalid slug/);
  assert.throws(() => scaffoldFromKit(path.join(base, 'y'), null), /kit object required/);
});
