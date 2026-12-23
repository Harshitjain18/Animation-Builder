# Paper Lanterns — Episode One: The Lantern That Waited

Phase 3 pilot: a **3-minute 1080p@24 episode** assembled entirely from data.

- `series/paper_lanterns/bible.mjs` holds the recurring series identity: cast, palette,
  voices (Kokoro blend + Piper), style, score and delivery. Its episode merges over it.
- `projects/paper_lanterns_ep1/episode.mjs` declares the episode through
  `defineEpisodeProject`: title card, ordered segments (`op`, `act1`, `interlude`, `act2`,
  `ed`, `preview`) with explicit durations, then the end card.
- `lumen/creative/episode.js` flattens the cards and segments into one continuous
  timeline, records the segment/chapter layout on the manifest, validates boundaries,
  declared runtimes and scene ownership, and builds the episode report.

| | |
|---|---|
| Runtime | 180 s (4,320 frames) |
| Format | 1920×1080, 24 fps |
| Scenes / shots | 16 / 40 |
| Spoken cues | 30 cues, 117 words (14 Kokoro / 16 Piper) |
| SFX events | 27 (chimes, sparkles, thunder) |
| Segments | title card 3 s, op 18 s, act1 52 s, interlude 8 s, act2 73 s, ed 14 s, preview 8 s, end card 4 s |

## Build

```sh
node bin/lumen episode paper_lanterns_ep1 --json     # write/print the segment report
node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2
node bin/lumen check paper_lanterns_ep1 --strict
```

The build runs the normal stages (voice, audio, studio bundle, render, stills, poster,
build manifest) with no episode-specific branches; the episode checks
(`episode segments cover the timeline contiguously`, target runtime and episode report)
run only when the manifest carries an episode descriptor.

## Files

- `projects/paper_lanterns_ep1/project.mjs` — default export consumed by `lumen`.
- `projects/paper_lanterns_ep1/episode.mjs` — episode data.
- `series/paper_lanterns/bible.mjs` — series bible, at the repo root (reuse for future episodes).
- `out/paper_lanterns_ep1/reports/episode.json` — generated layout report.
- `out/paper_lanterns_ep1/paper_lanterns_ep1.mp4` — rendered episode.
