// AFTERGLOW — built-in demo project for the Lumen creative-production layer.
//
// This file is the entire film as creative decisions: cast, look, scenes, shots, lines and
// sound direction. Timing, subtitles, staging, camera, lip-sync, ambience, score, mix, stills
// and check expectations are derived by the kit and the built-in anime pack.
//
// Voices: Hina is a Kokoro-82M blend (Apache-2.0 model, local ONNX); Sora is Piper
// en_US-ryan-high (local ONNX; GPL-3.0-or-later tool invoked as a subprocess).
export default {
  slug: 'afterglow',
  title: 'Afterglow',
  logline: 'After the rain, two friends keep a promise made at dusk and watch the light return.',
  format: { width: 1280, height: 720, fps: 24 },

  cast: {
    hina: {
      name: 'Hina',
      role: 'lead',
      voice: { provider: 'kokoro', voice: 'af_heart:0.78,bf_emma:0.22', speed: 1.0 },
      colors: {
        skin: '#f7dccb', hair: '#332b52', eye: '#6b8ae6',
        outfit: '#eef0fa', accent: '#e2607a', line: '#221a2d',
      },
      hair: 'long',
      outfit: 'sailor',
      ahoge: true,
      expression: 'soft',
      reverb: 0.1,
    },
    sora: {
      name: 'Sora',
      role: 'support',
      voice: { provider: 'piper', voice: 'en_US-ryan-high', lengthScale: 1.0, noiseScale: 0.5, noiseWScale: 0.6 },
      colors: {
        skin: '#f2d3bd', hair: '#2c3950', eye: '#4f8f9e',
        outfit: '#3d4a66', accent: '#f5b26b', line: '#1c2130',
      },
      hair: 'short',
      outfit: 'coat',
      ahoge: false,
      expression: 'neutral',
      reverb: 0.12,
    },
  },

  scenes: [
    {
      id: 'rooftop',
      title: 'The Last Light',
      setting: 'rooftop',
      time: 'dusk',
      weather: 'petals',
      shots: [
        {
          id: 's_open',
          framing: 'wide',
          duration: 2.4,
          cast: ['hina'],
          expression: 'soft',
          pose: 'lookUp',
          caption: 'ROOFTOP — DUSK',
          sfx: [{ type: 'wind_gust', at: 0.15, intensity: 0.4, duration: 1.5 }],
        },
        {
          id: 's_wait',
          framing: 'close',
          duration: 3.2,
          focus: 'hina',
          expression: 'soft',
          dialogue: [{ speaker: 'hina', text: 'You came back.' }],
          sfx: [{ type: 'soft_chime', at: 0.35, pitch: 1318, intensity: 0.26 }],
        },
      ],
    },
    {
      id: 'rain',
      title: 'The Letter',
      setting: 'street',
      time: 'night',
      weather: 'rain',
      shots: [
        {
          id: 's_run',
          framing: 'action',
          duration: 1.8,
          focus: 'sora',
          pose: 'run',
          expression: 'resolve',
          sfx: [{ type: 'thunder', at: 0.12, intensity: 0.4 }],
        },
        {
          id: 's_letter',
          framing: 'insert',
          duration: 1.8,
          symbol: 'letter',
          caption: 'THE LETTER',
          sfx: [{ type: 'soft_chime', at: 0.5, pitch: 1568, intensity: 0.22 }],
        },
        {
          id: 's_answer',
          framing: 'medium',
          duration: 3.6,
          focus: 'sora',
          expression: 'soft',
          dialogue: [{ speaker: 'sora', text: 'I read every word.' }],
          sfx: [{ type: 'soft_chime', at: 2.75, pitch: 1318, intensity: 0.3 }],
        },
      ],
    },
    {
      id: 'dawn',
      title: 'Afterglow',
      setting: 'hill',
      time: 'dawn',
      weather: 'none',
      shots: [
        {
          id: 's_two',
          framing: 'two',
          duration: 4.8,
          pair: ['hina', 'sora'],
          expressions: { hina: 'smile', sora: 'soft' },
          dialogue: [
            { speaker: 'hina', text: 'Look. The light.' },
            { speaker: 'sora', text: "It's beautiful." },
          ],
          sfx: [
            { type: 'soft_chime', at: 0.45, pitch: 1318, intensity: 0.32 },
            { type: 'sparkle', at: 2.7, intensity: 0.34 },
          ],
        },
        {
          id: 's_card',
          framing: 'insert',
          duration: 2.2,
          time: 'dawn',
          symbol: 'star',
          card: { text: 'AFTERGLOW', sub: 'A LUMEN SHORT' },
          sfx: [{ type: 'sparkle', at: 0.35, intensity: 0.38 }],
        },
      ],
    },
  ],
};
