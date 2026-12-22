// MuxGuard: -shortest must not drop the last video frame when the frame span exceeds audio.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { muxAudioPadSeconds, audioArgs } from '../lumen/render/engine.js';

test('mux audio padding is zero when video span fits inside the audio', () => {
  // Afterglow final: 475 frames @ 24 fps = 19.7917 s <= 19.8 s audio.
  assert.equal(muxAudioPadSeconds({ total: 475, fps: 24, from: 0, to: 19.8, audioDuration: 19.8 }), 0);
  // Paper Lanterns: 1135 frames @ 24 fps = 47.2917 s <= 47.3 s audio.
  assert.equal(muxAudioPadSeconds({ total: 1135, fps: 24, from: 0, to: 47.3, audioDuration: 47.3 }), 0);
  assert.deepEqual(audioArgs(0), ['-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2', '-shortest']);
});

test('mux audio padding covers the deficit when frame rounding exceeds audio (ADR-024)', () => {
  // Failing pilot case: 47.2 s @ 24 fps -> 1133 frames = 47.2083 s > 47.2 s audio.
  const pilot = muxAudioPadSeconds({ total: 1133, fps: 24, from: 0, to: 47.2, audioDuration: 47.2 });
  assert.ok(pilot > 0 && pilot <= 0.01, `pilot pad ${pilot}`);
  // Afterglow animatic: 238 frames @ 12 fps = 19.8333 s > 19.8 s audio.
  const anim = muxAudioPadSeconds({ total: 238, fps: 12, from: 0, to: 19.8, audioDuration: 19.8 });
  assert.ok(anim >= 0.034 && anim < 0.04, `animatic pad ${anim}`);
  // Slices use the audio window [from, to], not the whole master length.
  assert.equal(muxAudioPadSeconds({ total: 24, fps: 24, from: 5, to: 6, audioDuration: 20 }), 0);
  assert.ok(muxAudioPadSeconds({ total: 25, fps: 24, from: 5, to: 6, audioDuration: 20 }) > 0);
  const args = audioArgs(anim);
  assert.ok(args.includes('-af') && args.some((a) => a.startsWith('apad=pad_dur=')));
  assert.equal(args.at(-1), '-shortest');
  // Missing/zero audio duration leaves muxing unchanged.
  assert.equal(muxAudioPadSeconds({ total: 3, fps: 24, from: 0, to: 0.125, audioDuration: 0 }), 0);
});
