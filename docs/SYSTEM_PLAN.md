# Lumen v2 — System Plan

Lumen began as the production pipeline for one short film, *The Last Light*. v2 turns it
into a film-agnostic system: a reusable framework (`lumen/`) plus self-contained project
kits (`projects/<slug>/`) that can differ in resolution, length, visual style, voice
engines, sound effects, music and delivery settings. The original film, its published
outputs and its research report are preserved unchanged; a second, independently built
film (*Signal*) proves the system is not tied to one film.

This document is the engineering plan for that system: architecture, extension contracts,
measured behaviour, and honest limits. Every quantitative claim below points to a JSON
file under `out/experiments/` or to a build report under `out/`.

> **Update 2026-12-23:** a Creative Production Layer (Creative Kit, built-in anime visual
> pack, adaptive score preset, `lumen new`/`lumen doctor`, demo *Afterglow*) was added
> after this plan was written. See §15 for the addendum; the full living documentation is
> `design_philosophy.md`, `contract.md`, `pipeline.md`, `plan.md`, `roadmap.md` and
> `report.md`.

---

## 1. What changed from v1

| Area | v1 (The Last Light) | v2 (Lumen) |
|---|---|---|
| Scope | One film hard-wired into `film/`, `src/`, `tools/` | Framework `lumen/` + project kits `projects/<slug>/` |
| Visuals | `src/film/render.js` + monolith `SHOTS` object | Visual packs (`{id, defs(), shots{}}`) composed by a registry |
| Voices | Flite only, 3 built-in character chains | Provider registry: **Flite**, **Piper**, **Kokoro-82M** (blends); project-owned chains/mix presets; content-addressed voice cache; ASR QA |
| Music / SFX | Fixed score and SFX in `src/audio/` | Project score packs (`build_score(tl, cfg)`) and SFX packs (`register(registry)`), impact routing configurable |
| Render | Static worker chunks → JPEG files → ffmpeg | Dynamic shared-queue scheduler over N Chrome workers; file sink **or** streaming IPC → ffmpeg stdin (image2pipe) |
| Studio | One bundle for one film | One UI bundle parameterised by injected `window.__LUMEN__`; generic `lumen serve` with Range support |
| Build | Scripts with ad-hoc flags | `lumen build <slug>` with per-stage content fingerprints, incremental skip, `--force` / `--no-cache` / `--force-voice` |
| QA | 36 legacy artifact checks | Generic `lumen check <slug>` across 6 sections (timeline, svg, voice, audio, delivery, build); legacy suite still passes |
| Projects | — | **the_last_light** (1920×1080, 78.5 s, legacy deliverables) and **signal** (1280×720, 30.5 s, neural voices) |

The legacy tree (`film/`, `src/`, `tools/`, `studio/`) still works through compatibility
shims and the original `out/` deliverables were not overwritten. The canonical sources
live in `lumen/` and `projects/`.

---

## 2. Goals and constraints

- **Code-only pictures for rendered films.** SVG built by pure JS functions (no DOM, no
  clock, no `Math.random`, no network); headless Chrome only rasterises.
- **Local-only voices.** No cloud TTS. Open-source/offline engines that run on the
  reference machine (8 logical CPUs, 3.3 GB RAM, no GPU): ffmpeg's built-in Flite, Piper
  VITS ONNX, Kokoro-82M ONNX. Neural weights are open-weight model files under `.tools/`
  (new projects only; the legacy film stays Flite and untouched).
- **No external image/audio assets** in rendered films: waveforms, artwork, score,
  ambience and SFX are all synthesised by code.
- **Extensible without editing core:** new visual packs, TTS providers, score/SFX packs,
  character chains and whole projects are data/modules picked up by manifests.
- **Evidence over assertion:** every limit or design choice that can be measured has a
  measurement in `out/experiments/`.
- **Backwards compatibility:** legacy CLI shims, legacy strict test suite, published
  `out/the_last_light.mp4`, `out/audio/`, stills, posters and SRT remain valid.

Non-goals: real-time editing, a timeline-authoring GUI, phoneme-exact forced alignment,
voice cloning, GPU/distributed rendering, cloud providers.

---

## 3. Architecture

```
lumen/                       film-agnostic framework
  cli.js, checks.js          CLI (`lumen …`), generic verification suite
  core/
    svg.js                   pure SVG helpers, seeded noise/RNG, easing, math
    timeline.js              screenplay → timeline (scenes, shots, cues, sfx, chapters, cast)
    registry.js              visual-pack registry (shots + defs + overlays)
    compose.js               renderFrame(t, tl, registry, opts) → SVG string; subtitles; style
    project.js               Node-side project loader (manifest → compiled state + paths)
    srt.js                   SRT export
    cache.js                 content fingerprints, build manifest, output validation
  audio/
    tts/                     provider registry: flite.py, piper.py, kokoro.py (+ worker), common.py
    voice.py                 TTS → chain (rubberband/ffmpeg/DSP) → WAV + envelope + timings + cache
    voices.py                voice catalogue / pull CLI helper
    scorepack.py             project score-pack loader
    sfxevents.py             SFX event registry (built-ins + project pack, impact routing)
    ambience.py              per-scene room/weather beds
    mixer.py                 voice stem, bus balance, dialogue-keyed ducking, premix
    master.py                two-pass EBU R128 loudnorm, loudness curve, waveform JSON
    build.py                 orchestrates stems → mix → master → reports
    dsp/                     synth.py, instruments.py, sfx.py, score.py (synthesis canon)
  render/
    engine.js                v2 scheduler + file/stream sinks + ffmpeg encode + stats
    worker.js                one headless-Chrome page per process, IPC frame server
    bundle.js                esbuild runtime/studio+project bundles
    runtime.js               browser runtime factory (shared by worker, stills, Studio)
    stills.js                poster/still renderer (single browser, 2×rAF settle)
  studio/
    build.js, server.js      per-project bundle + static server (`lumen serve`)
projects/<slug>/             project kit (owned by the film)
  project.mjs                manifest: slug, title, screenplay, packs, style, audio, delivery, checks
  screenplay.js              scenes/shots/cues/sfx/chapters/cast as data
  pack.js, art/              visual pack + pure SVG shot functions
  score.py                   score pack `build_score(tl, cfg)`
  sfx.py                     optional SFX pack `register(registry)`
bin/lumen                    CLI entry point (also `npm run lumen`)
studio/index.html, src/studio/main.js   single Studio UI, generalised via injected config
src/, film/, tools/, studio/studio.bundle.js   legacy film + shims (still functional)
experiments/                 one script per experiment; run_all.sh re-runs them all
out/                         published deliverables + evidence (`out/experiments/`, `out/signal/`)
.tools/                      pinned Python runtimes + local voice model files (not needed to read code)
```

### 3.1 Build pipeline

`lumen build <slug>` runs seven stages; each stage has a content fingerprint and is
skipped when the fingerprint matches the manifest and recorded outputs still exist:

```
compile → voice → audio → studio → srt → stills → render
```

- **compile** compiles `screenplay.js` into `<outDir>/timeline.base.json` (pure data).
- **voice** runs `python3 -m lumen.audio.voice` → provider synthesis → character chain →
  `<outDir>/audio/voice/*.wav`, `voice_manifest.json` (30 Hz envelopes, word timings),
  `voice_meta.json`, `voice_cache.json`.
- **audio** runs `python3 -m lumen.audio.build --no-voice` → score/ambience/SFX stems →
  mix + ducking → two-pass loudnorm → `<slug>_master.wav`, `audio_report.json`,
  `loudness_curve.json`, `waveform.json`, `sfx_schedule.json`.
- **studio** bundles runtime + project + Studio UI into `<outDir>/studio/`.
- **srt** writes `<slug>.srt` unless `delivery.srt === false`.
- **stills** renders poster plus the project's `delivery.stills` list (Chrome, PNG→JPEG).
- **render** runs the v2 engine (workers, file or streaming sink) → `<slug>.mp4` and
  `reports/render.json`, muxing the mastered audio unless `--no-mux`.

`lumen render <slug>` is the standalone render entry (optional `--from/--to/--scale/
--streaming/--workers/--out/--frames-dir/--stats`, plus `--project-out` to point at a
different project output tree). `lumen check <slug>` verifies a built output tree without
rendering.

### 3.2 Data flow at render time

```
project.mjs ──esbuild──► runtime bundle (project + packs + voice manifest + runtime.js)
                              │
worker browser page ──renderFrame(t)──► SVG string ──DOM insert + rAF──► CDP screenshot
      │  (IPC: frame index, JPEG/PNG buffer or file)
engine parent ── dynamic queue ──► workers 1..N
      └── file sink: frames/f_%06d.jpg ─► ffmpeg (libx264 CRF 15 slow, AAC 320k if mux)
      └── stream sink: ordered JPEG buffers ─► ffmpeg image2pipe stdin ─► MP4
```

The same browser runtime factory (`lumen/render/runtime.js`) powers the headless workers,
the still generator and Lumen Studio, so previews and renders share one composer.

---

## 4. Core runtime and composition

- **Screenplay → timeline** (`lumen/core/timeline.js`): validates and flattens scenes and
  shots, resolves cue start/end/subtitle wrapping, scene chapters, SFX and cast. Every
  film is just data; no shot kind is special to the compiler.
- **Visual pack registry** (`lumen/core/registry.js`): composes packs, rejects duplicate
  pack ids or shot kinds, caches joined `<defs>` markup, and exposes `shots` and
  `overlays`. Packs are plain objects usable in Node and the browser.
- **Composer** (`lumen/core/compose.js`): `renderFrame(t, tl, registry, opts) → SVG`.
  Timer/opacity logic lives in shot functions; the composer assembles global defs, the
  active shot, subtitles (styled from `project.style.subtitles`), vignette/fades. It
  resolves `style` defaults such that omitting `style` reproduces the v1 look
  byte-for-byte.
- **Determinism**: all randomness is seeded; there are no clocks or DOM reads in frame
  functions. During migration the XML composer was checked to emit byte-identical SVG to
  the v1 renderer for sampled frames, and the 48-frame render bench (§8.2) produced
  byte-identical JPEG frames, decoded video and MP4 bytes between the legacy renderer
  and the v2 engine. `out/experiments/determinism.json` shows 8/8 identical SVG hashes
  and PNG bytes across fresh Chrome processes (font caveat in `font_dependency.json`,
  unchanged from v1).

---

## 5. Projects

### 5.1 `the_last_light` — legacy reference project

- 1920×1080 @ 24 fps, 78.5 s, 1884 frames, 5 scenes / 7 shots, 14 cues, 26 SFX.
- Out dir `out/` so every legacy deliverable path is unchanged. Flite cast (`narrator`
  awb, `mira` slt, `pip` kal) with the v1 chains; built-in score and SFX; legacy
  `tools/test.js --strict` (36 checks) still passes.
- Legacy master `out/audio/the_last_light_master.wav` SHA-256 is
  `4f936e285d50117d…` (the v1 cached-stem build). A v2 CLI rebuild into a scratch tree
  (`experiments/exp_legacy_parity.py` → `out/experiments/legacy_parity.json`) reproduced
  the SRT, poster PNG/JPG and 11/11 stills byte-for-byte, all 14/14 legacy voice WAVs
  byte-for-byte, `voice_manifest.json` equal except `generatedBy`, and
  `timeline.base.json` equal except two extra `meta` fields (`title`, `logline`). The
  fresh v2 master SHA-256 is `885fde0b57921f7c…`; it differs from the published legacy
  master by ±1 LSB on 2.374 % of samples (premaster 2.681 %), the same float32-cache vs
  float64-fresh rounding signature as v1 research limit L9. Audio metrics are identical
  (I −15.9 LUFS, LRA 6.3, TP −1.5 dBFS, mean dialogue SNR +9.2 dB, premix peak 0.94);
  `waveform.json` and `loudness_curve.json` are raw-equal, `sfx_schedule.json` and
  `audio_report.json` are semantically equal after removing timing fields. The published
  MP4 (`85c67aa3…`) was not touched.

### 5.2 `signal` — second proof project

- 1280×720 @ 24 fps, 30.5 s, 732 frames, 4 scenes / 4 shots: *Relay Station Nine*
  (`radioRoom`, 8.5 s) → *Carrier Wave* (`carrierScope`, 7 s) → *The Answer*
  (`antennaField`, 8 s) → *Signal Received* (`dawnDish`, 7 s).
- Own visual pack `signal@1.0.0` (`projects/signal/pack.js`, ~1,860 lines of pure-SVG art
  across `art/`), defining 4 shot kinds and its own clip paths, gradients, filters and
  character helpers.
- Cast: `operator` — Kokoro `af_heart:0.78,bf_emma:0.22` (a linear voice-embedding
  blend), chain `operator`; `distant` — Piper `en_US-ryan-high` through a radio band-pass
  chain (300–3100 Hz, 0.98 pitch, reverb 0.2); `narrator` — Piper `en_US-lessac-high`
  (0.94 pitch, 0.96 tempo, reverb 0.28). 7 cues, 12.99 s of cue audio (12.42 s of speech).
- Own SFX pack (`projects/signal/sfx.py`): 9 custom types (`radio_static`,
  `radio_sweep`, `radio_lock`, `signal_pulse`, `signal_hit`, `dawn_swell`, `relay_beep`,
  `distant_thunder`, `soft_chime`); 18 events total (station 4, carrier 5, field 5,
  dawn 4). `signal_hit` is deliberately **not** marked impact so its tail ducks under
  dialogue; only title/ignition-style events bypass ducking.
- Own procedural score (`projects/signal/score.py`), 80 bpm, E minor → G major dawn
  bloom at 28.15 s, scene marks read from the compiled timeline.
- Measured audio (`out/signal/audio/audio_report.json`): two-pass loudnorm → final
  EBU R128 **−16.0 LUFS**, LRA 5.7, true peak −1.8 dBFS (premix peak 0.94); mean
  dialogue SNR **+8.6 dB** (min 7.6, max 10.1 across 7 cues; per cue 9.1, 7.6, 8.2, 8.2,
  8.1, 8.7, 10.1 — the 6th cue was +3.3 dB before unmarking `signal_hit` as impact and
  retiming it); mean music ducking per scene −1.78 / −4.00 / −4.61 / −3.92 dB.
- Measured delivery (`out/signal/`): `signal.mp4` 15,232,282 B, H.264 High 1280×720
  24 fps, 732 frames, 30.5 s + AAC 320 kbps stereo 48 kHz; render 107.65 s wall (capture
  80.55 s, 9.09 fps effective, 2 workers, file sink, dynamic queue; 366/366 frames per
  worker, avg 214.4/214.5 ms, p50 139.7/142.2 ms, p95 510.7/511.8 ms); poster PNG
  671,882 B / JPG 118,420 B at 29.15 s without subtitles; 8 stills; SRT 490 B (7 cues);
  Studio bundle 183,113 B.
- Verification: `lumen check signal --strict` → 44 passed, 0 failed, 0 skipped. ASR QA
  on all 7 final voice stems after DSP/chains: **0.0 % WER (7/7 exact, 40 words)** —
  including the deliberately band-limited radio voice.
- Studio QA (Playwright): title "Lumen Studio — Signal", header "Signal — Relay Station
  Nine", duration 30.5, 1280×720, audio readyState 4, 4 chapters, shotInfo "Relay
  Station Nine · s_radio_room", 2415 waveform peaks, 0 console/page errors; `/media/
  poster.jpg` 200, `/audio/signal_master.wav` Range 206, `/favicon.ico` 204.

### 5.3 Adding a project

Create `projects/<slug>/project.mjs` exporting `{slug, title, screenplay, packs, style,
audio, delivery, checks}` plus its `screenplay.js`, `pack.js`/`art/`, optional `score.py`
and `sfx.py`. Register packs in `packs`; point `audio.score.pack` / `audio.sfx.pack` at
project-relative Python files; choose `audio.voice.chains` / `mixPresets`; set `outDir`
(default `out/<slug>`). No file under `lumen/` needs editing. `lumen projects` lists all
discovered projects; `lumen build <slug>` builds one.

---

## 6. Voice and TTS subsystem

### 6.1 Provider contract and installed engines

A provider is an object registered in `lumen/audio/tts/__init__.py`:

```
name, VERSION, word_alignment
synthesize(text, spec, out_path, sr=48000, ctx=…, workdir=…, tag=…) -> dict
voices(ctx) -> list[dict]      # catalogue entries
pull(ctx, voice) -> path       # optional model fetch
```

`normalize_voice_spec()` accepts `voice: 'slt'` (Flite shorthand),
`voice: {provider, voice, ...}` or `provider + voice` shorthand. The pipeline never
imports an engine directly: `voice.py` calls `get_provider(spec).synthesize(...)`.

| Provider | Engine / runtime | Installed voices | Resolved sample rate | Licence | Alignment |
|---|---|---|---|---|---|
| **flite** | ffmpeg built-in `flite` lavfi source (no extra package) | 5 (awb, rms, slt, kal, kal16), en-GB/en-US | 16 kHz | Flite (BSD-like, CMU) | per-word synthesis (true word boundaries) |
| **piper** | `piper-tts 1.9.2` in `.tools/py314` (Python 3.14 venv), ONNX VITS; catalogue 189 voices / 63 languages | 3 installed: `en_US-ryan-high` (115.2 MB, SHA-256 `b3990d76…`), `en_US-lessac-high` (108.6 MB, `4cabf7c3…`), `en_US-libritts_r-medium` (74.9 MB, 904 speakers, `10bb85e0…`) | 22.05 kHz | **GPL-3.0-or-later** (`piper1-gpl`; optional local subprocess only — ADR-011); per-voice datasets vary (MODEL_CARD) | syllable heuristic |
| **kokoro** | `kokoro-onnx 0.6.1` in `.tools/py310` (Python 3.10 venv), 82M parameters | 54 voices / 8 languages bundled in `voices-v1.0.bin`; any linear blend `a:0.78,b:0.22` supported | 24 kHz | Apache-2.0 (model, voices, package) | syllable heuristic |

Kokoro model files: `kokoro-v1.0.onnx` 310.4 MB (SHA-256 `beb0d184…`) and
`voices-v1.0.bin` 26.9 MB (`bca610b8…`). ASR QA engine: `faster-whisper 1.2.1`
(CTranslate2 int8, CPU) with Whisper `base.en` cached under `.tools/voices/whisper`
(MIT). All engines run offline after model download; downloads are disabled in
experiments (`HF_HUB_OFFLINE=1`) and can be refused via `runtime_ctx({allowDownload:false})`.
Heavier or cloning models were rejected for the reference machine (GPU/RAM/licensing).

### 6.2 Voice chains and cache

- **Chains** are pure data: `pitch`/`tempo` (rubberband, formant preserved/shifted),
  ffmpeg filter strings (highpass/EQ/compressor/limiter), optional Python DSP module
  names (`robotize`). Built-ins `narrator`, `mira`, `pip` reproduce the legacy cast;
  projects can define chains and `mixPresets` (voice-stem EQ and reverb IR) in
  `audio.voice.chains` / `audio.voice.mixPresets`.
- **Word/viseme timing**: Flite synthesises each word separately (`alignment:
  'synthesize-words'`) for real word boundaries; neural providers use a syllable-timing
  heuristic (`alignment: 'heuristic'`, configurable `alignment: 'auto'`). Every cue
  carries a 30 Hz RMS envelope; v1 research measured envelope-to-WAV correlation
  0.957–0.986, so lip/mouth movement is envelope-accurate while neural word boundaries
  are approximate.
- **Content-addressed cue cache**: neural providers are stochastic, so `voice.py` keys
  each processed cue by SHA-256 of (text, normalised provider spec incl. voice/params,
  resolved character chain, tempo, trim version). The key and provider metadata live in
  `audio/voice_cache.json`; when the key matches, the existing processed
  `audio/voice/<cue>.wav` is reused bit-for-bit. `--force` / `--force-voice`
  re-synthesises and overwrites takes; `--no-cache` bypasses stage fingerprints but still
  reuses the cue cache; `--only c01,c02` re-synthesises selected cues while preserving
  the other manifest entries.
- Neural providers are called through persistent worker processes (Kokoro keeps the model
  loaded across cues), so the per-take cold-start costs below overstate real batch costs.

### 6.3 Objective bake-off (`out/experiments/voice_bakeoff.json`)

Script: `experiments/exp_voice_bakeoff.py` (run with system `python3`; provider
subprocesses dispatched through the real pipeline). 12 voices × 2 fresh-process takes on
one 14-word narration line (*"On the edge of the world, where storms never sleep, one
lighthouse kept watch."*), plus Piper with noise pinned to zero, plus every processed
voice stem of both films. ASR: faster-whisper `base.en` int8, greedy beam 5, `vad_filter=
false`; WER after lower-casing, punctuation/apostrophe stripping and digit→word
normalisation. Peak RSS from GNU `time` for the fresh synthesis subprocess.

**Raw synthesis (take A per voice; full detail in JSON):**

| Provider | Voices | Mean WER take A / B | Best–worst WER | Mean wall (s) | Mean RTF | Mean peak RSS (MB) | F0 median mean (range), Hz | F0 IQR mean, Hz | Spectral centroid mean, Hz | Byte-deterministic voices | Word alignment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Flite | 5 | 0.1286 / 0.1286 | 0.000–0.2857 | 1.190 | 0.241 | 98.4 | 117.0 (95.0–166.2) | 10–19 | 490 | **5/5** | per-word synthesis |
| Piper | 3 | 0.0000 / 0.0476 | 0.000–0.1429 | 4.261 | 0.961 | 266.3 | 171.6 (139.8–191.1) | 48–77 | 594 | **0/3** | heuristic |
| Kokoro-82M | 4 (incl. Signal blend) | 0.0000 / 0.0000 | 0.000 | 7.661 | 1.604 | 517.6 | 165.5 (120.5–201.7) | 36–54 | 563 | **0/4** | heuristic |

- Flite's WER is stable across takes because it is deterministic; its errors are
  intelligibility errors, not sampling noise (`slt`: *"one light house get watched"*,
  4/14 = 28.6 %; `awb`: *"lighthouse can't watch"*, 1/14; `rms` 0 %). Its F0 IQR is
  10–19 Hz — flat, robotic prosody.
- With default sampling Piper is **not** byte-deterministic (`0/3`); one lessac take was
  recognised as *"one late house kept watch"* (2/14 = 14.3 %), while take A was exact.
  Voice output variation across stochastic takes is real.
- Kokoro is exact on both takes for all four voices (8/8) and costs the most CPU/RAM in
  cold-start mode; its two takes are still stochastic (waveform correlation 0.9925–0.9973,
  max sample difference 0.071–0.199, 86–90 % of samples differ by >1e-6), which is why
  the cache exists.
- **Pinned Piper determinism**: `en_US-lessac-high` with `noiseScale: 0,
  noiseWScale: 0` produced byte-identical takes in two fresh processes (SHA-256
  `ffe3c291…` both; 4.214 s each; RTF 1.06; RSS 271 MB; WER 0/0) whereas default
  params produced different durations (4.493 vs 4.458 s) and hashes. Pinning noise is a
  cheap byte-determinism option at the cost of sampling expressiveness.
- F0 dispersion (IQR) is 2.5–7× larger for Piper/Kokoro than Flite, and words-per-minute
  spans 170–204 vs Flite's 174–192 — a measurable, if partial, proxy for prosodic
  naturalness. (No listening test was performed; see limits.)

**Processed stems (the actual films, after character chains and mix presets):**

| Film | Cues / words | Aggregate WER | Exact cues | Speakers (WER) | Notes |
|---|---|---|---|---|---|
| The Last Light | 14 / 109 | **8.26 %** (7 sub, 2 del, 0 ins) | 8/14 | narrator awb 0.0 % (25 w), mira slt 10.2 % (49 w), pip kal 11.4 % (35 w) | Flite + legacy chains; errors concentrate in short shouts (*"Whoa." → "Will"*, *"Warning: wind speed is, whoa!" → "Morning when speed is low"*) |
| Signal | 7 / 40 | **0.0 %** (0/0/0) | 7/7 | operator Kokoro 0.0 % (18 w), distant Piper 0.0 % (16 w), narrator Piper 0.0 % (6 w) | Includes the 300–3100 Hz band-limited radio chain; digits normalised ("9"→nine, "30"→thirty) |

ASR run facts: model load 0.89 s; 47 files / 172.9 s audio transcribed in 72.0 s
(mean 1.50 s per file); total bake-off 187.5 s on the 8-vCPU / 3.3 GB host. Caveats:
single 14-word sentence per voice makes WER coarse (one error = 7.1 %); Whisper `base.en`
itself makes occasional errors on short or odd lines; ASR WER is an intelligibility proxy,
not a listening test.

### 6.4 Limits of the voice subsystem

- No forced phoneme alignment: neural word boundaries are heuristic; use the 30 Hz
  envelope for mouth movement. For exact word timing, Flite's per-word path remains the
  only exact option.
- Neural models are stochastic: byte-identical rebuilds require the content cache (or
  Piper pinned noise). Fresh voice builds across machines/ONNX runtimes may differ.
- Kokoro cold-start cost is ~7.1–8.6 s wall and ~510–526 MB RSS per fresh
  process/take on this host (RTF 1.53–1.64); the persistent worker amortises model load
  (Signal's 7 cues: 15.83 s summed `synth_seconds` in `voice_meta.json` for 12.42 s of
  speech / 12.99 s of cue audio).
- Only 3 Piper voices / 54 Kokoro voices (one blended) were evaluated by WER; the full
  catalogues (189 / 54) were not tested. Other languages are untested.
- No voice cloning/emotion control; Kokoro blends interpolate voice embeddings (Signal
  uses `af_heart:0.78,bf_emma:0.22`) and are not validated beyond the provider accepting
  the expression and producing audio.
- The per-cue cache key covers text, spec, chain and tempo but not model bytes; a swapped
  voice model must be re-synthesised with `--force-voice` (the stage fingerprint does
  cover model files and will trigger the voice stage).
- Model licences: Kokoro Apache-2.0; Whisper/faster-whisper MIT; **Piper code is
  GPL-3.0-or-later** (corrected 2026-12-23 from installed package metadata; kept as an
  optional local subprocess in `.tools/py314`, never linked into core — see `report.md`
  ADR-011) but individual voice datasets carry their own terms (MODEL_CARD per voice).

### 6.5 Adding a TTS provider

Implement an object with the contract in 6.1 (e.g. wrap another ONNX engine in a venv
under `.tools/`), add it to `PROVIDERS` in `lumen/audio/tts/__init__.py`, and reference it
as `{provider: 'myengine', voice: '…'}` in a project cast. `voice.py` will dispatch,
cache, chain-process and align it (add a heuristic alignment strategy if its rate differs
from the default syllable model).

---

## 7. Audio pipeline

`python3 -m lumen.audio.build` builds the soundtrack in stages:

1. **voice stem** (`mixer.build_voice_stem`): dry cue WAVs placed on the timeline with
   per-character high-pass/shelves, gain and synthetic reverb IR (`make_ir` +
   convolution); cached as float64 `stems/cache_voice.npy`.
2. **music stem**: project score pack `build_score(tl, cfg)`; cached.
3. **ambience stem**: per-scene weather/room beds with crossfades, target levels from
   `audio.ambienceTargets`; cached.
4. **SFX stem** (`sfxevents.build_sfx_stem`): every compiled `sfx` event rendered by the
   registry; **impact** events (title/ignition booms or project-configured) go to a
   separate `sfx_impacts` stem that bypasses ducking, while normal SFX duck with the bed.
5. **mix** (`mixer.mix_stems`): bus RMS targets/caps/floors, then dialogue-keyed
   auto-ducking — a dialogue-activity mask (30 Hz-ish smoothed, pre-roll/smooth/window
   parameters) attenuates music/ambience/SFX under speech, with per-scene curves.
6. **master** (`master.master_ffmpeg`): two-pass EBU R128 `loudnorm` with project targets
   (`targets.lufs/tp/lra`), writes 24-bit 48 kHz stereo `<slug>_master.wav` and
   `premaster.wav`, then measures final integrated loudness/LRA/true peak and a
   loudness curve + waveform JSON for the Studio.
7. **report**: `audio_report.json` with per-scene bus levels, per-cue dialogue SNR
   (voice RMS vs bed RMS), SFX schedule (`peak`, `rms`, generation time) and build time.

**Determinism and caching.** The legacy v1 experiment
(`out/experiments/audio_determinism.json`) showed that the float32 stem cache shifted
the 24-bit mix/master by ±1 LSB on 2.37 % of samples versus fresh stems. V2 stores
stems as float64 `.npy` files (`audio/stems/cache_*.npy`). The v2 experiment
(`experiments/exp_audio_determinism_v2.py` → `out/experiments/audio_determinism_v2.json`)
rebuilds Signal's soundtrack three times in scratch copies of its built voice stems:
fresh (no stem cache), `--use-cache`, then `--use-cache` again. Results:

- **Fresh vs cached (and cached vs cached)**: 24/26 files under `audio/` are
  byte-identical — 14/14 WAVs (premaster, master, standalone stems, voice stems), 5/5
  float64 cache `.npy` files, `voice_manifest.json`, `voice_meta.json`,
  `voice_cache.json`, `waveform.json`, `loudness_curve.json`. The only non-identical
  files are `audio_report.json` and `sfx_schedule.json`, which differ solely in timing
  fields (`build_seconds`, `gen_s`) and are semantically equal.
- **Sample level**: 0 of 2,928,000 samples differ in `premaster.wav`, `signal_master.wav`
  and `stems/voice.wav` (max 0 LSB), fresh vs cached and cached vs cached.
- **Published match**: the fresh v2 Signal master SHA-256 is `7ebc27c5910433f1…`,
  identical to `out/signal/audio/signal_master.wav` (and to both cached rebuilds).
- **Cost**: CLI wall time was 34.96 s fresh vs 34.21 s / 33.64 s cached; the stem cache
  saves only ~0.7–1.3 s here because mixing, two-pass loudnorm and measurement dominate.
  The CLI `audio` stage therefore runs fresh stems when invalidated; `--use-cache` is a
  manual builder option.

The published legacy master (`out/audio/the_last_light_master.wav`, v1 cached-stem
path) is `4f936e285d50117d…`, whereas a fresh v2 rebuild is `885fde0b57921f7c…`
(±1 LSB on 2.374 % of master samples; §5.1 and `out/experiments/legacy_parity.json`).
This is the same cache-path rounding effect as v1 L9, now isolated to the old v1 build:
the v2 builder is byte-deterministic across fresh and float64-cached stems on the same
inputs and host.

**Project extension.** A score pack is any Python module exposing
`build_score(tl, cfg) -> Track | ndarray(2, n)` (a one-arg `build_score(dur)` is also
accepted). An SFX pack exposes `register(registry)` with
`registry.add(type, fn, gain=1.0, impact=False)`; builder signature is
`fn(sfx, ev, i, seed, dur) -> ndarray`. Registered types can override built-ins and are
resolved per project via `audio.sfx.pack`; `audio.impacts` / `sfx.impacts` lists set
impact routing.

**Impact-routing lesson (Signal).** Marking `signal_hit` as an impact let its tail ignore
ducking and pushed the dialogue SNR at cue c06 to +3.3 dB; removing the impact flag and
moving the cue to 2.3 s raised it to +8.7 dB (mean dialogue SNR +8.6 dB). Impact routing
is therefore per-project data, not a fixed rule.

**Legacy film measurements** (`out/experiments/tts_voices.json`,
`ducking.json`, `av_sync.json`): 14 cues, master −15.9 LUFS / LRA 6.3 / TP −1.5 dBFS,
mean dialogue SNR +9.2 dB (7.6–10.5), 26 SFX; before ducking dialogue sat +1.38 dB above
the bed, after +9.28 dB; cut frames land on exact times, ignition boom onset +18 ms after
41.0 s.

---

## 8. Render engine v2

### 8.1 Design

- **Scheduler** (`lumen/render/engine.js`): shared dynamic queue. Workers are spawned
  per project via `lumen/render/worker.js` (each builds the runtime bundle and opens one
  headless-Chrome page), signal `ready`, and pull the next frame index only when idle.
  No static chunking, so workers finish together even when shot costs vary.
- **Sinks**:
  - `file` — workers write `frames/f_%06d.jpg|png`, then ffmpeg reads the sequence
    exactly like the legacy renderer (`-framerate -start_number -i`); frames remain on
    disk for inspection and `--clean` can remove them.
  - `stream` — workers send JPEG/PNG buffers over IPC; the parent reorders by frame
    index into a bounded in-flight window and writes to a single ffmpeg child
    (`-f image2pipe -c:v mjpeg|png -framerate … -i -`), skipping frame files entirely.
    If muxed streaming is requested for a slice that does not start at 0 s, the engine
    falls back to file frames (audio seeking would be ambiguous).
- **Encoding**: identical libx264 settings to v1 (`slow`, CRF 15, High profile, yuv420p,
  BT.709 tags, GOP `2×fps`, B-frames 2, `+faststart`), optional AAC 320 kbps 48 kHz
  stereo mux with `-shortest`.
- **Stats**: `reports/render.json` (and `render_final.json` for full-range) records
  scheduler, sink, frames, workers, per-worker frames/avg/p50/p95 ms, capture seconds,
  effective fps, ffprobe and encode config.

### 8.2 Measured comparison (`out/experiments/render_v2_bench.json`)

Script: `experiments/exp_render_v2_bench.mjs`. Slice: **8.5–10.5 s (48 frames)** of
*The Last Light* at 1920×1080, JPEG q95, subtitles off, video only — it straddles the
`stormWide → lampRoomTalk` cut (12 cheaper + 36 moderate frames) to expose static-chunk
tail imbalance. Conditions: legacy `tools/render.js` (static chunks, file sink),
`lumen render the_last_light` v2 with file sink, and v2 with streaming sink, each at
1, 2, 3 workers; plus one repeat of v2-file 2w. All runs executed sequentially on the
same 8-vCPU / 3.3 GB host, each as a fresh CLI process; wall time includes Node start,
per-worker esbuild bundle, Chrome launch, capture and encode.

| Engine / sink | Workers | Frames/worker | Wall (s) | Capture (s)* | Total eff. fps | Capture eff. fps* | Frames disk (MB) |
|---|---|---|---|---|---|---|---|
| legacy file | 1 | [48] | 21.58 | 16.95 | 2.22 | 2.83 | 11.53 |
| legacy file | 2 | [24, 24] | 17.59 | 12.66 | 2.73 | 3.79 | 11.53 |
| legacy file | 3 | [16, 16, 16] | 15.92 | 11.32 | 3.01 | 4.24 | 11.53 |
| v2 file | 1 | [48] | 20.41 | 15.73 | 2.35 | 3.05 | 11.53 |
| v2 file | 2 | [24, 24] | 15.76 | 11.04 | 3.05 | 4.35 | 11.53 |
| v2 file | 3 | [16, 16, 16] | 15.07 | 9.80 | 3.19 | 4.90 | 11.53 |
| v2 stream | 1 | [48] | 21.62 | 20.65 | 2.22 | 2.32 | 0 |
| v2 stream | 2 | [25, 23] | 15.87 | 14.85 | 3.02 | 3.23 | 0 |
| v2 stream | 3 | [16, 16, 16] | 16.46 | 15.29 | 2.92 | 3.14 | 0 |
| v2 file (repeat) | 2 | [24, 24] | 18.49 | 13.03 | 2.60 | 3.68 | 11.53 |

\* For file sink, engine capture excludes the final ffmpeg encode (4.6–5.3 s of
non-capture wall); for the streaming sink, capture includes the encode because frames
flow into ffmpeg while Chrome is working. **Compare sinks by total wall / total effective
fps**, and compare legacy vs v2-file by both wall and capture.

- **Equivalence: all 12 runs produced identical pictures.** Every run's decoded video
  hash (SHA-256 of `ffmpeg -f framemd5` over all 48 frames) is
  `ea8806b503be36de…`, and every MP4 has the same SHA-256
  `914b103eb84cb901…` and size 1,647,935 B. All file-sink runs wrote the same 48 JPEG
  hashes (`605cfb69a6886364…`, 11.53 MB). Legacy vs v2-file at 2 workers and the v2
  2-worker repeat are identical in frames, decoded video and MP4 bytes.
- **Dynamic queue vs static chunks.** At 2 workers v2-file reduced wall 17.59 → 15.76 s
  (1.12×) and capture 12.66 → 11.04 s (−12.8 %); at 3 workers wall 15.92 → 15.07 s
  (1.06×), capture 11.32 → 9.80 s (−13.4 %). Static splitting balanced frame *counts*
  ([24, 24]; [16, 16, 16]) but not frame *cost*: legacy per-worker mean ms/frame was
  343.3 vs 453.6 at 2 workers and 388.9 / 560.7 / 559.4 at 3 workers, while the dynamic
  queue balanced mean cost (378.7 vs 378.5; 483 / 478.5 / 474.3).
- **Scaling is sublinear on this host.** Total effective fps went 2.22 → 2.73 → 3.01
  (legacy, 1.23× / 1.36× over 1 worker) and 2.35 → 3.05 → 3.19 (v2-file, 1.30× / 1.36×);
  v1 `worker_scaling.json` already measured a regression at 4 workers.
- **Streaming trades disk for CPU contention, not wall time.** It wrote zero frame files
  (0 MB vs 11.53 MB per run) and was equal to v2-file at 2 workers (15.87 vs 15.76 s)
  but slower at 3 workers (16.46 vs 15.07 s), consistent with x264 competing for the
  same cores. Its clear measured benefit is disk elimination, not speed.
- **Run-to-run noise is real.** The v2-file 2-worker repeat took 18.49 s vs 15.76 s
  (+17 %) while producing byte-identical output, so 48-frame single-run wall differences
  below ~1–2 s should not be over-interpreted; the scheduler claim rests on capture
  time and per-worker cost balance as well as wall time. Each condition was run once
  plus that one repeat (no medians).

### 8.3 Reference full-film runs

- *The Last Light* (legacy renderer, 1920×1080, subtitles on): 1884 frames, 2 workers,
  capture 450.25 s = 4.18 fps effective capture; full render including encode reported
  in v1 research as ≈596 s (`out/reports/render_final.json`).
- *Signal* (v2 engine, 1280×720, subtitles on, file sink, mux): 732 frames, 2 workers,
  capture 80.55 s = 9.09 fps effective, 107.65 s total wall = 6.80 fps total
  (`out/signal/reports/render.json`), 15.2 MB MP4. The full-film rates differ from *The
  Last Light*'s 4.18 fps capture, but that comparison is not controlled (different
  artwork, shot mix and subtitles); the controlled 1080p slice is §8.2.

### 8.4 Limits of the renderer

- **Rasterisation and capture dominate**: `render_bench.json` measured 85–95 % of frame
  time in Chrome capture (SVG generation is 4–18 ms vs 135–568 ms capture for 1080p
  shots), so scheduler improvements only recover tail/idle time, not per-frame cost.
- **Sublinear scaling**: on 8 vCPUs / 3.3 GB RAM the legacy worker-scaling experiment
  (`worker_scaling.json`, skyReveal 48 frames) gave 1.94 / 2.60 / 2.90 / 2.60 fps for
  1–4 workers (4 workers regresses); the v2 bench measured sublinear scaling up to 3
  workers (1.36× total fps over 1 worker) and did not test 4 workers. Absolute timings
  drift run to run: the repeat of v2-file 2w took 18.49 s vs 15.76 s (+17 %) for
  byte-identical output, and the bench records one run per condition (plus that repeat)
  rather than a median of repetitions.
- **Streaming** saves disk (0 MB frame files vs 11.53 MB per 48-frame slice) rather than
  wall time — it was equal at 2 workers and slower at 3 workers on the slice — memory
  holds up to `max(2N, N+6)` in-flight frames, and streaming cannot mux audio on a
  non-zero-start slice (the engine falls back to file frames there).
- No distributed/multi-machine rendering, no GPU encoding path; stills/poster use a
  separate single-browser path, not the video worker pool.
- Determinism is proven on this machine/Chrome/ffmpeg for JPEG frame content and encoded
  output; different Chrome or font installs can change text pixels (`font_dependency.json`).

---

## 9. Lumen Studio v2

- One UI (`studio/index.html` + `src/studio/main.js`) serves every project. The bundle
  injects `window.__LUMEN__` = `{slug, title, logline, audioBase, masterFile, studio,
  shotTitles, delivery}`; the UI reads it lazily at boot (boot deferred a microtask so
  esbuild's hoisted import initialisation cannot observe it early). Legacy mode (no
  injected config, e.g. the old `tools/serve.js`) keeps the original defaults and
  `window.__LUMEN_INIT__`.
- Features preserved from v1: frame previewer with timeline scrubber, scene/chapter
  chips, shot info, voice/subtitle toggles, subtitle inspector, waveform + loudness
  view, PNG/SVG frame export, deep links (`?t=13.2&subs=0`).
- `lumen serve <slug> [--out DIR] [--port] [--host] [--no-build]` (re)builds the bundle
  if needed, serves `/studio/*` from `outDir/studio`, `/audio/*` from `outDir/audio`,
  `/media/*` from `outDir` (poster/stills/MP4), answers `/favicon.ico` 204, and supports
  HTTP Range for audio/video seeking (`lumen/studio/server.js`).
- Verified with Playwright on both projects (legacy defaults and Signal's injected
  config) with 0 console/page errors; Signal QA details are in §5.2.

Limits: Studio is a viewer/inspector/exporter, not a timeline editor or live compositor;
heavy 1080p shots are not real-time; it requires a locally running Node server for
`/media` and `/audio` routes.

---

## 10. Build cache, CLI and checks

### 10.1 Stage fingerprints

`lumen build` stores `<outDir>/build_manifest.json` (version 1) with per-stage records
`{fingerprint, at, outputs[{path, bytes, sha256?}], seconds}`. A stage is skipped iff its
fingerprint matches **and** every recorded output still exists with the same byte size.
Fingerprints (`lumen/cli.js`) are SHA-256 over declarative specs:

| Stage | Fingerprint content |
|---|---|
| compile | JSON `{fpVersion:2}` + trees `[projectDir, lumen/core, src/art, src/film]` (+ project `fingerprint.compile/extra`) |
| voice | compile fp, ffmpeg version, JSON `{slug, voice config, tts config, cast provider:voice list, needed Piper voices, needKokoro}`, files `lumen/audio/voice.py` + needed Piper `.onnx`/`.onnx.json` + Kokoro model/voices files, tree `lumen/audio/tts` |
| audio | compile fp, voice fp, ffmpeg version, JSON `{slug, audio config}`, `timeline.base.json`, `voice_manifest.json`, trees `[projectDir, lumen/audio]` |
| studio | compile fp, voice fp, JSON `{slug,title,logline,delivery,studio,style}`, `voice_manifest.json`, render runtime/bundle, `studio/index.html`, `src/studio/main.js`, trees `[projectDir, lumen/studio]` |
| srt | compile fp, voice fp, `timeline.base.json`, `voice_manifest.json`, `lumen/core/srt.js` |
| stills | compile fp, voice fp, JSON `{style, delivery}`, `voice_manifest.json`, `stills.js`, `compose.js`, `svg.js`, tree `projectDir` |
| render | compile/voice/audio fps, ffmpeg & Chrome versions, JSON `{fps,scale,format,quality,subtitles,crf,preset,mux}`, `voice_manifest.json`, trees `[lumen/render, lumen/core]` |

Files ≤8 MB are content-hashed; larger files (ONNX models) use a `size:mtime` stamp
(overridable with `{content:true}`). Trees skip `node_modules`, VCS dirs, `__pycache__`
and `.pyc`.

**Flags:** `--force` bypasses stage cache *and* re-synthesises voices; `--no-cache`
bypasses stage cache but reuses cached voice takes; `--force-voice` re-synthesises voices
only; `--only stage,stage,…` / `--skip-<stage>` select stages.

**Measured:** `experiments/exp_legacy_parity.py` (`out/experiments/legacy_parity.json`)
ran `lumen build the_last_light --out <scratch> --skip-render` fresh in 98.92 s (voice
14.85 s, audio 66.64 s, studio 0.26 s, stills 15.74 s) and again with everything cached
in 1.08 s: all stages were skipped and the recorded outputs stayed byte-identical. The
fresh rebuild reproduced SRT/poster/11 stills and 14/14 legacy voice WAVs byte-for-byte;
`timeline.base.json` differed only in `meta.title/logline`, `voice_manifest.json` only in
`generatedBy`, and master/premaster differed from the published v1 cached-stem build by
±1 LSB on 2.374 %/2.681 % of samples with identical metrics (§5.1). Render-engine
equivalence is measured on the 48-frame slice in §8.2. *Signal*'s manifest records all
seven stages with fingerprints; an earlier `--only studio,srt,stills` run on a copy
completed in 7.7 s (studio 0.06 s, srt 0 s, stills 7.39 s).

### 10.2 CLI summary

```
lumen projects [--json]
lumen build <slug> [--out DIR] [--workers N] [--streaming] [--force|--no-cache]
                   [--force-voice] [--only a,b,c | --skip-<stage>] [--no-mux] [--strict-check]
lumen render <slug> [--out FILE] [--from T] [--to T] [--scale S] [--workers N]
                    [--streaming] [--no-mux] [--no-subs] [--crf N] [--preset NAME]
                    [--format jpeg|png] [--quality N] [--project-out DIR] [--stats FILE]
lumen voice <slug> [--out DIR] [--force] [--only c01,c02]
lumen audio <slug> [--out DIR] [--use-cache] [--force-voice]
lumen stills <slug> [t…] [--out DIR] [--scale S] [--nosubs] [--name PREFIX] [--dir DIR]
lumen serve <slug> [--out DIR] [--port 4321] [--host 127.0.0.1] [--no-build]
lumen check <slug> [--strict] [--only timeline,svg,voice,audio,delivery,build] [--out DIR]
lumen voices [providers|list|pull …] [--provider P] [--lang L] [--installed] [--json]
```

`lumen check` derives every check from the loaded project (manifest `checks.expect`,
`delivery`, audio report, build manifest) — nothing is film-specific. Sections:
1. **timeline** (duration, resolution, frame count, scenes/shots, cue/SFX counts, shot
   kinds implemented by packs, contiguity, cue/subtitle completeness, voice manifest
   timings, envelope presence, no shot overruns);
2. **svg** (global defs build, `shotAt` resolves boundaries, every shot renders valid
   SVG at its resolution, frame determinism, no raster/foreignObject/external resources,
   subtitles on/off difference inside cues and identity outside);
3. **voice** (manifest coverage, WAV headers, word/viseme timing, envelope/SNR proxies);
4. **audio** (master format/length, loudness targets, clipping, dialogue SNR,
   ducking, SFX schedule matches compiled events, waveform/loudness JSON);
5. **delivery** (SRT matches compiler output, poster/stills exist, MP4 codec/resolution/
   frame count/length/audio stream/size);
6. **build** (build manifest fingerprints and unchanged outputs; `--strict` also
   requires `docs/SYSTEM_PLAN.md` and `out/experiments/voice_bakeoff.json`).

`lumen check signal --strict` → 44 passed, 0 failed, 0 skipped. The legacy suite
`node tools/test.js --strict` remains 36/36. On the published legacy tree
`lumen check the_last_light` reports 39 passed, 0 failed, 3 skipped (no
`build_manifest.json` for `out/`); a scratch build checked with
`--only timeline,svg,voice,audio,build --strict` reports 34 passed, 0 failed, 0 skipped
(its render stage was skipped).

---

## 11. Extension contracts (quick reference)

| Extension | Where | Contract |
|---|---|---|
| Visual pack | `projects/<slug>/pack.js` (+ `art/*.js`), listed in `project.mjs.packs` | `{id, version?, defs?: () => string, shots: {kind: (ctx) => svgString}, overlays?: [fn]}`; pure functions, no DOM/clock/network |
| Project | `projects/<slug>/project.mjs` | `{slug, title, logline, outDir?, screenplay, packs, style?, audio?, delivery?, checks?, tts?}` |
| TTS provider | `lumen/audio/tts/<engine>.py`, add to `PROVIDERS` | `name, VERSION, word_alignment, synthesize(text, spec, out_path, sr, ctx, workdir, tag), voices(ctx), pull(ctx, voice)` |
| Character chain / mix preset | project `audio.voice.chains` / `mixPresets` (or inline in cast) | `{pitch, tempo, formant, filters[], dsp[]}`; mix `{highpass, shelfHi, shelfLo, gain, reverb{...}}` |
| Score pack | `projects/<slug>/score.py`, referenced by `audio.score.pack` | `build_score(tl, cfg) -> Track | ndarray(2, n)` |
| SFX pack | `projects/<slug>/sfx.py`, referenced by `audio.sfx.pack` | `register(registry)`; `registry.add(type, fn, gain=1.0, impact=False)`, `fn(sfx, ev, i, seed, dur)` |
| Subtitles/style | `project.style.subtitles` | font sizes, colours, bar geometry, lead/tail/fade timings |
| Delivery | `project.delivery` | `{srt, poster:{at,nosubs}, stills[], stillsSubtitles}` |
| Checks | `project.checks.expect`, `project.checks.minDialogueSnr` | expected counts/format and minimum dialogue SNR |

---

## 12. Limits, risks and what is not proven

- **Voice quality claims are objective proxies.** WER (Whisper `base.en`), F0 dispersion,
  centroid, RTF and RSS do not replace a human listening test; the bake-off uses one
  14-word sentence per voice, so a single ASR error shifts WER by 7.1 %, and ASR itself
  makes occasional mistakes on odd/short lines. The processed-stem WER (legacy 8.26 % vs
  Signal 0.0 %) is the strongest evidence, but 109 and 40 words are small samples.
- **Neural voices are non-deterministic per call.** Stable stems rely on the content
  cache; pinned Piper (`noiseScale=0, noiseWScale=0`) is byte-identical in the two
  measured takes but changes sampling expressiveness and is not the default in Signal.
- **Neural word timing is heuristic.** Only Flite's per-word synthesis has real word
  boundaries; mouth shapes driven by the 30 Hz envelope remain accurate but viseme/word
  boundaries are approximate for Piper/Kokoro.
- **Reference hardware is small.** All measurements are on an 8-vCPU / 3.3 GB RAM /
  no-GPU laptop (i7-8665U). Kokoro cold-start RSS (~0.5 GB) and Piper (~0.27 GB) fit, but
  rendering scales sublinearly and 4 workers regress. Cold-start timings include fresh
  process + model load; batch pipeline costs are lower.
- **Render bench is one slice, single-run.** 48 frames across one cut on one film; no
  full-film v2 A/B timing was re-run after v1, and the bench runs each condition once
  (plus a repeatability run that itself varied by +17 % in wall time). Frame/MP4
  equivalence is proven on this slice, by the legacy parity experiment for non-video
  artifacts, and by the unchanged published legacy deliverables — not by re-rendering
  every frame of the 78.5 s film through v2.
- **Legacy deliverables were not rebuilt in place.** `out/the_last_light.mp4`,
  `out/audio/` and legacy `out/stills|poster|srt` were intentionally left untouched.
  `out/experiments/legacy_parity.json` records the scratch-tree comparison: SRT, poster,
  11/11 stills and 14/14 voice WAVs byte-identical; manifest/timeline differ only in
  metadata; fresh v2 master/premaster differ from the published v1 cached-stem master by
  ±1 LSB on 2.374 %/2.681 % of samples with identical metrics. `out/` therefore has no
  `build_manifest.json` for the legacy tree (a fresh
  `lumen build the_last_light --out <dir>` writes one).
- **Audio determinism evidence is per project and host.** The float64 stem-cache proof
  (`audio_determinism_v2.json`) covers Signal (30.5 s) on this machine and shows fresh =
  cached bytes for all WAVs (0 differing samples), with only timing fields in JSON
  differing. The legacy `audio_determinism.json` remains the v1 float32-cache measurement
  (±1 LSB on 2.37 % of samples); cross-machine or cross-ffmpeg-version bit-identity is
  not claimed, especially for loudnorm-encoded masters.
- **Documentation/tooling dependencies.** `lumen render` requires the project's built
  `voice_manifest.json` in the project outDir for lip-sync-consistent frames; by default
  it reads/writes the project's configured outDir (use `--project-out/--frames-dir/--out/
  --stats` for scratch trees). Studio needs its server routes for audio/media. Experiments
  need local `.tools/` runtimes/models and `curl` only for the optional Piper catalogue.
- **Signal** is 720p/30.5 s; it demonstrates genericity but is not a feature-length
  stress test. Subtitle layout, art and score were hand-authored by the same pipeline
  conventions, so authoring effort remains the main scaling cost (see `docs/RESEARCH.md`
  §11–12).
- **Third-party licence diligence** for browsed/installed Piper voices and any future
  models is the project author's responsibility; only Kokoro-82M (Apache-2.0) and the
  Whisper `base.en` QA model are uniformly permissive here.

---

## 13. Reproduction

```bash
# projects
./bin/lumen projects

# build + verify Signal (uses cached voices/models under .tools/)
./bin/lumen build signal --workers 2
./bin/lumen check signal --strict

# legacy film in a scratch tree (keeps published out/ untouched)
./bin/lumen build the_last_light --out .scratch/lt_out --skip-render
./bin/lumen check the_last_light --out .scratch/lt_out --strict --only timeline,svg,voice,audio,build
node tools/test.js --strict                       # legacy 36-check suite on published out/
./bin/lumen check the_last_light                  # published out/: 39 passed, 0 failed, 3 skipped
                                                  # (no build manifest for the legacy tree)

# render slices / stills / studio
./bin/lumen render signal --from 9.5 --to 11.5 --out .scratch/slice.mp4 --no-mux
./bin/lumen stills signal 2.2 17.0 --out out/signal --dir .scratch/stills
./bin/lumen serve signal --no-build                # http://127.0.0.1:4321/studio/

# voices
./bin/lumen voices providers
./bin/lumen voices list --provider flite

# experiments (new in v2)
python3 experiments/exp_voice_bakeoff.py           # → out/experiments/voice_bakeoff.json (~3 min)
node experiments/exp_render_v2_bench.mjs           # → out/experiments/render_v2_bench.json (~4 min)
python3 experiments/exp_audio_determinism_v2.py    # → out/experiments/audio_determinism_v2.json (~2 min)
python3 experiments/exp_legacy_parity.py           # → out/experiments/legacy_parity.json (~2 min)
bash experiments/run_all.sh                        # all 14 experiments
```

Environment: Node 23, system Python 3.14 with numpy/scipy (audio DSP), `.tools/py314`
with `piper-tts 1.9.2`, `.tools/py310` with `kokoro-onnx 0.6.1` and
`faster-whisper 1.2.1`, ffmpeg 8 (flite, rubberband, loudnorm, ebur128, libx264, AAC),
Google Chrome, system fonts Lato/C059 for legacy text parity.

---

## 14. Evidence index

| File | Backs |
|---|---|
| `out/experiments/creative_layer.json` | Creative layer: kit compile + error aggregation, 480/480 anime-pack matrix and 175 looks, score preset, scaffold/doctor, Afterglow artifacts/audio/voices/render/strict checks/cached rebuild, core tests (§15) |
| `out/experiments/voice_bakeoff.json` | Provider WER/RTF/RSS/F0/determinism, Piper pinned determinism, processed-stem WER, model hashes/catalogue (§6.3) |
| `out/experiments/render_v2_bench.json` | Legacy vs v2 scheduler, file vs streaming sinks, worker scaling, 12-run frame/decoded/MP4 equivalence (§8.2) |
| `out/experiments/audio_determinism_v2.json` | v2 fresh vs float64-cached stems (Signal): 14/14 WAVs + 5/5 `.npy` byte-identical, 0 differing samples, timing-only JSON diffs, wall times (§7) |
| `out/experiments/legacy_parity.json` | v2 rebuild of *The Last Light* vs published legacy `out/`: byte-identical SRT/poster/stills/voice WAVs, metadata-only manifest/timeline diffs, ±1 LSB master/premaster, cached build time (§5.1, §10.1) |
| `out/experiments/audio_determinism.json` | Legacy v1 fresh vs float32-cached audio rebuild determinism (±1 LSB signature) (§7) |
| `out/experiments/ducking.json`, `tts_voices.json` | Legacy dialogue SNR/ducking A/B, processed voice metrics, legacy master stats (§7) |
| `out/experiments/av_sync.json` | A/V cut frames and SFX onset alignment (legacy) |
| `out/experiments/render_bench.json`, `worker_scaling.json`, `svg_profile.json` | Per-shot capture cost, format/effects ablation, legacy worker scaling, SVG size/profile (§8) |
| `out/experiments/determinism.json`, `font_dependency.json` | Frame determinism and font sensitivity (§4, §8.4) |
| `out/reports/render_final.json`, `out/signal/reports/render.json` | Full-film legacy and Signal render stats (§8.3) |
| `out/signal/audio/audio_report.json`, `voice_meta.json`, `sfx_schedule.json` | Signal loudness, per-cue SNR, ducking, SFX schedule, TTS metadata (§5.2, §7) |
| `out/signal/build_manifest.json` | Signal per-stage fingerprints and outputs (§10.1) |
| `docs/RESEARCH.md` | v1 research: proven limits L1–L17, per-shot/per-cue tables, failure notes |

---

## 15. Addendum (2026-12-23) — Creative Production Layer

This section is appended after the v2 engineering record above; it does not rewrite it.
The full design rationale, contracts, flow and ADR history live in the top-level living
docs: `design_philosophy.md`, `contract.md`, `pipeline.md`, `plan.md`, `roadmap.md`,
`report.md`. Measurements: `out/experiments/creative_layer.json`
(`experiments/exp_creative_layer.mjs`, experiment 14 in `experiments/run_all.sh`).

**What was added**

- **Creative Kit v1** (`lumen/creative/kit.js`): creators write `projects/<slug>/creative.mjs`
  (cast, scenes, shots, dialogue, look/sound direction) as plain data;
  `normalizeCreativeKit` validates every field, aggregates all problems in one
  `CreativeError`, fills deterministic defaults and auto-schedules dialogue/subtitles.
- **Project compiler** (`lumen/creative/project.js`): `defineCreativeProject(rawKit)`
  returns an ordinary project manifest (`creative` descriptor added); the engine treats it
  like any project.
- **Built-in anime visual pack v1.0.0** (`lumen/packs/anime/`): time-of-day palettes +
  SVG defs, procedural bust rig (5 hair × 5 outfits × 7 expressions × 5 poses, ahoge,
  blink, envelope-driven mouth), 5 backdrops × 4 times × 4 weathers, 6 insert symbols,
  6 framings (wide/medium/close/two/insert/action), captions and title/end cards.
- **Adaptive score preset** (`lumen/audio/presets/anime.py`, `preset:anime` resolved by
  `lumen/audio/scorepack.py`): scene-aware deterministic underscore (gentle → lift/drive →
  final); config `tempo/key/intensity/seed`. Custom project score packs are unchanged.
- **Scaffold & doctor**: `lumen new <slug> [--title T]` scaffolds a working 13.6 s project
  template; `lumen doctor [--json]` reports required (Node, python3+numpy/scipy, ffmpeg,
  ffprobe, Chrome) and optional (Piper, Kokoro+ASR, fonts, disk) tools.
- **Checks/fingerprints/tests**: no-dialogue SNR guard in `lumen/checks.js`; build
  fingerprints include `lumen/packs` and `lumen/creative`; 25 `node:test` tests in
  `tests/` (`npm run test:core`).
- **Demo `projects/afterglow/`** (145-line `creative.mjs`): 3 scenes / 7 shots / 4 cues /
  8 SFX, 1280×720 @ 24 fps, 19.8 s, cast Hina (Kokoro blend) + Sora (Piper).
- **License correction**: `piper-tts 1.9.2` is **GPL-3.0-or-later** (not MIT); it remains an
  optional local subprocess in `.tools/py314` and is never linked into core. See
  `report.md` ADR-011.

**Measured (reference machine)**

- Pack matrix 480/480 (5 settings × 4 times × 6 framings × 4 weathers) valid, deterministic,
  asset-free, no duplicate ids, no NaN/Infinity; SVG 16,954–75,691 B (mean 41,419 B);
  2.58 ms/combo (3 renders). Looks 175/175 clean; 6/6 symbols; empty cast valid.
- Score preset: Afterglow timeline `(2, 950400)` float64 finite deterministic in 4.02 s;
  pre-master peak 1.2642, rms 0.1742.
- Afterglow cold build: engine 49.7 s / wall 50.29 s (compile 0, voice 8.56, audio 11.16,
  studio 0.04, srt 0, stills 2.03, render 27.57 s). Render 475 frames, capture 15.46 s =
  30.71 fps effective (2 workers). Audio −16.3 LUFS I, LRA 4.2, TP −2.5 dBFS, mean
  dialogue SNR +8.8 dB. MP4 9,517,734 B, 19.79 s container, 1280×720@24 H.264 + AAC 48 kHz
  stereo, SHA-256 `95ed3f4d…`; master WAV SHA-256 `e0527422…`.
- Cached rebuild: engine 0.3 s / wall 0.81 s, 7/7 stages cached, artifact hashes unchanged.
- Strict checks 44/44; core tests 25/25 (~3.7 s).
- Legacy unchanged: `node tools/test.js --strict` 36/36; `lumen check signal --strict`
  44/44; `lumen check the_last_light` 39 pass / 3 skip; published SHA-256 hashes unchanged.

---

## 16. Addendum (2026-12-23) — Phase 2 Directable Craft

Appended after §15; it does not rewrite the Phase 1 record above. Contracts: `contract.md`
C7; decisions: `report.md` ADR-016..ADR-026; flow: `pipeline.md` P7; plan/validation:
`plan.md` (Phase 2 snapshot + post-validation addendum); roadmap: `roadmap.md` (Phase 2
completion record); design: `design_philosophy.md` §14 addendum. Measurements:
`out/experiments/phase2_craft.json` (`experiments/exp_phase2_craft.mjs`, experiment 15 in
`experiments/run_all.sh`) and refreshed `out/experiments/creative_layer.json`.

**What was added (all additive; Creative Kit stays v1, anime pack stays `anime@1.0.0`, engine 2.0.0)**

- **Timing tokens** (`hold`, `anticipation`, `impact`, `smear`, `hitAt`) in kit →
  `shot.art.timing`; pure phase interpreter `lumen/packs/anime/timing.js` (hold /
  anticipation / action / impact / settle, frozen clocks, ease-in/out, contact at 80 %,
  half-open smear window); rendered white→black impact flash and two smear ghost rigs.
- **Acting layer** (`lumen/packs/anime/rig.js`): 8 poses, 6 gestures, 7 expressions, 6
  gazes with partner-side resolution + flip compensation, 5 eye states; scalar defaults
  plus per-character maps; Rhubarb A–H/X mouth shapes with legacy mapping, `visemeSet:
  'rhubarb'` passthrough, fallback `C`.
- **Backdrops** (`lumen/packs/anime/backdrops.js`): 5 new settings (`classroom`, `train`,
  `shrine`, `seaside`, `nightcity`; 10 total), aliases and interior list, light shafts +
  dust in room/classroom, `storm` weather (dense rain, gusts, exterior deterministic
  lightning on a 3.1 s cycle), derived ambience beds and `ambienceTargets`.
- **Staging & continuity**: two-shot `staging` (`split | faceOff | overShoulder | apart`),
  back-view rig (`back: true`), costume continuity via cast `outfit` → scene `outfits`
  carry-forward → shot `outfits` override with per-shot snapshots in `shot.art.outfits`,
  `role` validation; doctor optional probes for rubberband and headless Chrome launch.
- **Authoring**: `lumen/creative/fountain.js` (documented Fountain subset parser with
  line-numbered aggregated errors), `scaffoldFromKit`, CLI `lumen import <file.fountain>`
  and `lumen animatic <slug>` (12 fps, half-scale, JPEG q80, CRF 30, veryfast, streaming
  sink, 2 workers, muxed when master exists, burned subtitles).
- **Score structure checks** (`lumen/checks.js`): audio-report scene alignment with the
  timeline (≤ 0.05 s) and score RMS dynamics envelope (finite, loudest > −50 dB, spread
  ≥ 0.5 dB when all scene levels are present); strict builds with full artifacts now run
  **46 checks**.
- **1080p craft pilot** `projects/paper_lanterns/`: 1920×1080 @ 24 fps, 47.3 s (1,135
  frames), 6 scenes, 14 shots covering all six framings, 8 dialogue cues (Kokoro/Piper
  4/4), 8 SFX events, score `preset:anime` (84 bpm, A), explicit poses/gestures/gazes/eye
  states/stagings, timing tokens on the action shot, costume continuity.

**Measured (reference machine: i7-8665U, 8 threads, 3.3 GB RAM, no GPU)**

- Timing: all 10 mapping checks pass (incl. half-open smear window); rendered action shot
  clean/deterministic; hold/after frames flash-free, smear adds exactly 2 rig heads;
  framing sweep 36/36 clean/deterministic.
- Acting: pose 8/8, gesture 6/6, eye states 5/5, gaze 6 renders → 5 unique (solo partner
  falls back to camera), all clean/deterministic; pose × gesture 48/48 clean/deterministic,
  46 unique with 2 documented collisions (`point+none` and `point+point` both equal
  `stand+point`); 27/27 sampled cross-framing combos clean/deterministic; viseme legacy
  mapping, Rhubarb passthrough, unknown/no-words fallback `C`, off-speech all verified;
  9 mouth rigs clean/deterministic/unique.
- Backdrops: 10 settings × 4 times × 6 framings × 5 weathers = **1,200/1,200** valid,
  deterministic, asset-free, no duplicate ids, finite, non-trivial; SVG 16,954–86,325 B
  (mean 42,751.5 B); 2.59 ms/combo (2 renders). Storm ≠ rain at rooftop and seaside;
  30 s scan on a 32 s storm shot → 18 bolt frames, 27 flash frames, 9 strike cycles, first
  bolt at 0.05 s deterministic with flash.
- Staging/continuity: 4/4 stagings clean/deterministic/unique; back view 25/25
  clean/distinct/face-free; outfit carry/override/persist snapshots render-equivalent;
  invalid kit aggregates 7 problems; doctor required 5/5, optional 6/6.
- Fountain/animatic: 48-line sample → 5 scenes, 10 shots, 5 cues, 0.25 ms parse+compile,
  10/10 shots clean/deterministic; aggregated error cases line-numbered; `scaffoldFromKit`
  writes 3 files and refuses existing/bad targets. Animatic on Afterglow: 6.8 s wall,
  640×360 @ 12 fps, 238 frames requested / 237 muxed, capture 6.21 s (38.34 fps effective,
  2.33× faster than final capture), MP4 1,191,235 B (0.125× final).
- Score checks: Afterglow, Signal, The Last Light, Paper Lanterns all aligned (max boundary
  delta 0 s), varied envelopes with spreads 6.63 / 5.99 / 7.77 / 7.72 dB.
- Afterglow (rebuilt after pack changes): fresh 41.80 s wall / 41.1 s engine (voice 0.98
  cached, audio 11.44, studio 0.07, stills 2.27, render 26.03); 475 frames @ 24 fps,
  capture 14.48 s = 32.81 fps effective; MP4 9,520,285 B SHA-256 `b96cbec2…` (changed),
  master 5,702,502 B `e0527422…` and poster 273,144 B `6d15e24f…` unchanged; audio −16.3
  LUFS I, LRA 4.2, TP −2.5 dBFS, SNR +8.8 dB; strict 46/46; cached rebuild 0.91 s wall /
  0.3 s engine, 7/7 stages cached, hashes unchanged.
- Paper Lanterns run 2: wall 140.73 s / engine 140.0 s (voice 0.85 cached, audio 23.93,
  studio 0.05, stills 3.49, render 111.34); capture 48.72 s = 23.3 fps effective, 2 workers
  (568/567 frames, avg 83.07/83.32 ms, p50 ≈83.0, p95 103.64/102.01); render stage
  10.19 fps incl. encode, end-to-end 8.07 fps; main-process peak RSS 1,561,344 KB
  (excludes Chrome/ffmpeg); MP4 34,218,301 B `74bd8081…`, master 13,622,502 B
  `bc7702b1…`, poster PNG 489,883 B `933cd216…`; audio −16.1 LUFS I, LRA 4.4, TP −3.1
  dBFS, mean dialogue SNR +9.9 dB; strict 46/46.
- Core tests: 47/47 pass, 0 fail (~5.3 s). `experiments/run_all.sh` now 15 experiments.

**Deviations / known edges (see ADRs)**

- **Pilot length:** 47.3 s, not the 3-minute target (ADR-023); 3-minute/22-minute
  episode-scale assembly moves to Phase 3 after throughput tuning.
- **Neural forced aligner deferred** (ADR-022): heuristic word timing + Rhubarb mouth
  alphabet only; lip-sync quality unmeasured.
- **`-shortest` last-frame trim edge** (ADR-024): `ffmpeg -shortest` drops the final video
  frame when `round(duration × fps) / fps > audio duration`; pilot run 1 (47.2 s @ 24)
  requested 1,133 / muxed 1,132 and failed strict 45/1, fixed by `city_wide` 3.2 → 3.3 s;
  Afterglow animatic trims 237/238 frames at 12 fps. Not fixed in core; `--strict-check`
  catches frame-count mismatch.
- **Afterglow MP4 hash changed** (`95ed3f4d…` → `b96cbec2…`) because the pack changed;
  master/poster and all published legacy artifacts unchanged (ADR-025).
- **Craft level remains 1.5:** procedural rigs/backdrops, additive pose+gesture collisions,
  fixed two-ghost smear, simplified back rig, generic lightning cycles, no human
  listening/visual-quality study; 1080p numbers from one laptop with 2 workers.

**Verification at Phase 2 close (ADR-026):** core 47/47; `tools/test.js --strict` 36/36;
checks: signal 46/46, afterglow 46/46, paper_lanterns 46/46, the_last_light 41 pass /
3 skip; 5 published legacy SHA-256 unchanged; `node tools/graph.js --check` clean.

---

## 17. Addendum (2026-12-24) — Phase 3 episode assembly, MuxGuard and research decision

**Scope:** additive slice; kit stays v1, pack stays `anime@1.0.0`, engine 2.0.0; no new
npm/Python dependency; no repo/skill/package installed or copied; published legacy
artifacts untouched. Evidence: `out/experiments/phase3_episode.json` (21,478 B),
`out/experiments/threejs_eval.json` (25,105 B); ADRs 027–031 in `report.md`; contracts C8;
flow `pipeline.md` P8; Phase 3 snapshot in `plan.md`; progress/backlog in `roadmap.md`.

### 17.1 What shipped

- **MuxGuard** (`lumen/render/engine.js`): pure `muxAudioPadSeconds({total, fps, from, to,
  audioDuration})` returns 0 when the video frame span fits the available audio window,
  else the deficit + 0.001 s (4 decimals). `audioArgs(padSeconds)` adds
  `['-af', 'apad=pad_dur=<pad>']` before `-shortest` only when pad > 0. `renderProject`
  probes audio duration (`ffprobeInfo`), passes the pad to the mux args and records
  `mux_audio_guard: {audio_duration_s, pad_seconds}` in render stats
  (`reports/render.json`). Resolves ADR-024 without changing valid full builds.
  Unit tests `tests/render_mux.test.mjs` cover fits (Afterglow final, Paper Lanterns),
  short-audio failures (47.2 s @ 24, 19.8 s @ 12 animatic), slice windows, `audioArgs`
  order, and missing/zero duration.
- **Series bible** (`lumen/creative/series.js`, browser-safe pure ESM):
  `normalizeSeriesBible(raw)`, `applySeriesBible(rawKit, rawBible)` — cast merges per
  character (episode wins), `style`/`audio`/`delivery` deep-merge, `format` shallow-merges,
  `audio.score` merges per key + config; inputs never mutated.
- **Episode compiler/report/layout** (`lumen/creative/episode.js`):
  `EPISODE_SEGMENT_KINDS` (`title|op|act|interlude|eyecatch|ed|preview|credits`),
  `defineEpisodeProject(raw)`, `buildEpisodeReport(tl, episode, project)`,
  `validateEpisodeLayout(tl, episode)`. `defineEpisodeProject` accepts `series`, optional
  `titleCard`/`endCard` (`{text, sub?, duration?}` or `false`, default 3 s), `targetDuration`,
  cast/style/audio/delivery/checks and ordered `segments` (`{id, title?, kind?, duration?,
  cast?, scenes}`); it flattens title card → segments → end card into normal Creative Kit
  scenes, compiles one timeline and records `manifest.episode = {version:1, series,
  targetDuration, totalDuration, segments: [{id, title, kind, order, start, end, duration,
  declaredDuration?, scenes, scene_range, shots, cues}]}`. Errors aggregate in
  `CreativeError`; scene errors are mapped to their owning segment/card; declared duration
  tolerance is 0.002 s.
- **CLI / compile stage / checks:** `lumen episode <slug> [--json]` writes/prints
  `<outDir>/reports/episode.json` (segments + chapters). Compile output includes the
  episode report only for `project.episode` projects. `lumen/checks.js` adds 3 conditional
  checks for episode projects (contiguous segment layout, runtime within
  `max(1 s, 2%)` of target, delivery report matches timeline segments/chapters) → full
  episode strict builds run **49 checks**; non-episode builds stay **46**.
- **Pilot source:** `series/paper_lanterns/bible.mjs` (Hina/Sora/Narrator merge, 1920×1080
  @ 24, style vignette 0.44, `preset:anime` score tempo 84 key A, delivery stillsSubtitles
  false) and `projects/paper_lanterns_ep1/{episode.mjs,project.mjs,README.md}` (title
  card, 8 ordered segments, end card).
- **Research decision:** Three.js **not adopted** as core renderer/build/check dependency;
  optional P3 browser-side previs aid only. 8 SVG backlog items ranked in
  `docs/RESEARCH_CRAFT.md` §9.6; five-check frame rubric documented in
  `docs/FRAME_RUBRIC.md` (manual review only, not an automated check). No packages, skills
  or repo code installed/copied.
- **Tests/evidence:** `tests/episode.test.mjs` (5 tests) + `tests/render_mux.test.mjs` (2)
  → 11 files / **54 tests**. `experiments/exp_phase3_episode.mjs` → `phase3_episode.json`;
  `experiments/exp_threejs_eval.mjs` → `threejs_eval.json`; `experiments/run_all.sh`
  wired to **17** experiments.

### 17.2 Measured behaviour (reference laptop, 2026-12-24)

- **Episode pilot cold build** (`node bin/lumen build paper_lanterns_ep1 --strict-check
  --workers 2 --streaming`, `/usr/bin/time -v`, run once; stochastic TTS not re-run in
  the evidence script): 1920×1080 @ 24 fps, **180.0 s / 4,320 frames**; wall **634.79 s**
  (10:34.79) / engine 633.7 s, CPU 379 %, main-process peak RSS 1,875,424 KB (excludes
  Chrome/ffmpeg); stages compile 0, voice 61.08 s, audio 114.17 s, studio 0.09 s, srt 0,
  stills 7.95 s, render 449.8 s; strict **PASS 49/49**. Capture 449.49 s = **9.61 fps**
  effective (2 workers 2166/2154 frames, avg 195.69/196.82 ms, p50 191.43/191.95, p95
  281.73/281.31); end-to-end **6.81 fps**; render 70.8 % of wall.
- **Segments/chapters:** 8 segments (title 3 s, op 18 s, act1 52 s, interlude 8 s, act2
  73 s, ed 14 s, preview 8 s, end card 4 s; contiguous 0–180 s), 16 scenes/chapters, 40
  shots, 30 cues (14 Kokoro/16 Piper, 117 words, 35.29 s speech, 59.72 s synthesis =
  1.99 s/cue), 27 SFX. Report `reports/episode.json` 4,779 B matches disk; layout
  problems `[]`.
- **Audio:** −16.0 LUFS I, LRA 3.3, TP −1.5 dBFS, premix peak 0.937, mean dialogue SNR
  **+10.0 dB** (min 8.6/max 11.4), music levels −22.18…−15.39 dB (spread 6.79 dB), audio
  build 112.3 s.
- **Artifacts:** MP4 140,632,239 B SHA-256 `65735fdcc129d0cebd17ad507542f7dad4b38112cd44e8e90bbd84bee1eef8cd`
  (ffprobe 180.0 s, 4,320 frames, 1920×1080 24/1, H.264 High + AAC 48 kHz stereo, 6,250,321
  bit/s); master WAV 51,840,102 B; poster PNG 550,535 B; poster JPG 79,718 B; SRT 1,774 B
  (30 cues); studio bundle 262,375 B; 16 stills.
- **Cached rebuild:** same build command exit 0 in **1.02 s wall / 0.3 s engine**, 7/7
  stages cached, strict 49/49, MP4/master/poster hashes unchanged. Standalone strict check
  0.80 s.
- **MuxGuard tiny real mux:** render Afterglow 0–0.12 s @ 24 fps (3 frames): 2.0 s wall,
  guard `{audio_duration_s: 19.8, pad_seconds: 0.006}`, ffprobe 3 frames / 0.125 s /
  87,996 B, 4/4 checks true. Pilot 180 s records pad 0.
- **Core/legacy:** core tests **54/54** (11 files, 5.84 s); legacy guard green
  (`tools/test.js --strict` 36/36, signal 46/46, the_last_light 41 pass/3 skip, afterglow
  46/46, paper_lanterns 46/46, pilot 49/49); 5 published legacy SHA-256 unchanged.
- **Research:** `three@0.188.0` MIT, unpacked 19,225,311 B / 1,271 files; base
  `three.module.js` + `three.core.js` = 2,175,964 B; `SVGRenderer.js` 17,925 B (no
  advanced shading/textures/shadows); `EffectComposer.js` 8,726 B; headless Chrome 158
  WebGL2 only software SwiftShader (trivial shader draw median 19.3 ms across runs;
  1080p JPEG screenshot 63.9 ms; software probe, not GPU throughput); 10 repos / 12
  skills / 8 backlog items.

### 17.3 Limits / open work

- **Phase 3 long-form exit criteria remain open:** no 22–24 minute manifest/build, no
  per-segment build caching/partial re-render (fingerprint is whole-episode), no
  continuity ledger beyond outfit snapshots, no multi-part SRT/localisation, no Studio
  annotations/chapter scrubbing, no batch still review sheets, no long-form audio/memory
  stress test.
- **Cost/RAM envelope:** 3-minute 1080p episode = 10:34.79 cold on 2 workers on this
  laptop; main-process RSS excludes Chrome/ffmpeg workers; measurements from one machine;
  cold TTS is stochastic so hashes depend on cached takes; no human listening/visual-
  quality study.
- **Research backlog unmeasured:** 8 SVG craft ideas need an experiment + ADR before being
  claimed; three.js previs is deferred; frame rubric is manual only; IG-post tutorial not
  found (keywords researched independently); repo/licence snapshot dated 2026-12-24.

### 17.4 Verification at close

`node --test tests/*.test.mjs` 54/54; `node tools/test.js --strict` 36/36; checks: signal
46/46, the_last_light 41/3 skip, afterglow 46/46, paper_lanterns 46/46, paper_lanterns_ep1
49/49; 5 published legacy SHA-256 unchanged; `node experiments/exp_phase3_episode.mjs`
clean; `node experiments/exp_threejs_eval.mjs` clean; `bash -n experiments/run_all.sh`
(17 experiments); `node tools/graph.js` regenerated and `--check` clean.
