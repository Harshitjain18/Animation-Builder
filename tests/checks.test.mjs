// Check-suite guards that do not need a rendered film: dialogue SNR branch and score structure.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runChecks } from '../lumen/checks.js';

function audioFixture(dir, { spoken = false, scenes = null, reportScenes = null, music = null } = {}) {
  const p = (name) => path.join(dir, name);
  const wav = p('master.wav');
  const buf = Buffer.alloc(210000);
  buf.write('RIFF', 0);
  buf.write('WAVE', 8);
  fs.writeFileSync(wav, buf);
  const tlScenes = scenes || [{ id: 's', start: 0, end: 2 }];
  const duration = tlScenes.at(-1).end;
  const reported = reportScenes || tlScenes.map((s, i) => ({
    id: s.id, start: s.start, end: s.end,
    ...(music && music[i] !== undefined ? { music_db: music[i] } : {}),
  }));
  fs.writeFileSync(p('audio_report.json'), JSON.stringify({
    final_ebur128: { I: -16.0, TP: -1.5, LRA: 5.5 },
    // Deliberately too low: must be ignored only when there is no spoken dialogue.
    mean_dialogue_snr_db: 0.5,
    scenes: reported,
    sfx_events: [],
    sampleRate: 48000,
    channels: 2,
  }));
  fs.writeFileSync(p('loudness.json'), JSON.stringify({ t: Array.from({ length: 20 }, (_, i) => i * 0.1), M: Array(20).fill(-16) }));
  fs.writeFileSync(p('waveform.json'), JSON.stringify({ peaks: Array(200).fill(0.2) }));
  fs.writeFileSync(p('sfx_schedule.json'), JSON.stringify([]));
  return {
    project: { audio: { mix: { targets: { lufs: -16, tp: -1.5 } } }, checks: { minDialogueSnr: 7 } },
    tl: {
      meta: { width: 1280, height: 720, fps: 24 },
      cast: { a: { silent: !spoken } },
      cues: spoken ? [{ speaker: 'a', text: 'Hello.', subtitle: 'Hello.', start: 0, end: 1 }] : [],
      scenes: tlScenes.map((s) => ({
        id: s.id, start: s.start, end: s.end,
        shots: [{ id: `sh_${s.id}`, duration: s.end - s.start, start: s.start, end: s.end }],
      })),
      sfx: [], duration, frameCount: Math.round(duration * 24),
    },
    paths: {
      voiceManifest: p('no_voice_manifest.json'),
      masterWav: wav,
      audioReport: p('audio_report.json'),
      loudness: p('loudness.json'),
      waveform: p('waveform.json'),
      sfxSchedule: p('sfx_schedule.json'),
    },
    registry: { has: () => true },
    root: dir,
    outDir: dir,
  };
}

test('no-dialogue films skip the dialogue SNR verdict instead of failing on a missing/low number', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-checks-snr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const silent = runChecks(audioFixture(dir, { spoken: false }), { only: 'audio', quiet: true });
  assert.equal(silent.fail, 0, `silent film audio checks pass: ${silent.failures.join('; ')}`);
  assert.ok(!silent.failures.some((f) => /SNR/i.test(f)), 'no SNR failure for silent film');

  // With a spoken cue and the same low SNR, the exact same fixture must fail the guard.
  const spoken = runChecks(audioFixture(dir, { spoken: true }), { only: 'audio', quiet: true });
  assert.equal(spoken.fail, 1, 'low SNR fails once a cue is spoken');
  assert.ok(spoken.failures.some((f) => /dialogue sits ≥ 7 dB/.test(f)), `SNR check named: ${spoken.failures.join('; ')}`);
});

test('score structure checks verify scene alignment and RMS dynamics envelope branches', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-checks-score-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const scenes = [{ id: 'a', start: 0, end: 2 }, { id: 'b', start: 2, end: 4 }, { id: 'c', start: 4, end: 6 }];
  const run = (over = {}) => runChecks(audioFixture(dir, { scenes, ...over }), { only: 'audio', quiet: true });

  // Audible, contrasting per-scene levels satisfy both checks.
  const good = run({ music: [-25, -22, -18.5] });
  assert.equal(good.fail, 0, `varied music passes: ${good.failures.join('; ')}`);

  // Flat score envelope fails the dynamics check only.
  const flat = run({ music: [-20, -20, -20] });
  assert.deepEqual(flat.failures, ['score dynamics follow the scenes (RMS envelope)']);

  // Inaudible score levels (peak <= -50 dB) also fail the dynamics check.
  const inaudible = run({ music: [-80, -70, -75] });
  assert.ok(inaudible.failures.some((f) => /score dynamics/.test(f)), inaudible.failures.join('; '));

  // Report scenes that do not match the timeline id/boundaries fail alignment.
  const shifted = run({
    music: [-25, -22, -18.5],
    reportScenes: [
      { id: 'a', start: 0, end: 2.2, music_db: -25 },
      { id: 'b', start: 2.2, end: 4, music_db: -22 },
      { id: 'c', start: 4, end: 6, music_db: -18.5 },
    ],
  });
  assert.deepEqual(shifted.failures, ['audio report scenes align with timeline scenes']);

  // No numeric music_db: dynamics check is not applicable and passes.
  const none = run({});
  assert.equal(none.fail, 0, none.failures.join('; '));

  // Partial levels: fall back to a finite-level check (passes for finite numbers).
  const partial = run({
    reportScenes: [
      { id: 'a', start: 0, end: 2, music_db: -20 },
      { id: 'b', start: 2, end: 4 },
      { id: 'c', start: 4, end: 6, music_db: -19 },
    ],
  });
  assert.equal(partial.fail, 0, partial.failures.join('; '));
});
