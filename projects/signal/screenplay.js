// SIGNAL — a code-made short film (second Lumen project).
// A night operator at a remote relay station hears a voice inside the static — a voice
// that has been broadcasting, and waiting, for thirty years.
//
// Screenplay, timing, cast and sound cues. Visuals come from ./pack.js, the score from
// ./score.py and the custom SFX from ./sfx.py. Nothing here is referenced by the engine.

const cast = {
  operator: {
    name: 'Operator',
    color: '#7fe3d4',
    // Kokoro-82M voice blend (Apache-2.0): warm, close, present.
    voice: { provider: 'kokoro', voice: 'af_heart:0.78,bf_emma:0.22', speed: 1.0 },
    chain: 'operator',
    reverb: 0.07,
  },
  distant: {
    name: 'Distant Voice',
    color: '#ffc46b',
    // Piper VITS (local ONNX): filtered through a narrow-band radio chain.
    voice: { provider: 'piper', voice: 'en_US-ryan-high', lengthScale: 1.0, noiseScale: 0.5, noiseWScale: 0.6 },
    chain: 'distant',
    reverb: 0.2,
  },
  narrator: {
    name: 'Narrator',
    color: '#ffd9a0',
    voice: { provider: 'piper', voice: 'en_US-lessac-high', lengthScale: 1.03, noiseScale: 0.5, noiseWScale: 0.6 },
    chain: 'narrator',
    reverb: 0.28,
  },
};

export const screenplay = {
  title: 'Signal',
  logline:
    'On a storm-bound night at Relay Station Nine, a radio operator finds a voice inside the static — one that has kept its light on for thirty years.',
  meta: {
    width: 1280,
    height: 720,
    fps: 24,
    sampleRate: 48000,
    aspect: '16:9',
    slug: 'signal',
  },
  cast,
  scenes: [
    // ------------------------------------------------------------------ 1. station (0.0–8.5)
    {
      id: 'station',
      title: 'Relay Station Nine',
      label: 'INT. RELAY STATION NINE — NIGHT',
      ambience: { rain: 0.32, wind: 0.18, roomTone: 0.3, muffle: true },
      shots: [
        {
          id: 's_radio_room',
          kind: 'radioRoom',
          duration: 8.5,
          dialogue: [
            {
              speaker: 'operator',
              at: 1.0,
              text: 'Relay Station Nine. Listening on all bands.',
              subtitle: 'Relay Station Nine.\nListening on all bands.',
            },
          ],
          sfx: [
            { at: 0.15, type: 'radio_static', duration: 1.1, intensity: 0.5, seed: 11 },
            { at: 2.86, type: 'distant_thunder', intensity: 0.5, seed: 21 },
            { at: 5.9, type: 'relay_beep', pitch: 880, intensity: 0.22 },
            { at: 6.86, type: 'distant_thunder', intensity: 0.34, seed: 22 },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 2. carrier (8.5–15.5)
    {
      id: 'carrier',
      title: 'Carrier Wave',
      label: 'INT. RELAY STATION NINE — RECEIVER DESK',
      ambience: { rain: 0.2, roomTone: 0.34, muffle: true },
      shots: [
        {
          id: 's_scope',
          kind: 'carrierScope',
          duration: 7.0,
          dialogue: [
            {
              speaker: 'operator',
              at: 0.8,
              text: "That's not static. That's a voice.",
              subtitle: "That's not static.\nThat's a voice.",
            },
            {
              speaker: 'distant',
              at: 3.9,
              text: 'Is anyone still listening?',
              subtitle: 'Is anyone still listening?',
            },
          ],
          sfx: [
            { at: 0.05, type: 'radio_static', duration: 0.9, intensity: 0.46, seed: 31 },
            { at: 0.55, type: 'radio_sweep', duration: 1.45, intensity: 0.7, seed: 32 },
            { at: 1.98, type: 'radio_lock', intensity: 0.85 },
            { at: 3.82, type: 'signal_pulse', intensity: 0.65, seed: 41 },
            { at: 6.35, type: 'relay_beep', pitch: 1174, intensity: 0.2 },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 3. field (15.5–23.5)
    {
      id: 'field',
      title: 'The Answer',
      label: 'EXT. ANTENNA FIELD — STORM NIGHT',
      ambience: { rain: 0.75, wind: 0.7, waves: 0.34, seaStorm: true },
      shots: [
        {
          id: 's_antenna_field',
          kind: 'antennaField',
          duration: 8.0,
          dialogue: [
            {
              speaker: 'distant',
              at: 0.9,
              text: 'We kept the light on. For thirty years, we kept it on.',
              subtitle: 'We kept the light on.\nFor thirty years, we kept it on.',
            },
            {
              speaker: 'operator',
              at: 5.55,
              text: "Then we'll answer.",
              subtitle: "Then we'll answer.",
            },
          ],
          sfx: [
            { at: 0.22, type: 'signal_pulse', intensity: 0.85, seed: 51 },
            { at: 2.72, type: 'distant_thunder', intensity: 0.75, seed: 52 },
            { at: 4.55, type: 'distant_thunder', intensity: 0.45, seed: 53 },
            { at: 5.55, type: 'signal_pulse', intensity: 0.55, seed: 54 },
            { at: 6.85, type: 'radio_sweep', duration: 0.95, intensity: 0.42, seed: 55 },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------ 4. dawn (23.5–30.5)
    {
      id: 'dawn',
      title: 'Signal Received',
      label: 'EXT. THE HEADLAND — DAWN',
      ambience: { waves: 0.36, airy: 0.26, wind: 0.1, dawn: true },
      shots: [
        {
          id: 's_dawn_dish',
          kind: 'dawnDish',
          duration: 7.0,
          dialogue: [
            {
              speaker: 'operator',
              at: 2.3,
              text: 'Signal received.',
              subtitle: 'Signal received.',
            },
            {
              speaker: 'narrator',
              at: 3.7,
              text: 'Some signals are worth the wait.',
              subtitle: 'Some signals are worth the wait.',
            },
          ],
          sfx: [
            { at: 0.02, type: 'signal_hit', intensity: 0.82 },
            { at: 0.18, type: 'dawn_swell', duration: 4.2, intensity: 0.8, seed: 61 },
            { at: 2.12, type: 'relay_beep', pitch: 1046, intensity: 0.22 },
            { at: 4.65, type: 'soft_chime', pitch: 1568, intensity: 0.32 },
          ],
        },
      ],
    },
  ],
};

export const film = screenplay;
export default screenplay;
