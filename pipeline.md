# Lumen — Production Pipeline

**Status:** living, append-only · **Created:** 2026-12-23 · **Scope:** how a creator's
decisions become a finished, verified film — today at short-film scale, designed for
episode scale.

**Related:** `design_philosophy.md` §3 (anime production mapping) and §6 (creator workflow),
`contract.md` (interfaces), `plan.md` (what is being built now), `roadmap.md` (episode-level
phases), `report.md` (ADRs).

---

## P0. One-screen view

```
CREATOR DECISIONS                    SYSTEM PRODUCTION                                  GATES
─────────────────                    ───────────────────────────────────────────────    ─────────────────────
creative.mjs  ──► normalizeCreativeKit ──► defineCreativeProject ──► project manifest
(cast, scenes,        + validation                                │
 shots, lines,        + defaults                                    ▼
 look, sound)         + auto timing                       ┌──────────────────┐
                                                           │  build stages    │
                                                           │  (fingerprinted) │
                                                           └──────────────────┘
   compile ─► timeline (absolute shots, cues, SFX, chapters, frames)
      │
      ├─► voice    TTS providers ─► per-cue cache ─► chains ─► envelope/words ─► manifest
      ├─► audio    score preset/pack + ambience + SFX + ducking + 2-pass master ─► report
      ├─► studio   runtime + manifest + voice ─► self-contained browser bundle
      ├─► srt      timed subtitles
      ├─► stills   poster + scene stills (headless Chrome)
      └─► render   SVG frames ─► Chrome workers ─► ffmpeg ─► MP4 ─► check --strict
                                                                        │
                                    review stills / Studio / checks ◄──┘
                                           │
                              creator changes creative.mjs ─► only affected stages rebuild
```

For an **episode**, the same pipeline runs over an episode manifest that groups multiple
scenes/segments (acts, cold open, OP/ED, eyecatch, next-episode preview) into one timeline;
series reuse is a `series/` layer above projects (roadmap Phase 3). Today's unit is one
project → one film.

---

## P1. Roles: who decides what

| Decision | Creator | System | Never silent |
|---|---|---|---|
| Story, scenes, order, ending | ● | | story events are never invented or removed |
| Characters, looks, cast, voices, speaking | ● | | identity/design/speaker are explicit |
| Shot framing, mood, timing, lines | ● | warns on infeasible auto timing | duration/line changes require creator intent |
| Camera path inside a framing, staging, gestures | | ● (pack) | — |
| Lip-sync, blinks, weather motion, cut fades | | ● | — |
| Default score/ambience/mix/stills/check targets | | ● (overridable) | reported in normalized kit |
| Technical values (fps, formats, loudness, audio tail) | | ● | recorded in checks/report |
| Approving look, voice, music, cut | ● | presents stills/Studio/checks | — |

Escape hatch: any derived field can be overridden in `creative.mjs` or by writing a full
project manifest / custom packs, score, or SFX module. No core edit is ever required.

---

## P2. Stages in detail (current: Lumen v2 + creative layer)

### Stage 0 — Setup & environment (`lumen doctor`, `lumen new`)

- `lumen doctor` checks Node ≥ 20, `python3` + numpy/scipy, ffmpeg/ffprobe, Chrome (required),
  plus optional TTS runtimes/models, fonts, disk. Exit non-zero only if a required tool is
  missing. Data: `{ok, checks[]}`.
- `lumen new <slug> [--title T]` writes `projects/<slug>/{creative.mjs, project.mjs, README.md}`.
  Template: 2 scenes, 4 shots (wide/close/two/insert), 3 cues, 13.6 s.
- **Gate:** `lumen projects` shows the new project with `built: no`.

### Stage 1 — Compile (`lumen build <slug>`; stage `compile`)

- `loadProject` imports `projects/<slug>/project.mjs` (for kits: `defineCreativeProject(creative)`),
  merges screenplay meta, compiles the timeline (`compileScreenplay`) and builds the visual
  registry (`createVisualRegistry`). For creative kits, `normalizeCreativeKit` already ran during
  manifest import and produced aggregated validation errors.
- Outputs: `<outDir>/timeline.base.json`, `<outDir>/reports/audio_config.json`; in-memory
  `state.tl` (duration, frameCount, scenes/shots with absolute times, cues, sfx, chapters,
  cast, meta).
- **Gate:** no missing shot kinds; contiguous timeline; cues/SFX inside shots; compile
  fingerprint cached.
- **Failure modes:** `CreativeError` with all kit problems; unknown shot kind; cue outside shot.

### Stage 2 — Voice (`stage voice`, skipped for silent films)

- For each spoken cue: resolve provider (`flite | piper | kokoro | plugin`) and voice spec;
  synthesize through a per-cue WAV cache keyed by
  `sha256(text + spec + chain + tempo + trim version)`; apply the character chain (rubberband
  pitch/tempo, ffmpeg EQ/compressor, optional DSP); trim/level; measure 30 Hz envelope and
  word/viseme timings (Flite true word boundaries; neural providers heuristic).
- Outputs: `audio/voice/<cue>.wav`, `audio/voice_manifest.json`, `audio/voice_meta.json`,
  `audio/voice_cache.json`.
- On compile, `attachVoiceManifest` checks each cue; overruns become `timeline.voiceProblems`
  and fail checks.
- **Determinism:** Flite deterministic; Piper default and Kokoro stochastic → byte-stable
  outputs come from the cache; pinned Piper (`noiseScale: 0, noiseWScale: 0`) deterministic.
  Cache key omits model bytes → use `--force-voice` after swapping a model (stage fingerprint
  still covers model files).
- **Gate:** manifest covers all spoken cues; WAVs valid; timings/envelopes present; no cue
  overruns its shot.
- **Afterglow (measured):** 4 cues / 8.56 s stage; Hina Kokoro blend (2 cues: 0.94 s, 0.99 s),
  Sora Piper (2 cues: 1.21 s, 0.85 s); margins to shot end 1.02–3.16 s.

### Stage 3 — Audio (`stage audio`)

- Stems: voice (from manifest), music (`audio.score.pack`: project pack path or
  `preset:<name>` resolved from `lumen/audio/presets/`), ambience beds per scene (crossfaded,
  from scene config/kit), SFX events through the SFX registry (`lumen/audio/dsp/sfx.py` +
  project `sfx` module), optional impacts.
- Mix: bus balance, dialogue-keyed auto-ducking, premix; master: two-pass ffmpeg EBU R128
  loudnorm to project targets (kit default -16 LUFS, TP -1.5 dBFS, LRA 9).
- Stems cached as float64 `.npy` so cached rebuilds are sample-identical; premaster/master WAVs.
- Outputs: `audio/<slug>_master.wav`, `audio/premaster.wav`, `audio/audio_report.json`,
  `loudness_curve.json`, `waveform.json`, `sfx_schedule.json`, `stems/*`.
- **Gate (checks `audio`):** master exists; loudness within 1.5 LU of target and TP ≤ -1.0
  dBFS; dialogue SNR ≥ `checks.minDialogueSnr` (7 dB default) **when dialogue exists** (silent
  films pass with a note); 48 kHz stereo; report matches scenes and SFX count.
- **Afterglow (measured):** 11.16 s stage; final -16.3 LUFS, LRA 4.2, TP -2.5 dBFS,
  mean dialogue SNR +8.8 dB; 8 SFX events.
- **Score preset `preset:anime`:** scene-aware original underscore (gentle → lift/drive →
  final), deterministic; 19.8 s builds in ~4 s; helper for small changes: edit
  `audio.score.config` (`tempo/key/intensity`) or drop a custom `score.py`.

### Stage 4 — Studio (`stage studio`)

- Bundles `lumen/render/runtime.js` + project manifest (screenplay, packs, style) + voice
  manifest via esbuild into one self-contained IIFE; writes `studio/index.html` (project-
  branded, master audio path, controls) + `studio/studio.bundle.js`.
- `lumen serve <slug>` serves the built Studio with HTTP Range support for audio/video
  scrubbing; `--no-build` reuses existing output.
- **Gate:** bundle exists and is self-contained; page references the project master audio.

### Stage 5 — Subtitles / SRT (`stage srt`)

- `buildSrt(tl)` from timeline cues (subtitle or text, wrap/newlines, lead/tail from style).
- Output: `<outDir>/<slug>.srt`.
- **Gate:** SRT exists and equals compiler output.

### Stage 6 — Stills & poster (`stage stills`; skipped when disabled)

- Renders poster (default 1 s before end, no subtitles) and scene stills (default 55 % of
  each scene) via headless Chrome using the same SVG composer as the film; JPEG/PNG.
- **Gate:** poster PNG/JPG exist; configured number of story stills exist.
- **Creator use:** `lumen stills <slug> [t...] [--nosubs] --dir <dir>` renders arbitrary
  timestamps for visual review without building audio or video.

### Stage 7 — Render & mux (`stage render`)

- A worker pool (default 1–2 Chrome workers, dynamic shared queue) renders each frame from
  `renderFrame(t, tl, registry, {style, quality})` to JPEG/PNG via CDP screenshot; frames go
  to a file sink or a streaming `image2pipe` into ffmpeg (streaming only from t=0).
- ffmpeg encodes H.264 (`libx264`, CRF 15, preset slow by project config) and muxes the master
  WAV as AAC 320 kbps (stereo 48 kHz), faststart; cleans frames.
- Outputs: `<outDir>/<slug>.mp4`, `<outDir>/reports/render.json` + `render_final.json`.
- **Gate (checks `delivery`):** MP4 codec/resolution/fps/frame count/duration match
  expectations; AAC 48 kHz stereo; file size sane; poster/stills/Studio/SRT exist.
- **Afterglow (measured):** 475 frames at 1280×720/24 in 27.57 s stage (15.46 s
  capture, 30.71 fps effective, 2 workers; per-frame p50 52–53 ms, p95 87–88 ms;
  MP4 9.5 MB, 19.79 s container).
- **Renderer purity:** every frame is pure SVG from code; no external image/audio/font-outline/
  video assets; Chrome only rasterises.

### Stage 8 — Verify (`lumen check <slug> [--strict] [--only ...]`)

- Six sections: `timeline`, `svg`, `voice`, `audio`, `delivery`, `build`. Checks derive from
  project data (expectations) + artifacts, never from film names. `--strict` fails on skipped
  optional artifacts.
- `svg` checks: global defs build; shotAt boundaries; every shot renders valid SVG at project
  resolution; determinism (repeat equality); no raster/foreignObject/external refs; subtitle
  toggle changes output inside cues and leaves frames outside cues identical; duplicate ids
  and broken tokens are covered by unit/experiment matrices.
- `build` checks: `build_manifest.json` records fingerprinted stages; outputs present and
  size-unchanged.
- **Afterglow:** 44 passed, 0 failed, 0 skipped. **Signal:** 44/44. **The Last Light (published,
  no v2 manifest):** 39 pass / 3 skip (legacy suite `node tools/test.js --strict`: 36/36).

### Stage 9 — Review & revise

1. Creator reviews poster/stills (or Studio preview), notes changes in `creative.mjs`.
2. Rebuild: stage fingerprints (compile inputs + trees + stage inputs + engine versions)
   skip unchanged stages; cached Afterglow rebuild measured 0.3 s engine / 0.81 s wall with
   all 7 stages cached and identical MP4/master/poster hashes.
3. Changed stages rebuild: e.g. line change → voice (only uncached cue) → audio (mix/master)
   → stills? (if visual changed) → render; poster/stills/Studio/SRT rebuild as needed.
4. Re-run `lumen check --strict`; update evidence if a measured claim changed.

### Stage 10 — Package & record

- Deliverables under `<outDir>/`: MP4, master WAV, premaster WAV, stems, SRT, poster, stills,
  Studio bundle, reports, build manifest, voice metadata, SFX schedule, loudness curve.
- Evidence for claims goes to `out/experiments/*.json` via a reproducible script under
  `experiments/`; decisions go to `report.md`; status updates to `plan.md`; interface changes
  to `contract.md`; design rationale to `design_philosophy.md`; phase outcomes to `roadmap.md`.
- **Publishing rule:** published legacy deliverables (`out/the_last_light.mp4`, `out/audio/*`,
  `out/signal/signal.mp4`, `out/signal/audio/signal_master.wav`) are never overwritten by
  experiments or tests; use `--out <scratch>` for rebuilds.

---

## P3. Build cache and incremental semantics

- `<outDir>/build_manifest.json` (version 1) stores per stage:
  `{fingerprint, at, outputs:[{path,size}], seconds}`.
- Stage is skipped ("cached") only when its fingerprint matches and every recorded output still
  exists with the recorded size. Flags: `--force` / `--no-cache` rebuild; `--only a,b` selects
  stages; `--skip-*` skips optional stages; `--force-voice` re-synthesises voice.
- Compile fingerprint trees include the project directory, `lumen/core`, `lumen/packs`,
  `lumen/creative`, `src/art`, `src/film` (legacy compatibility) — so kit or pack changes
  invalidate build stages.
- Cache correctness limit: the per-cue voice cache key does not hash model bytes; a model swap
  needs `--force-voice` (stage fingerprint covers model files and will rerun voice, but the
  per-cue cache could otherwise return old audio).

---

## P4. Episode-level flow (target — Phase 3)

Today's project = one short film. For a 22–24 minute episode the pipeline stays the same;
only assembly and scale change:

1. **Series bible** (`series/<slug>/`): recurring cast profiles, world/palette packs, voice
   specs, sound identity, reusable prose. Imported by episode kits; no core edits.
2. **Episode manifest**: `acts`/segments with explicit durations — cold open, OP (if any),
   Part A, eyecatch, Part B, ED, next-episode preview, credits; each segment is a scene list in
   the same kit grammar; episode timeline compiles all segments contiguously with chapters.
3. **Continuity ledger** (data): per-scene time-of-day/outfit/weather/prop state and per-
   character knowledge; checks validate declared continuity instead of asking the system to
   invent it.
4. **Per-segment / per-stage build**: compile → voice (many cues; batch synthesis + cache) →
   audio (score follows 6–8 scene sections/acts; SFX; long-form mix/master) → stills
   (per-scene review sheets) → render (1080p, worker pool; measured throughput targets in
   Phase 4) → checks (episode expectations, per-segment SRT, chapters, credits).
5. **Review at episode scale**: stills per scene, Studio scrubbing with chapters, review notes
   exported as a data file; changes trigger fingerprinted partial rebuilds.
6. **Delivery**: master MP4 + optional subtitle tracks + segmented renders + full episode
   report/evidence JSON.

Exit criteria, module backlog, performance targets and risks for each phase are in
`roadmap.md`; the anime-production mapping is in `design_philosophy.md` §3.

---

## P5. Example: Afterglow flow (measured 2026-12-23)

| Step | Command / file | Result |
|---|---|---|
| Create | `lumen new afterglow --title Afterglow` | template 13.6 s scaffolded |
| Author | `projects/afterglow/creative.mjs` (145 lines) | cast (2), 3 scenes, 7 shots, 4 cues, 8 SFX |
| Environment | `lumen doctor` | required 5/5, optional 4/4 |
| Quick look | `lumen stills afterglow ... --nosubs` | 7 preview stills; found framing bug (ADR-012) |
| Check timeline | `lumen check afterglow --only timeline` | 8 passed, 1 skip (voice not built yet) |
| Build | `lumen build afterglow --strict-check` | 49.7 s engine / 50.29 s wall; 44/44 strict |
| Deliverables | `out/afterglow/` | MP4 9,517,734 B (SHA-256 `95ed3f4d…`), master 5.7 MB, poster, 3 stills, SRT, Studio, reports |
| Revise | edit + rebuild | cached rebuild 0.3 s / 0.81 s wall, hashes unchanged |
| Evidence | `experiments/exp_creative_layer.mjs` | `out/experiments/creative_layer.json` |
| Tests | `npm run test:core` | 25/25 pass in ~3.7 s |

---

## P6. Failure handling & recovery

- **Creator errors:** aggregated `CreativeError` before any build work; CLI prints all problems.
- **Missing optional tools:** doctor reports them; selecting a provider/score that needs a
  missing tool fails at that stage with a clear message; doctor exits non-zero only for
  required tools.
- **Stage failure:** build stops, previous artifacts remain; rerun rebuilds failed and later
  stages (earlier cached stages stay valid). Render writes reports on success; failed renders
  leave a clear error.
- **Check failure:** `lumen check` lists every failed assertion with measured vs expected;
  `--strict-check` in build fails the build.
- **Legacy protection:** published `out/` files are never write targets of tests/experiments;
  validation includes their SHA-256 hashes.
- **Known gaps / risks (see `plan.md`):** doctor does not test Chrome launch or ffmpeg
  rubberband; render has no per-frame retry; voice cache key lacks model bytes; no episode
  batch orchestration yet; Piper is GPL-3.0-or-later (optional local subprocess only — see
  ADR-011).
