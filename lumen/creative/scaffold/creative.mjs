// Creative Kit for "__TITLE__" (slug: __SLUG__).
//
// This is the ONLY file a creator needs to edit for story, characters, look, pacing and
// sound direction. See design_philosophy.md §6 for the decision matrix. Edit, then:
//   lumen build __SLUG__
//   lumen stills __SLUG__ --nosubs
//   lumen serve __SLUG__
//
// Every field shown here is optional except slug, cast and scenes; the kit fills
// technical defaults (timing, subtitles, ambience, score, mix, stills, checks).
export default {
  slug: '__SLUG__',
  title: '__TITLE__',
  logline: 'A short rooftop promise at dusk.',
  format: { width: 1280, height: 720, fps: 24 },

  // Voices: "provider:voice" or { provider, voice, speed? }. Installed neural voices:
  //   piper:en_US-lessac-high, piper:en_US-ryan-high  (local ONNX, GPL tool — see README)
  //   kokoro:af_heart, kokoro:bf_emma, kokoro:am_michael (Apache-2.0 model)
  // Add `silent: true` for a character who never speaks.
  cast: {
    hina: {
      name: 'Hina',
      role: 'lead',
      voice: 'piper:en_US-lessac-high',
      colors: { skin: '#f7dccb', hair: '#332b52', eye: '#6b8ae6', outfit: '#eef0fa', accent: '#e2607a', line: '#221a2d' },
      hair: 'long',
      outfit: 'sailor',
      expression: 'soft',
    },
    sora: {
      name: 'Sora',
      role: 'support',
      voice: 'piper:en_US-ryan-high',
      colors: { skin: '#f2d3bd', hair: '#2c3950', eye: '#4f8f9e', outfit: '#3d4a66', accent: '#f5b26b', line: '#1c2130' },
      hair: 'short',
      outfit: 'coat',
      expression: 'neutral',
    },
  },

  // Settings: rooftop | hill | room | street | abstract | classroom | train | shrine | seaside | nightcity
  // Times: dawn | day | dusk | night · Weather: none | rain | snow | petals | storm
  // Framings: wide | medium | close | two | insert | action
  // Expressions: neutral | soft | smile | resolve | sad | surprise | angry | eyes: auto | half | narrow | wide | closed
  // Poses: stand | lookUp | turn | reach | run | walk | point | bow
  // Gestures: none | wave | point | handOnHip | bothArms | handToHeart
  // Gaze: camera | partner | left | right | up | down · Eyes: auto | half | narrow | wide | closed
  // Staging (framing 'two'): split | faceOff | overShoulder | apart · Outfits: sailor | coat | hoodie | dress | shirt
  // Symbols: snow | petal | letter | star | bird | lantern
  // Optional continuity: scene/shot `outfits: { hina: 'hoodie' }` (scene persists, shot overrides one shot).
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
          duration: 3.0,
          cast: ['hina'],
          caption: 'ROOFTOP — DUSK',
          sfx: [{ type: 'wind_gust', at: 0.2, intensity: 0.35, duration: 1.4 }],
        },
        {
          id: 's_wait',
          framing: 'close',
          duration: 3.6,
          focus: 'hina',
          expression: 'soft',
          dialogue: [{ speaker: 'hina', text: 'You came back.' }],
        },
      ],
    },
    {
      id: 'promise',
      title: 'The Promise',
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
          sfx: [{ type: 'soft_chime', at: 0.4, pitch: 1318, intensity: 0.3 }],
        },
        {
          id: 's_card',
          framing: 'insert',
          duration: 2.2,
          time: 'dawn',
          symbol: 'star',
          card: { text: '__TITLE__', sub: 'A LUMEN SHORT' },
        },
      ],
    },
  ],

  // Optional sound direction: omit and the kit derives score preset, ambience and mix.
  // audio: { score: { pack: 'preset:anime', config: { tempo: 76, key: 'D' } } },
};
