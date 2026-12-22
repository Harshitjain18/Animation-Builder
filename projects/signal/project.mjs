// Project manifest for "Signal" — the second reference project shipped with Lumen.
// 1280x720 @ 24 fps, 30.5 s, neural voices (Kokoro + Piper), a project-owned visual pack,
// SFX extension module and procedural score. Browser-safe ESM: only the manifest,
// screenplay and visual pack are bundled for rendering.
import { screenplay } from './screenplay.js';
import visualPack from './pack.js';

export default {
  slug: 'signal',
  title: 'Signal',
  logline: screenplay.logline,
  outDir: 'out/signal',
  screenplay,
  packs: [visualPack],
  style: {
    background: '#04070f',
    vignette: 0.52,
    subtitles: {
      fontSize: 29,
      fontWeight: 600,
      lineHeight: 37,
      baselineY: 652,
      centerX: 640,
      barFill: '#02040a',
      barOpacity: 0.36,
      barPadX: 108,
      barMaxWidth: 1140,
      barPadY: 30,
      barTopOffset: 29,
      fill: '#fbfcff',
      stroke: '#05070d',
      strokeWidth: 4.5,
      strokeOpacity: 0.72,
      lead: 0.06,
      tail: 0.38,
      fadeIn: 0.14,
      fadeOut: 0.24,
    },
  },
  audio: {
    score: { pack: './score.py', config: { tempo: 80 } },
    sfx: { pack: './sfx.py' },
    voice: {
      alignment: 'auto',
      // Project-owned chains (pure data). Built-in names remain available; these are
      // resolved from audio.voice.chains before BUILTIN_CHAINS.
      chains: {
        operator: {
          pitch: 1.0,
          tempo: 1.0,
          rubberband: false,
          filters: [
            'highpass=f=85',
            'equalizer=f=190:t=q:w=1.0:g=1.4',
            'equalizer=f=3000:t=q:w=1.1:g=1.2',
            'acompressor=threshold=0.12:ratio=2.8:attack=10:release=130:makeup=1.5',
          ],
          dsp: [],
        },
        distant: {
          pitch: 0.98,
          tempo: 1.0,
          formant: 'preserved',
          filters: [
            'highpass=f=300',
            'lowpass=f=3100',
            'equalizer=f=1050:t=q:w=0.8:g=3.5',
            'equalizer=f=2350:t=q:w=1.4:g=2.4',
            'acompressor=threshold=0.06:ratio=4:attack=5:release=90:makeup=2.2',
            'alimiter=limit=0.92',
          ],
          dsp: [],
        },
        narrator: {
          pitch: 0.94,
          tempo: 0.96,
          formant: 'preserved',
          filters: [
            'highpass=f=70',
            'equalizer=f=160:t=q:w=0.9:g=1.8',
            'equalizer=f=360:t=q:w=1.1:g=-1.0',
            'equalizer=f=3200:t=q:w=1.2:g=1.0',
            'acompressor=threshold=0.12:ratio=2.6:attack=14:release=150:makeup=1.5',
          ],
          dsp: [],
        },
      },
      mixPresets: {
        operator: {
          highpass: [95, 2], shelfHi: [3600, 1.5], shelfLo: [200, 1.0], gain: 1.0,
          reverb: { wet: 0.07, dur: 1.1, decay: 0.24, predelay: 0.014, damp: 4600, seed: 401, width: 0.7 },
        },
        distant: {
          highpass: [230, 2], shelfHi: [2600, -1.5], shelfLo: [300, 0.5], gain: 1.0,
          reverb: { wet: 0.2, dur: 2.4, decay: 0.55, predelay: 0.045, damp: 2800, seed: 402, width: 0.95 },
        },
        narrator: {
          highpass: [75, 2], shelfHi: [3400, 1.4], shelfLo: [180, 1.4], gain: 1.0,
          reverb: { wet: 0.28, dur: 2.8, decay: 0.66, predelay: 0.032, damp: 3200, seed: 403, width: 0.9 },
        },
      },
    },
    ambienceTargets: { station: -33.0, carrier: -35.0, field: -26.0, dawn: -30.0 },
    mix: {
      musicRefDb: -19.0,
      sfxGain: 0.8,
      ambGain: 1.0,
      caps: { music: -29.4, ambience: -33.0, sfx: -29.5 },
      floors: { music: -20.0, ambience: -20.0, sfx: -18.0 },
      ducking: {
        bridge: 0.26, preRoll: 0.10, smooth: 0.16, gain: 1.12,
        window: 0.24, gainSmooth: 0.14, voiceTargetDb: -17.0,
      },
      targets: { lufs: -16.0, tp: -1.5, lra: 9 },
    },
  },
  delivery: {
    srt: true,
    poster: { at: 29.15, nosubs: true },
    stills: [2.2, 6.8, 10.2, 13.8, 17.0, 21.2, 25.6, 29.35],
    stillsSubtitles: true,
  },
  checks: {
    expect: {
      width: 1280, height: 720, fps: 24, duration: 30.5,
      scenes: 4, shots: 4, cues: 7, sfxEvents: 18,
    },
    minDialogueSnr: 7,
  },
};
