// Check-suite guards that do not need a rendered film: the no-dialogue SNR branch.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runChecks } from '../lumen/checks.js';

function audioFixture(dir, { spoken }) {
  const p = (name) => path.join(dir, name);
  const wav = p('master.wav');
  const buf = Buffer.alloc(210000);
  buf.write('RIFF', 0);
  buf.write('WAVE', 8);
  fs.writeFileSync(wav, buf);
  fs.writeFileSync(p('audio_report.json'), JSON.stringify({
    final_ebur128: { I: -16.0, TP: -1.5, LRA: 5.5 },
    // Deliberately too low: must be ignored only when there is no spoken dialogue.
    mean_dialogue_snr_db: 0.5,
    scenes: [{}],
    sfx_events: [],
    sampleRate: 48000,
    channels: 2,
  }));
  fs.writeFileSync(p('loudness.json'), JSON.stringify({ t: Array.from({ length: 20 }, (_, i) => i * 0.1), M: Array(20).fill(-16) }));
  fs.writeFileSync(p('waveform.json'), JSON.stringify({ peaks: Array(200).fill(0.2) }));
  fs.writeFileSync(p('sfx_schedule.json'), JSON.stringify([]));
  const state = {
    project: { audio: { mix: { targets: { lufs: -16, tp: -1.5 } } }, checks: { minDialogueSnr: 7 } },
    tl: {
      meta: { width: 1280, height: 720, fps: 24 },
      cast: { a: { silent: !spoken } },
      cues: spoken ? [{ speaker: 'a', text: 'Hello.', subtitle: 'Hello.', start: 0, end: 1 }] : [],
      scenes: [{ id: 's', shots: [{ id: 'sh', duration: 2, start: 0, end: 2 }] }],
      sfx: [], duration: 2, frameCount: 48,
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
  return state;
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
