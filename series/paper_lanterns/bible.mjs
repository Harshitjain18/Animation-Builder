// Series bible for PAPER LANTERNS: recurring cast, palette, format and sound identity.
// Pure data: an episode kit merges this first, then its own values win (lumen/creative/series.js).
export default {
  slug: 'paper_lanterns',
  title: 'Paper Lanterns',
  format: { width: 1920, height: 1080, fps: 24 },
  style: { vignette: 0.44 },
  audio: {
    score: { pack: 'preset:anime', config: { tempo: 84, key: 'A' } },
  },
  delivery: { stillsSubtitles: false },
  cast: {
    hina: {
      name: 'Hina',
      role: 'lead',
      voice: { provider: 'kokoro', voice: 'af_heart:0.78,bf_emma:0.22', speed: 1.0 },
      colors: {
        skin: '#f7dccb', hair: '#332b52', eye: '#6b8ae6',
        outfit: '#eef0fa', accent: '#e2607a', line: '#221a2d',
      },
      hair: 'long', outfit: 'sailor', ahoge: true, expression: 'soft', reverb: 0.1,
    },
    sora: {
      name: 'Sora',
      role: 'support',
      voice: { provider: 'piper', voice: 'en_US-ryan-high', lengthScale: 1.0, noiseScale: 0.5, noiseWScale: 0.6 },
      colors: {
        skin: '#f2d3bd', hair: '#2c3950', eye: '#4f8f9e',
        outfit: '#3d4a66', accent: '#f5b26b', line: '#1c2130',
      },
      hair: 'short', outfit: 'coat', ahoge: false, expression: 'neutral', reverb: 0.12,
    },
    narrator: {
      name: 'Narrator',
      role: 'narrator',
      voice: { provider: 'piper', voice: 'en_US-lessac-high', lengthScale: 1.0, noiseScale: 0.5, noiseWScale: 0.6 },
      reverb: 0.08,
    },
  },
};
