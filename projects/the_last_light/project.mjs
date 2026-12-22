// Project manifest for "The Last Light" — the reference film that ships with Lumen.
// Browser-safe ESM: only the manifest, screenplay and visual pack are bundled for rendering.
import { screenplay } from './screenplay.js';
import visualPack from './pack.js';

export default {
  slug: 'the_last_light',
  title: 'The Last Light',
  logline: screenplay.logline,
  // Keep the published deliverable paths (out/the_last_light.mp4, out/audio/..., out/stills/).
  outDir: 'out',
  screenplay,
  packs: [visualPack],
  style: {}, // defaults reproduce the v1 look byte-for-byte
  audio: {
    score: { pack: './score.py', config: {} },
    voice: { alignment: 'synthesize-words' },
    ambienceTargets: { storm: -25.5, lamp_room: -32.0, gallery: -27.5, sky: -33.0, dawn: -30.5 },
    impacts: ['title_boom', 'ignition_boom'],
    mix: {
      musicRefDb: -18.5,
      sfxGain: 0.78,
      ambGain: 1.0,
      caps: { music: -29.4, ambience: -33.0, sfx: -30.0 },
      floors: { music: -20.0, ambience: -20.0, sfx: -18.0 },
      ducking: { bridge: 0.26, preRoll: 0.10, smooth: 0.16, gain: 1.12, window: 0.24, gainSmooth: 0.14, voiceTargetDb: -17.0 },
      targets: { lufs: -16.0, tp: -1.5, lra: 11 },
    },
  },
  delivery: {
    srt: true,
    poster: { at: 77.0, nosubs: true },
    stills: [3.0, 15.0, 23.8, 35.0, 40.4, 45.0, 49.2, 56.5, 63.0, 69.5, 77.0],
    stillsSubtitles: true,
  },
  checks: {
    expect: {
      width: 1920, height: 1080, fps: 24, duration: 78.5,
      scenes: 5, shots: 7, cues: 14, sfxEvents: 26,
    },
  },
};
