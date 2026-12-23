// PAPER LANTERNS — Episode One: "The Lantern That Waited" (Phase 3 3-minute 1080p pilot).
//
// Built through the episode compiler: series bible (series/paper_lanterns/bible.mjs) +
// title/end cards + ordered segments (op, act1, interlude, act2, ed, preview). Each
// segment declares its exact duration; the compiler flattens every scene into one
// continuous timeline and validates segment boundaries, scene owners and declared runtimes.
import { defineEpisodeProject } from '../../lumen/creative/episode.js';
import bible from '../../series/paper_lanterns/bible.mjs';

export default defineEpisodeProject({
  slug: 'paper_lanterns_ep1',
  title: 'Paper Lanterns — Episode One',
  logline: 'On the last stormy night of summer, Hina and Sora race for the last train to keep a promise under the paper lanterns.',
  series: bible,
  targetDuration: 180,
  delivery: { stillsSubtitles: false },
  titleCard: { id: 'title', text: 'Paper Lanterns', sub: 'Episode One — The Lantern That Waited' },
  endCard: { id: 'end_card', text: 'To Be Continued', sub: 'Paper Lanterns — Episode One', duration: 4 },

  segments: [
    {
      id: 'op',
      title: 'Opening — The Last Train',
      kind: 'op',
      duration: 18,
      scenes: [
        {
          id: 'op_dusk', title: 'Old Quarter at Dusk', setting: 'street', time: 'dusk', weather: 'none',
          shots: [
            {
              id: 'op_wide', framing: 'wide', duration: 5.4, cast: ['hina', 'sora'], pose: 'walk',
              expressions: { hina: 'soft', sora: 'neutral' }, caption: 'THE OLD QUARTER — DUSK',
              dialogue: [{ speaker: 'narrator', text: 'Every summer, paper lanterns light the hill.' }],
              sfx: [{ type: 'soft_chime', at: 0.6, pitch: 1175, intensity: 0.2 }],
            },
            {
              id: 'op_close', framing: 'close', duration: 4.2, focus: 'hina', expression: 'soft',
              dialogue: [{ speaker: 'hina', text: 'Meet me at the shrine.' }],
            },
            {
              id: 'op_run', framing: 'action', duration: 3.2, focus: 'sora', pose: 'run', gaze: 'right',
              expression: 'resolve', timing: { hold: 0.15, anticipation: 0.2, impact: 0.12, smear: true, hitAt: 1.2 },
              sfx: [{ type: 'thunder', at: 1.2, intensity: 0.42 }],
            },
            {
              id: 'op_two', framing: 'two', staging: 'faceOff', duration: 5.2, pair: ['hina', 'sora'],
              gazes: { hina: 'partner', sora: 'partner' }, expressions: { hina: 'resolve', sora: 'soft' },
              dialogue: [{ speaker: 'hina', text: "Storm's early." }, { speaker: 'sora', text: 'Then we run.' }],
            },
          ],
        },
      ],
    },

    {
      id: 'act1',
      title: 'Act One — The Shrine in the Storm',
      kind: 'act',
      duration: 52,
      scenes: [
        {
          id: 'shrine_gate', title: 'The Hill Shrine', setting: 'shrine', time: 'night', weather: 'storm',
          shots: [
            {
              id: 'sh_wide', framing: 'wide', duration: 5.0, cast: ['hina', 'sora'], pose: 'lookUp',
              gazes: { hina: 'up', sora: 'up' }, expressions: { hina: 'soft', sora: 'soft' },
              caption: 'THE HILL SHRINE — NIGHT',
              dialogue: [{ speaker: 'narrator', text: 'The old shrine waits above the storm.' }],
              sfx: [{ type: 'thunder', at: 0.8, intensity: 0.4 }],
            },
            {
              id: 'sh_hina', framing: 'medium', duration: 4.4, focus: 'hina', pose: 'stand', gaze: 'up',
              expression: 'soft', dialogue: [{ speaker: 'hina', text: 'The lanterns are still lit.' }],
            },
            {
              id: 'sh_sora', framing: 'medium', duration: 4.6, focus: 'sora', pose: 'point', gesture: 'point',
              gaze: 'right', eyes: 'wide', expression: 'surprise',
              dialogue: [{ speaker: 'sora', text: 'Someone left them for us.' }],
              sfx: [{ type: 'sparkle', at: 2.4, intensity: 0.28 }],
            },
          ],
        },
        {
          id: 'shrine_steps', title: 'The Promise', setting: 'shrine', time: 'night', weather: 'storm',
          shots: [
            {
              id: 'sh_bow', framing: 'medium', duration: 3.8, focus: 'hina', pose: 'bow',
              gesture: 'handToHeart', eyes: 'closed', expression: 'soft',
              sfx: [{ type: 'soft_chime', at: 0.6, pitch: 1175, intensity: 0.22 }],
            },
            {
              id: 'sh_two', framing: 'two', staging: 'apart', duration: 5.2, pair: ['hina', 'sora'],
              gazes: { hina: 'partner', sora: 'partner' }, expressions: { hina: 'soft', sora: 'smile' },
              dialogue: [{ speaker: 'hina', text: 'You remembered.' }, { speaker: 'sora', text: 'I never forgot.' }],
            },
          ],
        },
        {
          id: 'shrine_lantern', title: 'One Paper Lantern', setting: 'shrine', time: 'night', weather: 'storm',
          shots: [
            {
              id: 'sh_insert', framing: 'insert', duration: 2.8, symbol: 'lantern', caption: 'ONE PAPER LANTERN',
              sfx: [{ type: 'soft_chime', at: 0.4, pitch: 1318, intensity: 0.24 }],
            },
            {
              id: 'sh_close', framing: 'close', duration: 4.2, focus: 'hina', expression: 'resolve', eyes: 'half',
              dialogue: [{ speaker: 'hina', text: 'We write our wish tonight.' }],
              sfx: [{ type: 'sparkle', at: 2.8, intensity: 0.26 }],
            },
            {
              id: 'sh_medium', framing: 'medium', duration: 4.4, focus: 'sora', pose: 'reach', gaze: 'up',
              expression: 'soft', dialogue: [{ speaker: 'sora', text: 'And let it go at dawn.' }],
              sfx: [{ type: 'soft_chime', at: 0.5, pitch: 1568, intensity: 0.2 }],
            },
          ],
        },
        {
          id: 'shrine_dash', title: 'The Dash', setting: 'shrine', time: 'night', weather: 'storm',
          shots: [
            {
              id: 'sh_action', framing: 'action', duration: 3.6, focus: 'sora', pose: 'run', gaze: 'left',
              expression: 'resolve', timing: { hold: 0.12, anticipation: 0.18, impact: 0.12, smear: true, hitAt: 1.3 },
              sfx: [{ type: 'thunder', at: 1.3, intensity: 0.45 }],
            },
            {
              id: 'sh_wide2', framing: 'wide', duration: 4.0, cast: ['hina', 'sora'], pose: 'walk',
              expressions: { hina: 'resolve', sora: 'resolve' }, caption: 'RUN FOR THE LAST TRAIN',
            },
          ],
        },
        {
          id: 'shrine_vow', title: 'To the Station', setting: 'shrine', time: 'night', weather: 'storm',
          shots: [
            {
              id: 'vow_two', framing: 'two', staging: 'overShoulder', duration: 5.4, pair: ['hina', 'sora'],
              focus: 'hina', gazes: { hina: 'partner', sora: 'partner' },
              expressions: { hina: 'soft', sora: 'smile' },
              dialogue: [{ speaker: 'hina', text: 'One wish each.' }, { speaker: 'sora', text: 'Then the train!' }],
            },
            {
              id: 'vow_wide', framing: 'wide', duration: 4.6, cast: ['hina', 'sora'], pose: 'walk',
              expressions: { hina: 'resolve', sora: 'resolve' }, caption: 'TO THE STATION',
              sfx: [{ type: 'thunder', at: 0.9, intensity: 0.38 }],
            },
          ],
        },
      ],
    },

    {
      id: 'interlude',
      title: 'Interlude — A Small Light',
      kind: 'interlude',
      duration: 8,
      scenes: [
        {
          id: 'interlude_pond', title: 'A Small Light on the Water', setting: 'seaside', time: 'night', weather: 'none',
          shots: [
            {
              id: 'int_wide', framing: 'wide', duration: 4.4, cast: ['hina', 'sora'], pose: 'stand',
              gazes: { hina: 'up', sora: 'up' }, expressions: { hina: 'soft', sora: 'smile' },
              caption: 'A SMALL LIGHT ON THE WATER',
              sfx: [{ type: 'soft_chime', at: 0.6, pitch: 1175, intensity: 0.2 }],
            },
            {
              id: 'int_insert', framing: 'insert', duration: 3.6, symbol: 'lantern',
              sfx: [{ type: 'sparkle', at: 0.8, intensity: 0.26 }],
            },
          ],
        },
      ],
    },

    {
      id: 'act2',
      title: 'Act Two — The Lantern Sea',
      kind: 'act',
      duration: 73,
      scenes: [
        {
          id: 'train_platform', title: 'The Last Train', setting: 'street', time: 'night', weather: 'rain',
          shots: [
            {
              id: 'plat_wide', framing: 'wide', duration: 5.2, cast: ['hina', 'sora'], pose: 'run',
              expressions: { hina: 'resolve', sora: 'resolve' }, caption: 'THE LAST TRAIN — 20:00',
              sfx: [{ type: 'thunder', at: 0.6, intensity: 0.36 }],
            },
            {
              id: 'plat_close', framing: 'close', duration: 3.6, focus: 'hina', expression: 'resolve', eyes: 'wide',
              dialogue: [{ speaker: 'hina', text: 'We made it!' }],
            },
            {
              id: 'plat_two', framing: 'two', staging: 'faceOff', duration: 5.6, pair: ['hina', 'sora'],
              gazes: { hina: 'partner', sora: 'partner' }, expressions: { hina: 'smile', sora: 'smile' },
              dialogue: [{ speaker: 'hina', text: 'The doors are closing!' }, { speaker: 'sora', text: 'Go, go!' }],
              sfx: [{ type: 'soft_chime', at: 2.8, pitch: 1568, intensity: 0.22 }],
            },
          ],
        },
        {
          id: 'train_car', title: 'The Last Train — Inside', setting: 'train', time: 'night', weather: 'none',
          shots: [
            {
              id: 'train_wide', framing: 'wide', duration: 4.2, cast: ['hina', 'sora'], pose: 'walk',
              expressions: { hina: 'soft', sora: 'soft' }, caption: 'THE LAST TRAIN — NIGHT',
              sfx: [{ type: 'soft_chime', at: 0.5, pitch: 1175, intensity: 0.2 }],
            },
            {
              id: 'train_two', framing: 'two', staging: 'overShoulder', duration: 6.2, pair: ['hina', 'sora'],
              focus: 'hina', gazes: { hina: 'partner', sora: 'partner' },
              expressions: { hina: 'soft', sora: 'smile' },
              dialogue: [{ speaker: 'hina', text: 'My wish was simple.' }, { speaker: 'sora', text: 'Tell me at dawn.' }],
            },
          ],
        },
        {
          id: 'seaside_arrival', title: 'The Shore Before Dawn', setting: 'seaside', time: 'night', weather: 'storm',
          shots: [
            {
              id: 'sea_wide', framing: 'wide', duration: 5.0, cast: ['hina', 'sora'], pose: 'walk',
              expressions: { hina: 'resolve', sora: 'soft' }, caption: 'THE SHORE — BEFORE DAWN',
              sfx: [{ type: 'thunder', at: 0.9, intensity: 0.4 }],
            },
            {
              id: 'sea_close', framing: 'close', duration: 4.4, focus: 'sora', expression: 'soft',
              dialogue: [{ speaker: 'sora', text: 'The lanterns are waiting.' }],
              sfx: [{ type: 'sparkle', at: 3.0, intensity: 0.26 }],
            },
          ],
        },
        {
          id: 'lantern_release', title: 'The Lantern Sea', setting: 'seaside', time: 'dawn', weather: 'none',
          shots: [
            {
              id: 'dawn_insert', framing: 'insert', duration: 3.0, symbol: 'lantern', caption: 'ONE LAST LANTERN',
              sfx: [{ type: 'sparkle', at: 0.5, intensity: 0.3 }],
            },
            {
              id: 'dawn_medium', framing: 'medium', duration: 4.2, focus: 'hina', pose: 'reach', gaze: 'up',
              expression: 'soft', dialogue: [{ speaker: 'hina', text: 'For the next summer.' }],
            },
            {
              id: 'dawn_two', framing: 'two', staging: 'apart', duration: 6.4, pair: ['hina', 'sora'],
              gazes: { hina: 'partner', sora: 'partner' }, expressions: { hina: 'smile', sora: 'smile' },
              dialogue: [{ speaker: 'hina', text: 'We kept our promise.' }, { speaker: 'sora', text: 'To the lanterns.' }],
              sfx: [{ type: 'soft_chime', at: 3.2, pitch: 1568, intensity: 0.22 }],
            },
            {
              id: 'dawn_wide', framing: 'wide', duration: 6.0, cast: ['hina', 'sora'], pose: 'lookUp',
              gestures: { hina: 'wave', sora: 'wave' }, expressions: { hina: 'smile', sora: 'smile' },
              caption: 'DAWN — THE LANTERN SEA',
              dialogue: [{ speaker: 'narrator', text: 'And the hill remembered their light.' }],
              sfx: [{ type: 'sparkle', at: 1.0, intensity: 0.34 }],
            },
          ],
        },
        {
          id: 'promise_road', title: 'The Promise Road', setting: 'street', time: 'night', weather: 'rain',
          shots: [
            {
              id: 'road_action', framing: 'action', duration: 3.8, focus: 'hina', pose: 'run', gaze: 'right',
              expression: 'resolve', timing: { hold: 0.1, anticipation: 0.16, impact: 0.12, smear: true, hitAt: 1.2 },
              sfx: [{ type: 'thunder', at: 1.2, intensity: 0.4 }],
            },
            {
              id: 'road_medium', framing: 'medium', duration: 4.2, focus: 'sora', pose: 'walk',
              gesture: 'handOnHip', expression: 'smile',
              dialogue: [{ speaker: 'sora', text: 'Next summer, same place?' }],
              sfx: [{ type: 'soft_chime', at: 2.2, pitch: 1318, intensity: 0.22 }],
            },
            {
              id: 'road_close', framing: 'close', duration: 5.6, focus: 'hina', pose: 'stand', expression: 'smile',
              eyes: 'half', dialogue: [{ speaker: 'hina', text: 'Next summer, same lantern.' }],
            },
            {
              id: 'road_two', framing: 'two', staging: 'split', duration: 5.6, pair: ['hina', 'sora'],
              gazes: { hina: 'partner', sora: 'partner' }, expressions: { hina: 'smile', sora: 'smile' },
              dialogue: [{ speaker: 'hina', text: 'Same promise.' }, { speaker: 'sora', text: 'Same light.' }],
            },
          ],
        },
      ],
    },

    {
      id: 'ed',
      title: 'Ending — A New Morning',
      kind: 'ed',
      duration: 14,
      scenes: [
        {
          id: 'ed_shore', title: 'A New Morning', setting: 'seaside', time: 'dawn', weather: 'none',
          shots: [
            {
              id: 'ed_wide', framing: 'wide', duration: 5.2, cast: ['hina', 'sora'], pose: 'walk',
              expressions: { hina: 'smile', sora: 'soft' }, caption: 'A NEW MORNING',
              sfx: [{ type: 'soft_chime', at: 0.5, pitch: 1175, intensity: 0.22 }],
            },
            {
              id: 'ed_close', framing: 'close', duration: 4.2, focus: 'hina', expression: 'soft',
              dialogue: [{ speaker: 'hina', text: "We'll come back." }],
              sfx: [{ type: 'sparkle', at: 2.6, intensity: 0.26 }],
            },
            {
              id: 'ed_two', framing: 'two', staging: 'apart', duration: 4.6, pair: ['hina', 'sora'],
              gazes: { hina: 'partner', sora: 'partner' }, expressions: { hina: 'smile', sora: 'smile' },
              dialogue: [{ speaker: 'sora', text: 'Together.' }],
              sfx: [{ type: 'soft_chime', at: 0.6, pitch: 1568, intensity: 0.2 }],
            },
          ],
        },
      ],
    },

    {
      id: 'preview',
      title: 'Next Episode Preview',
      kind: 'preview',
      duration: 8,
      scenes: [
        {
          id: 'preview_city', title: 'Next Time — The Sky Festival', setting: 'nightcity', time: 'night', weather: 'petals',
          shots: [
            {
              id: 'prev_wide', framing: 'wide', duration: 5.0, cast: ['hina', 'sora'], pose: 'lookUp',
              expressions: { hina: 'surprise', sora: 'smile' }, caption: 'NEXT TIME — THE SKY FESTIVAL',
              dialogue: [{ speaker: 'narrator', text: 'Next time, lanterns rise to the sky.' }],
              sfx: [{ type: 'sparkle', at: 0.8, intensity: 0.3 }],
            },
            {
              id: 'prev_insert', framing: 'insert', duration: 3.0, symbol: 'star', caption: 'NEXT EPISODE',
              sfx: [{ type: 'soft_chime', at: 0.4, pitch: 1568, intensity: 0.22 }],
            },
          ],
        },
      ],
    },
  ],
});
