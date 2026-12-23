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

---

## P7. Phase 2 addendum — Directable Craft flow (append-only, 2026-12-23)

This appends the craft-stage mechanics to P2–P6 without rewriting them. Contracts: C7 in
`contract.md`; ADRs 016–026 in `report.md`; evidence:
`out/experiments/phase2_craft.json` (experiment 15 in `experiments/run_all.sh`).

### P7.1 Revised flow (new/optional steps marked ★)

```
☆ lumen doctor                  required 5 + optional 6 (incl. rubberband + headless Chrome probes)
☆ lumen new <slug>              scaffold template (13.6 s)
★ lumen import <story.fountain> Fountain subset → projects/<slug>/ (scaffoldFromKit)
  author projects/<slug>/creative.mjs  (or edit imported draft)
  normalizeCreativeKit          validates timing/poses/gestures/gaze/eyes/staging/outfits/roles;
                                fills defaults, costume-continuity snapshots, ambience targets
  lumen build <slug>            compile → voice → audio → studio → srt → stills → render → check
★ lumen animatic <slug>         optional low-res timing pass BEFORE final render:
                                12 fps, scale 0.5 (640×360 for 720p / 960×540 for 1080p),
                                JPEG q80, CRF 30, veryfast, streaming sink, 2 workers,
                                subtitles burned, muxes existing audio/master if present;
                                writes <outDir>/animatic/<slug>_animatic.mp4 + animatic_report.json
  lumen check <slug> --strict   46 checks (build-dependent; see P7.3)
```

### P7.2 Stage-level craft changes

- **Compile:** kit fields `timing`, `pose`, `gesture(s)`, `gaze(s)`, `eyes`/`eyeStates`,
  `staging`, scene/shot `outfits`, cast `role` normalize into `shot.art`; outfit snapshots
  are materialized per shot so the compiled timeline is self-contained. Cost: Fountain
  sample parse+compile 0.25 ms; no measurable compile regression.
- **Voice:** unchanged providers/cache; Rhubarb mouth shapes are generated at render time
  from existing `words[].vis`/envelope (legacy shapes mapped in the pack, `visemeSet` can
  pass Rhubarb shapes directly). No forced aligner (ADR-022).
- **Audio:** unchanged pipeline driving stems from the kit-derived ambience/targets
  (`roomTone`, `muffle`, `waves`, `seaStorm`, `wind`, `rain`, `night` keys are existing
  ambience beds). Score structure is verified in checks, not in the mixer.
- **Stills:** poster/stills default to each scene midpoint (or `delivery.stills`); 1080p
  subtitle style scales automatically from `height/1080`.
- **Render:** the pack maps `shot.art.timing` to effective animation clock / camera prog:
  - `hold` / `anticipation`: characters frozen while camera/pose wind-up builds;
  - `action`: ease-in from `hold+anticipation` to `hitAt` (contact at 80% progress);
  - `impact`: hit-stop for `impact` seconds with alternating white (frame 0) / black
    radial-line (frame 1) flash overlay;
  - `settle`: ease-out from `hitAt+impact` to shot end;
  - `smear`: two trailing ghost rigs during `[hitAt − smear, hitAt)` (half-open);
  - `two` framing: `split | faceOff | overShoulder | apart` layout (over-shoulder uses
    `back: true` rigs); `gaze: 'partner'` resolves screen direction.
  File sink for final MP4; streaming sink for animatic from t=0. `-shortest` mux edge is
  documented in ADR-024: keep `round(duration×fps)/fps ≤ audio duration` or expect the
  last frame trimmed; `--strict-check` catches frame-count mismatch.
- **Checks (46 on full strict builds):** previous 44 + `audio report scenes align with
  timeline scenes` (ids/start/end within 0.05 s) + `score dynamics follow the scenes (RMS
  envelope)` (finite, loudest > −50 dB, spread ≥ 0.5 dB when all scene levels reported;
  not applicable when no levels; partial levels finite). No-dialogue SNR guard unchanged
  (ADR-009).

### P7.3 Measured flows (this machine, 2026-12-23)

| Flow | Command | Result |
|---|---|---|
| Fountain draft | `parseFountain(48-line sample)` → `defineCreativeProject` | 5 scenes, 10 shots, 5 cues, 0.25 ms parse+compile, 10/10 shots clean/det; `lumen import` scaffolds 3 files |
| Afterglow timing pass | `lumen animatic afterglow` | 6.8 s wall, 238 requested/237 muxed frames, 640×360@12, capture 6.21 s = 38.34 fps effective (2.33× capture speedup vs final 14.48 s), 1,191,235 B (0.125× final) |
| Afterglow final | `lumen build afterglow --strict-check` | fresh 41.80 s wall / 41.1 s engine (voice 0.98 cached, audio 11.44, studio 0.07, stills 2.27, render 26.03); 475 frames@24, capture 14.48 s = 32.81 fps; MP4 9,520,285 B `b96cbec2…`; strict 46/46; cached 0.91 s wall / 0.3 s engine, 7/7 cached, hashes unchanged |
| 1080p pilot | `lumen build paper_lanterns --strict-check` (run 2) | 47.3 s, 1920×1080@24, 1,135 frames, 6 scenes, 14 shots, 8 cues, 8 SFX; wall 140.73 s / engine 140.0 s (voice 0.85 cached, audio 23.93, studio 0.05, stills 3.49, render 111.34); capture 48.72 s = 23.3 fps (workers avg 83.07/83.32 ms, p50 ≈83.0, p95 103.64/102.01); MP4 34,218,301 B `74bd8081…`; strict 46/46 |
| Evidence | `node experiments/exp_phase2_craft.mjs` | ~37 s, writes `out/experiments/phase2_craft.json` (55,985 B); includes core 47/47 and legacy guard |
| Legacy guard | `tools/test.js --strict`, checks | 36/36, signal 46/46, the_last_light 41 pass/3 skip; 5 published SHA-256 unchanged |

### P7.4 Failure modes added in Phase 2

- **Creative errors:** invalid timing (4+ aggregated messages), unknown pose/gesture/gaze/
  eye/staging/role/outfit, `outfits` referencing unknown characters, unknown character in
  maps, staging on non-`two` framing → single `CreativeError` before any build work.
- **Fountain errors:** `FountainError` with line-numbered `problems[]` (missing title, no
  scene headings, empty cue, unknown location, invalid slug, non-string input); ignored
  fields warn (`Director:` etc.) and `scaffoldFromKit` strips warnings from generated
  `creative.mjs`; refuses existing `projects/<slug>/`.
- **Animatic:** uses existing master WAV if present; renders video-only silently when the
  master is missing (no audio rebuild) — run after audio/build if sound is wanted; trims
  last video frame when `round(duration×fps)/fps > duration` (ADR-024).
- **Doctor:** optional probes now actually run `ffmpeg -filters` (rubberband) and a
  headless Chrome `--dump-dom about:blank` launch; failures are optional, not build-gating.
- **Score checks:** misaligned audio report scenes (> 0.05 s or id/count mismatch) or flat/
  silent levels (`spread < 0.5 dB` or loudest ≤ −50 dB) fail the audio section.

---

## P8. Phase 3 addendum — Episode assembly, MuxGuard & research review flow (append-only, 2026-12-24)

**Status:** slice delivered for the 3-minute 1080p episode pilot; 22–24 minute episode
orchestration/per-segment builds remain open. Decisions: ADR-027 (MuxGuard resolves
ADR-024), ADR-028 (series/episode layer), ADR-029 (research + frame rubric), ADR-030
(pilot build/evidence), ADR-031 (verification). Contracts: `contract.md` C8. Evidence:
`out/experiments/phase3_episode.json` (experiment 16) and
`out/experiments/threejs_eval.json` (experiment 17).

### P8.1 Episode flow (revised from P4 target to what ships now)

```
series/<series>/bible.mjs        recurring cast/voices, format, style, audio score, delivery
projects/<slug>/episode.mjs      defineEpisodeProject({
                                   slug, title, logline, series: bible, targetDuration,
                                   titleCard: {text, sub?, duration?},
                                   segments: [{id, title?, kind?, duration?, cast?, scenes}],
                                   endCard: {text, sub?, duration?}
                                 })
  normalizeSeriesBible + applySeriesBible  (series defaults; episode values win; inputs untouched)
  flatten title card -> segments -> end card into kit scenes; merge segment casts then top cast
  normalizeCreativeKit (validation aggregated; scene errors mapped to owning segment)
  compileScreenplay -> one continuous timeline; manifest.episode = segments/order/boundaries
  buildEpisodeReport -> <outDir>/reports/episode.json (compile output; also `lumen episode <slug>`)

lumen build <episode-slug> --strict-check --workers 2 --streaming
  compile (timeline.base.json + reports/episode.json + episode descriptor)
  -> voice (normal providers/cache; pilot 30 cues batch) -> audio (normal score/ambience/SFX mix/master)
  -> studio -> srt (normal per-cue SRT) -> stills (normal scene midpoint stills + poster)
  -> render (normal worker pool; MuxGuard probes audio, pads short audio minimally, muxes)
  -> check (base checks + 3 episode checks when strict) -> build manifest/cache

lumen episode <slug> [--json]       write/print 8-segment / 16-chapter report
lumen check <slug> --strict         full builds: 46 checks (non-episode) or 49 checks (episode)
```

### P8.2 Stage-level changes

- **Compile / episode layer:** `lumen/creative/series.js` (`applySeriesBible`: cast
  per-character, style/audio/delivery deep, format shallow, score per-key/config) and
  `lumen/creative/episode.js` (`defineEpisodeProject`, `buildEpisodeReport`,
  `validateEpisodeLayout`) are pure browser-safe data code. Compile stage adds
  `reports/episode.json` as a compile output only when `project.episode` exists; non-episode
  compile fingerprints/outputs unchanged. Desktop/Studio access to episode report is via
  normal reports path.
- **Voice:** unchanged provider pipeline/cache. Pilot voice stage cold 61.08 s for 30 cues
  (14 Kokoro/16 Piper, 35.29 s speech, 59.72 s synth); cached cue reuse skips re-synthesis.
- **Audio:** unchanged mixer/ducking/loudnorm pipeline driven by kit/compiled timeline.
  Pilot audio 114.17 s cold, 112.3 s report build, −16.0 LUFS I / LRA 3.3 / TP −1.5,
  dialogue SNR +10.0 dB mean, music levels −22.18…−15.39 dB (spread 6.79).
- **Studio / SRT / Stills:** unchanged engines. Pilot SRT 30 cues (1,774 B), 16 stills
  (scene midpoints including title/end cards), poster PNG/JPG. Batch still review sheets
  are not implemented yet.
- **Render / MuxGuard:** `renderProject` probes audio duration when muxing; pure
  `muxAudioPadSeconds` returns 0 when `total/fps` fits the available audio window, else
  deficit + 0.001 s (4 decimals). `audioArgs(pad)` adds `-af apad=pad_dur=<pad>` before
  `-shortest` only when pad > 0. Report records `mux_audio_guard: {audio_duration_s,
  pad_seconds}`. Pilot 180 s/4320 frames records `{180, 0}`; short-audio slices get minimal
  padding and keep every frame. No new encode path or dependency.
- **Checks:** conditional on `project.episode`: layout contiguity, runtime target tolerance
  `max(1 s, 2%)`, and report match (segments/chapters) in delivery; full episode strict
  total 49. Non-episode strict remains 46.
- **Research/review step (manual):** before accepting story stills/key frames in Phase 6,
  open the actual image and apply `docs/FRAME_RUBRIC.md` five checks (thumbnail, light,
  colors, shadows, depth; 1–5, below 4 OUT, fix weakest first). This is a manual/agent
  rubric, not an automated check; if the reviewer cannot see the image it must stop and ask
  for it. Three.js is not in the build/render/checks path (ADR-029).

### P8.3 Measured flows (this laptop, 2026-12-24)

| Flow | Command | Result |
|---|---|---|
| Episode report | `lumen episode paper_lanterns_ep1 --json` | 180 s, 4,320 frames, 16 scenes, 40 shots, 30 cues, 27 SFX, 8 segments, 16 chapters; `reports/episode.json` 4,779 B matches compiled timeline |
| Pilot cold build + check | `node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2 --streaming` | wall 634.79 s / engine 633.7 s; stages compile 0, voice 61.08, audio 114.17, studio 0.09, srt 0, stills 7.95, render 449.8 s; capture 449.49 s = 9.61 fps (2 workers 2166/2154 frames, avg 195.69/196.82 ms, p50 191.43/191.95, p95 281.73/281.31); end-to-end 6.81 fps; strict **PASS 49/49**; main peak RSS 1,875,424 KB; MP4 140,632,239 B `65735fdc…` |
| Lead-in segments | pilot report | title 3 s, op 18 s, act1 52 s, interlude 8 s, act2 73 s, ed 14 s, preview 8 s, end card 4 s = 180 s; boundaries contiguous |
| Cached rebuild | same build command | exit 0 in 1.02 s wall / 0.3 s engine; **7/7 stages cached**; strict 49/49; MP4/master/poster SHA-256 unchanged |
| MuxGuard tiny real mux | `node bin/lumen render afterglow --from 0 --to 0.12 --out .../mux_guard_tiny.mp4 --no-subs --workers 1 --stats ...` | exit 0, 2.0 s wall; requested 3 frames @ 24 fps; guard `{audio_duration_s: 19.8, pad_seconds: 0.006}`; ffprobe 3 frames / 0.125 s / 87,996 B; 4/4 checks |
| Pilot strict check | `node bin/lumen check paper_lanterns_ep1 --strict` | PASS 49/49, 0.80 s |
| Core + legacy guard | `node --test tests/*.test.mjs`; `tools/test.js --strict`; checks | core **54/54** (11 files, 5.84 s); legacy 36/36, signal 46/46, the_last_light 41 pass/3 skip, afterglow 46/46, paper_lanterns 46/46; 5 published hashes unchanged |
| Research probe | `node experiments/exp_threejs_eval.mjs` | 25,105 B JSON; 10 repos/12 skills/8 backlog items; software WebGL2 draw median 19.3 ms/screenshot 63.9 ms; Three.js not adopted |
| Evidence runner | `bash experiments/run_all.sh` | wired to **17** experiments; `bash -n` clean (full suite not re-run this pass) |

### P8.4 Failure handling added in Phase 3

- **Series/episode compile errors:** invalid bible/cast/segment/card shapes, unknown
  segment kind, duplicate segment/scene/shot ids, bad declared duration type, empty
  segment scenes, and series/cast problems all aggregate into one `CreativeError`
  before compile/build. Scene validation errors are prefixed with their owning
  `segment "<id>"` (or `title_card`/`end_card`) so creators know where to fix data.
  Segment `declaredDuration` differing from compiled duration by **> 0.002 s** throws a
  `CreativeError`; layout validation (checks) reports gaps/overlaps/scene-coverage/chapter
  problems with 1e-6 s tolerance. Missing episode report is skipped without `--strict` and
  a failure in strict.
- **MuxGuard edges:** if audio is at least as long as the video span, no `-af` is added
  (legacy behavior). If audio is shorter, pad equals deficit + 0.001 s; slices use
  `min(audioDuration - from, to - from)`. If ffprobe cannot read a duration/returns 0,
  `pad_seconds` stays 0 (behavior unchanged; strict frame-count checks remain the guard).
  Streaming + audio starting at non-zero frame range falls back to file sink (existing
  engine rule).
- **Long-form not done:** all segments flatten into one timeline; compile fingerprint is
  whole-episode, so editing any segment invalidates downstream stages and no per-segment
  partial re-render exists. Cold neural TTS is stochastic — rerunning cold synthesis
  changes artifact hashes; cached stage reuse keeps hashes stable. Pilot cold build is
  ~10:35 on 2 workers; 22–24 min episode cost/RAM envelope unmeasured.
- **Research/review limits:** Three.js evaluation was read-only + a one-triangle software
  WebGL probe, not a full scene benchmark; no package/skill/repo installed or copied; no
  automated frame scoring. Rubric reviewers must only score opened images and stop if no
  image is visible.

### P8.5 Open debt / next flow changes

- Long-form (22–24 min) episode manifest/orchestration, per-segment build caching/partial
  re-render, review-sheet batch stills, chapter/credits checks at scale, and worker/RAM
  scaling measurements remain the Phase 3/4 next steps. `lumen projects`/Studio viewer
  remain unchanged; no editing or distributed rendering.
- Phase 6 craft backlog from research (P1 procedural SVG flora, shape-grammar
  architecture, `<use>` instancing budgets, lighting/contact shadows, deterministic motion
  QA; P2 wind/petals, water caustics; P3 optional Three.js previs) is unmeasured and must
  go through experiment + ADR before shipping.

## P9. Modularization & static audit addendum (append-only, 2026-12-24)

- **Pack layout:** `lumen/packs/anime/backdrops/` (18 modules incl. `shrine/`), `rig/`
  (17 incl. `outfits/`), `shots/` (4), `symbols/` (7); flat `index.js`, `palette.js`,
  `timing.js`; 2-line facades `backdrops.js`/`rig.js`/`shots.js`/`symbols.js` keep all
  public exports. Total 53 `.js` files, 3,287 lines, largest 175 lines (under the 220
  ceiling).
- **Static audit flow:** `npm run audit` (`node tools/audit.js`) parses the pack without
  building, browser or network. It enforces size, purity (no classes/top-level mutable
  state/clock/random/console/Node/browser globals/dynamic execution/assets), valid
  relative imports/re-exports, no unused imports, no cycles; exits non-zero on violation.
  `node experiments/exp_modularity_audit.mjs` writes
  `out/experiments/modularity_audit.json` as experiment step 18/18 in `run_all.sh`.
  Non-pack files >400 lines are advisory (e.g. `lumen/cli.js` 751,
  `lumen/creative/kit.js` 585) and intentionally not gated.
- **No behavior change:** post-split golden comparison against the pre-split 580-key SVG
  oracle = 581 checks, 0 mismatches (all 10 settings × 4 times × 4 weathers for backdrop
  and weather layers, 10 `two` framings, palette defs, 6 symbols × 4 palettes × 3 times,
  and 4 projects × every shot × 3 frame fractions).
- **Palette baseline preserved:** additive key/defs expansion in `palette.js` (see
  contract C8.6) was part of the pre-split working tree and remains byte-identical after
  the split; no visual-quality claim is made by modularization.
- **Verification:** `node --test tests/*.test.mjs` 57/57 (12 files); `npm run audit` PASS
  (53 files, 3,287 lines, max 175, 0 violations); `node experiments/exp_modularity_audit.mjs`
  writes 2,089 B JSON; `bash -n experiments/run_all.sh` clean (18 steps); 5 published
  legacy SHA-256 hashes unchanged. Next flow step is Phase 6 craft rewriting of weak
  backdrops, not a pipeline change.
