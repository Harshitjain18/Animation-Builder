# Lumen — Codebase Graph

**Generated** by `tools/graph.js` — do not edit by hand. Regenerate with `node tools/graph.js`
(`node tools/graph.js --check` fails if stale). This is the fast orientation map: read this
before opening source files; it lists every module, its exports, its import edges, the
runtime data flow, where each kind of change belongs, and where evidence lives.

**Companions:** `contract.md` (interface promises C0–C6), `pipeline.md` (stages P0–P6),
`plan.md` (active slice + debt), `report.md` (ADRs), `docs/CODEBASE_MAP.md` (one-page reading order).

## 1. Runtime flow

```
CREATOR INPUT                      ENGINE (film-agnostic)                         OUTPUT
projects/<slug>/creative.mjs
        │ normalizeCreativeKit (kit.js: validation/defaults/auto timing)
        ▼
  defineCreativeProject (creative/project.js)
        │  normal manifest: screenplay + packs:[createAnimePack(cast)] + audio + delivery + checks
        ▼
lumen/core/project.js loadProject(slug) ──► compileScreenplay (core/timeline.js)
        │                                        │
        │                                        ├─ timeline.base.json   (out/<slug>/reports/)
        ▼                                        ▼
  visual registry (core/registry.js)      audio pipeline (python): voice -> audio -> stems -> mix -> master
  packs/anime (shots/rig/backdrops/       · TTS providers: flite / piper / kokoro  (lumen/audio/tts)
   symbols/palette)                       · score pack: preset:anime (presets/anime.py) or project score.py
        │                                 · SFX registry (sfxevents.py) + ambience (ambience.py)
        ▼                                 · ducking + loudnorm (mixer.py, master.py)
  renderFrame (core/compose.js + core/svg.js)  = pure SVG string per (t, timeline, registry, style)
        │
        ├─ lumen/render/stills.js   -> poster.png + stills/*.jpg   (Chrome via playwright-core)
        ├─ lumen/render/engine.js   -> worker.js pool -> JPEG frames -> ffmpeg -> <slug>.mp4
        ├─ lumen/studio/build.js    -> studio/ (bundle + index.html + audio)  via esbuild
        └─ lumen/checks.js          -> section checks (timeline/svg/voice/audio/delivery/build)
```

**Key invariants**
- `lumen/core`, `lumen/render`, `lumen/audio` (pipeline) and `lumen/studio` never import a project or pack by name.
- Visual packs and the kit are pure ESM (no Node APIs, no clock/random, no external assets) so the same code runs in Node and Chrome.
- Python pipeline is invoked by CLI via `lumen/audio/build.py` / `voice.py`; it reads the compiled timeline JSON, never project JS.
- Build stages (`compile, voice, audio, studio, srt, stills, render`) are content-fingerprinted in `out/<slug>/build_manifest.json`; compile trees include `lumen/packs` and `lumen/creative`.

## 2. Change map — where to edit for X

| I want to change… | Edit | Notes |
|---|---|---|
| Creator vocabulary / validation / defaults | `lumen/creative/kit.js` | C1 contract; add enum + normalizer + test |
| Manifest compiler / pack binding | `lumen/creative/project.js` | C1.7; usually untouched |
| Anime shot staging, camera, timing tokens, smears | `lumen/packs/anime/shots.js` | C2; pure function of ctx |
| Timing-token phase interpreter (hold/anticipation/impact/smear) | `lumen/packs/anime/timing.js` | C2; pure, deterministic |
| Character rig, poses, gestures, gaze/eyes, Rhubarb mouths, hair/outfit | `lumen/packs/anime/rig.js` | C2; pure SVG |
| Backdrops, weather, new settings | `lumen/packs/anime/backdrops.js` | C2; add to SETTINGS + scaffold aliases |
| Insert symbols / props | `lumen/packs/anime/symbols.js` | C2; add to SYMBOLS + SYMBOL_NAMES |
| Palettes + SVG defs (gradients, filters) | `lumen/packs/anime/palette.js` | defs are namespaced `an-` |
| Adaptive score preset | `lumen/audio/presets/anime.py` | C3; register in presets/__init__.py |
| TTS provider (new voice engine) | `lumen/audio/tts/<name>.py` + `tts/__init__.py` | subprocess/local model boundary |
| SFX / ambience sounds | `lumen/audio/dsp/sfx.py`, `ambience.py` | registry in sfxevents.py |
| Mix / ducking / loudness master | `lumen/audio/mixer.py`, `master.py`, `build.py` | audioReport is the evidence |
| Pure SVG helpers (ease, paths, gradients) | `lumen/core/svg.js` | film-agnostic; keep deterministic |
| Frame composer / subtitles | `lumen/core/compose.js` | engine v2 contract |
| Screenplay compiler | `lumen/core/timeline.js` | absolute times, cues, sfx, chapters |
| Render scheduling / sinks | `lumen/render/engine.js`, `worker.js`, `runtime.js` | file vs streaming sink |
| Studio bundle/server | `lumen/studio/build.js`, `server.js`, `src/studio/main.js` | window.__LUMEN__ viewer |
| Checks | `lumen/checks.js` | project-driven; no film names |
| CLI commands / stages / fingerprints | `lumen/cli.js` | C4 contract |
| Scaffold + doctor | `lumen/creative/scaffold.js`, `scaffold/*` | `lumen new`, `lumen doctor` |
| Fountain importer + animatic helpers | `lumen/creative/fountain.js`, `scaffold.js` (`scaffoldFromKit`) | kit-level helpers; `lumen import` / `lumen animatic` live in `cli.js` |
| Legacy Lumen v1 film (frozen, hashes protected) | `film/`, `src/` | do not edit; published output checked |
| Reference projects | `projects/the_last_light`, `projects/signal`, `projects/afterglow`, `projects/paper_lanterns` | out/ is gitignored except experiments JSON |
| Evidence experiments | `experiments/exp_*.{mjs,py}` -> `out/experiments/*.json` | tracked JSON, wired in run_all.sh |
| Core tests | `tests/*.test.mjs` | `npm run test:core` (node:test) |
| Legacy smoke suite | `tools/test.js` | `node tools/test.js --strict` (36 checks) |
| Codebase graph | `tools/graph.js` -> `docs/CODEBASE_GRAPH.md` | regenerate with `node tools/graph.js` |

## 3. Module index (exports + edges)

Each row lists top-level exports (JS) or top-level `def`/`class` names (Python). Relative
imports are resolved to repo paths; external packages are shown as `pkg:<name>`.
### Engine core — 7 files, 896 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/core/cache.js` | 178 | `REPO_ROOT`, `sha256`, `sha256File`, `stableStringify`, `hashTree`, `fingerprintOf`, `BUILD_MANIFEST_VERSION`, `loadBuildManifest`, `saveBuildManifest`, `recordOutputs`, `outputsValid`, `stageFresh`, `recordStage` | `pkg:fs`, `pkg:path`, `pkg:crypto`, `pkg:url` |
| `lumen/core/compose.js` | 143 | `DEFAULT_STYLE`, `resolveStyle`, `shotAt`, `subtitleOverlay`, `renderShot`, `renderFrame`, `renderFrameHtml`, `default` | `lumen/core/svg.js` |
| `lumen/core/project.js` | 109 | `REPO_ROOT`, `resolveProjectDir`, `outputPaths`, `projectScreenplay`, `loadProject`, `saveTimelineBase` | `pkg:fs`, `pkg:path`, `pkg:url`, `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js` |
| `lumen/core/registry.js` | 48 | `normalizePack`, `createVisualRegistry` | — |
| `lumen/core/srt.js` | 34 | `buildSrt`, `writeSrt` | `pkg:fs`, `pkg:path` |
| `lumen/core/svg.js` | 274 | `W`, `H`, `TAU`, `clamp`, `lerp`, `invLerp`, `remap`, `smoothstep`, `window01`, `pulse`, `wobble`, `mulberry32`, `hash`, `noise1`, `fbm1`, `ease`, `hexToRgb`, `rgbToHex`, `mix`, `rgba`, `shade`, `f`, `esc`, `attrs`, `el`, `path`, `circle`, `ellipse`, `rect`, `line`, `polygon`, `g`, `txy`, `tform`, `text`, `lg`, `rg`, `clipPath`, `mask`, `seededArray`, `camera`, `strikeCurve`, `wrapText`, `palette`, `waveLine` | — |
| `lumen/core/timeline.js` | 110 | `compileScreenplay`, `attachVoiceManifest` | `lumen/core/svg.js` |

### Render engine — 5 files, 630 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/render/bundle.js` | 74 | `buildRuntimeBundle`, `buildStudioBundle` | `pkg:esbuild`, `pkg:path`, `pkg:url`, `pkg:fs` |
| `lumen/render/engine.js` | 336 | `ffprobeInfo`, `x264Args`, `muxAudioPadSeconds`, `audioArgs`, `renderProject` | `pkg:fs`, `pkg:path`, `pkg:child_process`, `pkg:url`, `lumen/core/project.js` |
| `lumen/render/runtime.js` | 52 | `buildRuntime`, `initRuntime`, `renderFrame`, `renderShot`, `shotAt`, `subtitleOverlay`, `DEFAULT_STYLE` | `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js` |
| `lumen/render/stills.js` | 45 | `renderStills` | `pkg:fs`, `pkg:path`, `pkg:playwright-core`, `lumen/core/compose.js` |
| `lumen/render/worker.js` | 123 | — | `pkg:fs`, `pkg:path`, `pkg:playwright-core`, `lumen/core/project.js`, `lumen/render/bundle.js` |

### Checks & CLI — 2 files, 1138 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/checks.js` | 386 | `CHECK_SECTIONS`, `runChecks` | `pkg:fs`, `pkg:path`, `pkg:child_process`, `lumen/core/compose.js`, `lumen/core/srt.js`, `lumen/core/cache.js`, `lumen/creative/episode.js` |
| `lumen/cli.js` | 752 | `main`, `USAGE`, `parseArgs` | `pkg:fs`, `pkg:path`, `pkg:child_process`, `lumen/core/project.js`, `lumen/core/cache.js`, `lumen/core/srt.js`, `lumen/render/stills.js`, `lumen/render/engine.js`, `lumen/studio/build.js`, `lumen/studio/server.js`, `lumen/checks.js`, `lumen/creative/scaffold.js`, `lumen/creative/fountain.js`, `lumen/creative/episode.js` |

### Creative layer — 6 files, 1513 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/creative/episode.js` | 273 | `EPISODE_SEGMENT_KINDS`, `defineEpisodeProject`, `buildEpisodeReport`, `validateEpisodeLayout` | `lumen/creative/kit.js`, `lumen/creative/series.js`, `lumen/creative/project.js`, `lumen/core/timeline.js` |
| `lumen/creative/fountain.js` | 350 | `FountainError`, `parseFountain`, `default` | `lumen/creative/kit.js` |
| `lumen/creative/kit.js` | 586 | `FRAMINGS`, `SETTINGS`, `SETTING_ALIASES`, `INTERIOR_SETTINGS`, `TIMES`, `WEATHERS`, `HAIR_STYLES`, `OUTFITS`, `EXPRESSIONS`, `POSES`, `GESTURES`, `GAZES`, `EYES`, `STAGING`, `SYMBOLS`, `ROLES`, `TIMING_KEYS`, `CreativeError`, `estimateSpeech`, `wrapSubtitle`, `parseVoiceSpec`, `normalizeCreativeKit`, `default` | `lumen/core/timeline.js`, `lumen/core/compose.js` |
| `lumen/creative/project.js` | 43 | `defineCreativeProject`, `manifestFromKit`, `default` | `lumen/creative/kit.js`, `lumen/packs/anime/index.js` |
| `lumen/creative/scaffold.js` | 184 | `scaffoldProject`, `scaffoldFromKit`, `doctorReport`, `SLUG_RE` | `pkg:fs`, `pkg:path`, `pkg:child_process`, `pkg:url` |
| `lumen/creative/series.js` | 77 | `normalizeSeriesBible`, `applySeriesBible` | `lumen/creative/kit.js` |

### Built-in anime pack — 7 files, 2350 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/packs/anime/backdrops.js` | 1055 | `drawBackdrop`, `weatherLayer`, `symbolPalette`, `default` | `lumen/core/svg.js`, `lumen/packs/anime/palette.js` |
| `lumen/packs/anime/index.js` | 25 | `ANIME_PACK_VERSION`, `createAnimePack`, `SYMBOL_NAMES`, `animeDefs`, `makeAnimeShot`, `default` | `lumen/packs/anime/palette.js`, `lumen/packs/anime/shots.js`, `lumen/packs/anime/symbols.js` |
| `lumen/packs/anime/palette.js` | 74 | `getPalette`, `tint`, `dark`, `light`, `PALETTE_NAMES`, `animeDefs` | `lumen/core/svg.js` |
| `lumen/packs/anime/rig.js` | 602 | `RHUBARB_FROM_LEGACY`, `speechAt`, `blinkAt`, `characterRig`, `MOODS` | `lumen/core/svg.js` |
| `lumen/packs/anime/shots.js` | 325 | `makeAnimeShot`, `default` | `lumen/core/svg.js`, `lumen/packs/anime/palette.js`, `lumen/packs/anime/backdrops.js`, `lumen/packs/anime/rig.js`, `lumen/packs/anime/symbols.js`, `lumen/packs/anime/timing.js` |
| `lumen/packs/anime/symbols.js` | 175 | `symbolSvg`, `SYMBOL_NAMES` | `lumen/core/svg.js` |
| `lumen/packs/anime/timing.js` | 94 | `DEFAULT_HIT_FRACTION`, `SMEAR_TRUE_SECONDS`, `TIMING_KEYS`, `resolveTiming`, `mapTiming`, `default` | `lumen/core/svg.js` |

### Studio server/build — 2 files, 214 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/studio/build.js` | 32 | `writeStudioIndex`, `buildStudio` | `pkg:fs`, `pkg:path`, `lumen/render/bundle.js` |
| `lumen/studio/server.js` | 182 | `createProjectServer`, `startStudioServer`, `attachShutdown` | `pkg:http`, `pkg:fs`, `pkg:path`, `pkg:module`, `lumen/core/project.js`, `lumen/studio/build.js` |

### Audio pipeline (Python) — 20 files, 3485 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `lumen/audio/__init__.py` | 20 | — | stdlib |
| `lumen/audio/ambience.py` | 52 | `build_ambience_stem` | `synth`, `numpy`, `sfx` |
| `lumen/audio/build.py` | 243 | `log`, `load_json`, `build`, `main` | `synth`, `.ambience`, `.mixer`, `.scorepack`, `.sfxevents`, `.master`, `.`, `numpy` |
| `lumen/audio/dsp/instruments.py` | 303 | `keys`, `struck`, `_vib_freq`, `pad`, `strings`, `horn`, `_formant_gain`, `choir`, `pluck`, `bass`, `timpani`, `tom`, `shaker`, `tick`, `clap_snare` | `scipy`, `synth`, `numpy` |
| `lumen/audio/dsp/sfx.py` | 551 | `_slow_lfo`, `_stereo_noise`, `amb_rain`, `amb_wind`, `amb_waves`, `amb_room`, `thunder`, `boom`, `title_boom`, `wind_gust`, `riser`, `beep`, `chime`, `sparkle`, `magic_shimmer`, `luma_enter`, `beam_ignite`, `clouds_part`, `_glide_voice`, `whale_song`, `whale_enter`, `whale_chirp`, `ignition_boom`, `soft_chime` | `scipy`, `synth`, `instruments`, `numpy` |
| `lumen/audio/dsp/synth.py` | 418 | `sec`, `db`, `to_db`, `midi`, `n2m`, `pan_gains`, `stereo`, `norm`, `adsr`, `exp_env`, `fade_edges`, `phase`, `sine`, `triangle`, `_polyblep`, `saw`, `square`, `harmonic`, `white`, `pink`, `brown`, `_sos`, `lowpass`, `highpass`, `bandpass`, `shelf_hi`, `shelf_lo`, `soft_clip`, `make_ir`, `convolve_reverb`, `add_reverb`, `Track`, `read_track`, `write_track`, `rms`, `peak` | `scipy`, `numpy` |
| `lumen/audio/master.py` | 88 | `log_default`, `master_ffmpeg`, `measure_ebur128`, `loudness_series`, `write_waveform_json` | `numpy` |
| `lumen/audio/mixer.py` | 232 | `deep_merge`, `smooth_gauss`, `active_mask`, `normalize_bus`, `build_voice_stem`, `_short_rms`, `_auto_duck`, `mix_stems` | `scipy`, `scipy.ndimage`, `synth`, `.voice`, `copy`, `numpy` |
| `lumen/audio/presets/__init__.py` | 7 | — | — |
| `lumen/audio/presets/anime.py` | 259 | `_crop_scenes`, `build_score`, `_build_score` | `synth`, `numpy`, `instruments` |
| `lumen/audio/scorepack.py` | 81 | `load_module`, `resolve_score_pack`, `call_score_pack` | `importlib.util`, `inspect` |
| `lumen/audio/sfxevents.py` | 115 | `SfxRegistry`, `_inten`, `default_registry`, `resolve_registry`, `build_sfx_stem` | `synth`, `.scorepack`, `numpy`, `sfx` |
| `lumen/audio/tts/__init__.py` | 89 | `normalize_voice_spec`, `get_provider`, `catalog`, `_piper_catalog` | `.common`, `.flite`, `.piper`, `.kokoro` |
| `lumen/audio/tts/common.py` | 72 | `VoiceError`, `runtime_ctx`, `run`, `read_wav`, `write_wav16`, `to_pcm16_mono` | `numpy` |
| `lumen/audio/tts/flite.py` | 43 | `FliteProvider` | `.common` |
| `lumen/audio/tts/kokoro.py` | 86 | `KokoroProvider` | `.common` |
| `lumen/audio/tts/kokoro_worker.py` | 58 | `main` | `kokoro_onnx`, `numpy` |
| `lumen/audio/tts/piper.py` | 63 | `PiperProvider` | `.common` |
| `lumen/audio/voice.py` | 516 | `robotize`, `moving_rms`, `trim_and_normalize`, `envelope_30hz`, `active_duration`, `visemes_for_word`, `_tokens`, `align_words_synth`, `align_words_heuristic`, `resolve_chain`, `process_line`, `resolve_voice_mix`, `cache_key_for`, `build`, `main` | `scipy.signal`, `.tts`, `numpy` |
| `lumen/audio/voices.py` | 189 | `_piper_installed_rows`, `_normalize_rows`, `provider_summary`, `cmd_providers`, `cmd_list`, `cmd_pull`, `main` | `.tts`, `.tts.common` |

### Projects — 20 files, 4143 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `projects/afterglow/creative.mjs` | 145 | `default` | — |
| `projects/afterglow/project.mjs` | 7 | `default` | `lumen/creative/project.js`, `projects/afterglow/creative.mjs` |
| `projects/paper_lanterns/creative.mjs` | 259 | `default` | — |
| `projects/paper_lanterns/project.mjs` | 7 | `default` | `lumen/creative/project.js`, `projects/paper_lanterns/creative.mjs` |
| `projects/paper_lanterns_ep1/episode.mjs` | 340 | `default` | `lumen/creative/episode.js`, `series/paper_lanterns/bible.mjs` |
| `projects/paper_lanterns_ep1/project.mjs` | 6 | `default` | `projects/paper_lanterns_ep1/episode.mjs` |
| `projects/signal/art/antenna_field.js` | 318 | `antennaField` | `lumen/core/svg.js`, `projects/signal/art/common.js` |
| `projects/signal/art/carrier_scope.js` | 340 | `carrierScope` | `lumen/core/svg.js`, `projects/signal/art/common.js` |
| `projects/signal/art/common.js` | 339 | `speechAt`, `blinkAt`, `camLocal`, `fadeOverlay`, `star4`, `packDefs`, `stormClouds`, `rainLayer`, `waveBandPath`, `waveCrestPath`, `stormSea`, `lightning`, `arcPath`, `softGlow` | `lumen/core/svg.js` |
| `projects/signal/art/dawn_dish.js` | 369 | `dawnDish` | `lumen/core/svg.js`, `projects/signal/art/common.js` |
| `projects/signal/art/radio_room.js` | 501 | `radioRoom` | `lumen/core/svg.js`, `projects/signal/art/common.js` |
| `projects/signal/pack.js` | 27 | `default` | `projects/signal/art/common.js`, `projects/signal/art/radio_room.js`, `projects/signal/art/carrier_scope.js`, `projects/signal/art/antenna_field.js`, `projects/signal/art/dawn_dish.js` |
| `projects/signal/project.mjs` | 131 | `default` | `projects/signal/screenplay.js`, `projects/signal/pack.js` |
| `projects/signal/screenplay.js` | 185 | `screenplay`, `film`, `default` | — |
| `projects/the_last_light/pack.js` | 18 | `default` | `src/art/atmosphere.js`, `src/art/lighthouse.js`, `src/art/lamp.js`, `src/art/gallery.js`, `src/film/shots.js` |
| `projects/the_last_light/project.mjs` | 43 | `default` | `projects/the_last_light/screenplay.js`, `projects/the_last_light/pack.js` |
| `projects/the_last_light/screenplay.js` | 278 | `screenplay`, `film`, `default` | — |
| `projects/signal/score.py` | 291 | `build_score`, `_build_score` | `synth`, `numpy`, `instruments` |
| `projects/signal/sfx.py` | 213 | `_inten`, `_stereo`, `radio_static`, `radio_sweep`, `radio_lock`, `signal_pulse`, `signal_hit`, `dawn_swell`, `relay_beep`, `distant_thunder`, `soft_chime`, `register` | `synth`, `numpy`, `instruments`, `sfx` |
| `projects/the_last_light/score.py` | 326 | `build_score`, `_build_score` | `synth`, `numpy`, `instruments` |

### Tools entry points — 9 files, 1225 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `tools/build.js` | 150 | — | `pkg:fs`, `pkg:path`, `pkg:child_process`, `tools/timeline.js`, `tools/serve.js`, `tools/srt.js` |
| `tools/compile.js` | 17 | `compile` | `pkg:fs`, `pkg:path`, `pkg:url`, `src/engine/timeline.js`, `film/the_last_light.js` |
| `tools/graph.js` | 377 | — | `pkg:fs`, `pkg:path`, `pkg:url` |
| `tools/render.js` | 233 | — | `pkg:fs`, `pkg:path`, `pkg:child_process`, `pkg:playwright-core`, `pkg:esbuild`, `tools/timeline.js`, `MISSING:tools/src/browser/runtime.js` |
| `tools/serve.js` | 197 | `ROOT`, `buildStudioBundle`, `createServer` | `pkg:http`, `pkg:fs`, `pkg:path`, `pkg:url`, `pkg:esbuild` |
| `tools/srt.js` | 48 | `buildSrt`, `writeSrt` | `pkg:fs`, `pkg:path`, `pkg:url`, `tools/timeline.js` |
| `tools/still.js` | 47 | — | `pkg:fs`, `pkg:path`, `pkg:playwright-core`, `tools/timeline.js`, `src/film/render.js` |
| `tools/test.js` | 136 | — | `pkg:fs`, `pkg:path`, `pkg:child_process`, `tools/timeline.js`, `src/film/render.js`, `src/film/shots.js` |
| `tools/timeline.js` | 20 | `ROOT`, `loadTimeline` | `pkg:fs`, `pkg:path`, `pkg:url`, `src/engine/timeline.js`, `film/the_last_light.js` |

### Legacy v1 (frozen) — 23 files, 9667 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `film/the_last_light.js` | 3 | `screenplay`, `film`, `default` | `projects/the_last_light/screenplay.js` |
| `src/art/atmosphere.js` | 403 | `atmosphereDefs`, `star4`, `starField`, `moon`, `aurora`, `auroraRibbonLite`, `shootingStar`, `stormClouds`, `softClouds`, `rain`, `dustMotes`, `sparkleBurst`, `makeBolt`, `boltPoly`, `lightning` | `src/engine/core.js` |
| `src/art/gallery.js` | 174 | `galleryDefs`, `windStreaks`, `swirlLines`, `galleryBackground` | `src/engine/core.js`, `src/art/atmosphere.js`, `src/art/ocean.js`, `src/art/lamp.js`, `src/art/lighthouse.js` |
| `src/art/lamp.js` | 400 | `lampRoomDefs`, `drawLamp`, `drawLampRoom`, `LAMP_ROOM` | `src/engine/core.js`, `src/art/atmosphere.js`, `src/art/ocean.js` |
| `src/art/lighthouse.js` | 154 | `lighthouseDefs`, `drawBeam`, `drawLighthouse`, `lanternCentre` | `src/engine/core.js`, `src/art/atmosphere.js` |
| `src/art/luma.js` | 71 | `drawLuma` | `src/engine/core.js`, `src/art/atmosphere.js` |
| `src/art/mira.js` | 271 | `MIRA`, `drawMira` | `src/engine/core.js` |
| `src/art/ocean.js` | 213 | `waveBandPath`, `waveCrestPath`, `stormSea`, `calmSea`, `stormCliff`, `seaStacks` | `src/engine/core.js` |
| `src/art/pip.js` | 169 | `PIP`, `drawPip` | `src/engine/core.js` |
| `src/art/whale.js` | 208 | `drawWhale` | `src/engine/core.js`, `src/art/atmosphere.js` |
| `src/browser/runtime.js` | 32 | `buildBrowserTimeline`, `initRuntime`, `renderFrame`, `renderShot`, `shotAt`, `globalDefs`, `SHOTS`, `W`, `H`, `film` | `src/engine/timeline.js`, `film/the_last_light.js`, `src/film/render.js`, `src/film/shots.js`, `src/engine/core.js` |
| `src/engine/core.js` | 3 | — | `lumen/core/svg.js` |
| `src/engine/timeline.js` | 3 | — | `lumen/core/timeline.js` |
| `src/film/render.js` | 111 | `globalDefs`, `shotAt`, `subtitleOverlay`, `renderShot`, `renderFrame`, `renderFrameHtml`, `default` | `src/engine/core.js`, `src/art/atmosphere.js`, `src/art/lighthouse.js`, `src/art/lamp.js`, `src/art/gallery.js`, `src/film/shots.js` |
| `src/film/shots.js` | 1136 | `blinkAt`, `speechAt`, `titleDefs`, `stormWide`, `lampRoomTalk`, `lampRoomLuma`, `worldToScreen`, `galleryAction`, `skyReveal`, `whaleEncounter`, `dawnFinale`, `sceneDefs`, `SHOTS` | `src/engine/core.js`, `src/art/atmosphere.js`, `src/art/ocean.js`, `src/art/lighthouse.js`, `src/art/lamp.js`, `src/art/gallery.js`, `src/art/mira.js`, `src/art/pip.js`, `src/art/luma.js`, `src/art/whale.js` |
| `src/studio/main.js` | 802 | — | — |
| `studio/studio.bundle.js` | 4573 | — | — |
| `src/audio/build_audio.py` | 538 | `write_waveform_json`, `log`, `smooth_gauss`, `load_json`, `build_voice_stem`, `active_mask`, `build_music_stem`, `build_ambience_stem`, `build_sfx_stem`, `normalize_bus`, `activity_envelope`, `master_ffmpeg`, `measure_ebur128`, `loudness_series`, `main` | `scipy`, `scipy.ndimage`, `synth`, `numpy`, `score`, `sfx` |
| `src/audio/build_voice.py` | 363 | `read_wav`, `write_wav`, `moving_rms`, `ffmpeg_run`, `synth_flite`, `active_duration`, `process_line`, `robotize`, `trim_and_normalize`, `envelope_30hz`, `visemes_for_word`, `align_words`, `build` | `scipy.signal`, `numpy` |
| `src/audio/instruments.py` | 9 | — | `importlib.util` |
| `src/audio/score.py` | 13 | — | `importlib.util` |
| `src/audio/sfx.py` | 9 | — | `importlib.util` |
| `src/audio/synth.py` | 9 | — | `importlib.util` |

### Tests — 11 files, 2009 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `tests/acting.test.mjs` | 246 | — | `pkg:node:test`, `pkg:node:assert/strict`, `lumen/creative/kit.js`, `lumen/packs/anime/rig.js`, `lumen/packs/anime/palette.js`, `lumen/creative/project.js`, `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js` |
| `tests/checks.test.mjs` | 117 | — | `pkg:node:test`, `pkg:node:assert/strict`, `pkg:node:fs`, `pkg:node:os`, `pkg:node:path`, `lumen/checks.js` |
| `tests/creative.test.mjs` | 204 | — | `pkg:node:test`, `pkg:node:assert/strict`, `pkg:node:path`, `pkg:node:os`, `lumen/creative/kit.js`, `lumen/creative/project.js`, `lumen/packs/anime/index.js`, `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js`, `lumen/core/project.js` |
| `tests/episode.test.mjs` | 277 | — | `pkg:node:test`, `pkg:node:assert/strict`, `pkg:node:fs`, `pkg:node:os`, `pkg:node:path`, `lumen/creative/kit.js`, `lumen/creative/series.js`, `lumen/creative/episode.js`, `lumen/core/timeline.js`, `lumen/checks.js` |
| `tests/fountain.test.mjs` | 233 | — | `pkg:node:test`, `pkg:node:assert/strict`, `pkg:node:fs`, `pkg:node:os`, `pkg:node:path`, `pkg:node:url`, `lumen/creative/fountain.js`, `lumen/creative/scaffold.js`, `lumen/creative/kit.js`, `lumen/creative/project.js`, `lumen/core/timeline.js` |
| `tests/kit.test.mjs` | 334 | — | `pkg:node:test`, `pkg:node:assert/strict`, `lumen/creative/kit.js` |
| `tests/render_mux.test.mjs` | 31 | — | `pkg:node:test`, `pkg:node:assert/strict`, `lumen/render/engine.js` |
| `tests/scaffold.test.mjs` | 104 | — | `pkg:node:test`, `pkg:node:assert/strict`, `pkg:node:fs`, `pkg:node:os`, `pkg:node:path`, `pkg:node:url`, `lumen/creative/scaffold.js`, `lumen/core/project.js`, `lumen/creative/kit.js` |
| `tests/scorepack.test.mjs` | 102 | — | `pkg:node:test`, `pkg:node:assert/strict`, `pkg:node:path`, `pkg:node:child_process`, `pkg:node:url` |
| `tests/staging.test.mjs` | 197 | — | `pkg:node:test`, `pkg:node:assert/strict`, `lumen/creative/kit.js`, `lumen/creative/project.js`, `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js`, `lumen/packs/anime/rig.js`, `lumen/packs/anime/palette.js` |
| `tests/timing.test.mjs` | 164 | — | `pkg:node:test`, `pkg:node:assert/strict`, `lumen/creative/kit.js`, `lumen/packs/anime/timing.js`, `lumen/creative/project.js`, `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js` |

### Experiments — 18 files, 5471 lines

| File | Lines | Exports (or defs) | Imports (relative → repo path) |
|---|---:|---|---|
| `experiments/exp_creative_layer.mjs` | 488 | — | `pkg:fs`, `pkg:os`, `pkg:path`, `pkg:crypto`, `pkg:child_process`, `pkg:url`, `lumen/creative/kit.js`, `lumen/creative/project.js`, `lumen/packs/anime/index.js`, `lumen/creative/scaffold.js`, `lumen/core/timeline.js`, `lumen/core/registry.js`, `lumen/core/compose.js`, `lumen/core/project.js` |
| `experiments/exp_determinism.mjs` | 89 | — | `pkg:fs`, `pkg:path`, `pkg:crypto`, `pkg:url`, `pkg:playwright-core`, `pkg:esbuild` |
| `experiments/exp_phase2_craft.mjs` | 1260 | — | `pkg:fs`, `pkg:os`, `pkg:path`, `pkg:crypto`, `pkg:child_process`, `pkg:url`, `lumen/creative/kit.js`, `lumen/creative/project.js`, `lumen/creative/fountain.js`, `lumen/creative/scaffold.js`, `lumen/core/registry.js`, `lumen/core/timeline.js`, `lumen/core/compose.js`, `lumen/core/project.js`, `lumen/packs/anime/timing.js`, `lumen/packs/anime/rig.js`, `lumen/packs/anime/palette.js` |
| `experiments/exp_phase3_episode.mjs` | 420 | — | `pkg:fs`, `pkg:os`, `pkg:path`, `pkg:crypto`, `pkg:child_process`, `pkg:url`, `lumen/core/project.js`, `lumen/creative/episode.js` |
| `experiments/exp_render_bench.mjs` | 171 | — | `pkg:fs`, `pkg:path`, `pkg:url`, `pkg:playwright-core`, `pkg:esbuild` |
| `experiments/exp_render_v2_bench.mjs` | 332 | — | `pkg:crypto`, `pkg:fs`, `pkg:os`, `pkg:path`, `pkg:child_process`, `pkg:url` |
| `experiments/exp_svg_profile.mjs` | 166 | — | `pkg:fs`, `pkg:path`, `pkg:crypto`, `pkg:url`, `tools/timeline.js`, `src/film/render.js` |
| `experiments/exp_threejs_eval.mjs` | 293 | — | `pkg:fs`, `pkg:os`, `pkg:path`, `pkg:child_process`, `pkg:url`, `pkg:playwright-core` |
| `experiments/exp_worker_scaling.mjs` | 67 | — | `pkg:fs`, `pkg:path`, `pkg:child_process`, `pkg:url` |
| `experiments/exp_audio_determinism.py` | 198 | `sha`, `snapshot`, `run`, `rd_wav`, `lsb_diff`, `compare`, `strip_timing`, `json_semantically_equal`, `main` | `glob`, `numpy` |
| `experiments/exp_audio_determinism_v2.py` | 224 | `sha`, `snapshot`, `prepare`, `run_build`, `rd_wav`, `lsb_diff`, `strip_timing`, `compare`, `summarize`, `main` | `numpy` |
| `experiments/exp_av_sync.py` | 176 | `onset_in_band` | `scipy`, `numpy` |
| `experiments/exp_ducking.py` | 125 | `cache`, `stem`, `seg_db` | `synth`, `numpy` |
| `experiments/exp_font_dependency.py` | 159 | `make_env_configs`, `render_html`, `shoot`, `diff`, `main` | `PIL`, `glob`, `numpy` |
| `experiments/exp_legacy_parity.py` | 245 | `sha`, `rd_wav`, `lsb_diff`, `strip_timing`, `run_build`, `main` | `numpy` |
| `experiments/exp_tts_voices.py` | 254 | `read_wav`, `active_bounds`, `f0_track`, `spectral_centroid`, `analyze` | `scipy`, `numpy` |
| `experiments/exp_voice_bakeoff.py` | 737 | `read_wav`, `sha256_file`, `active_bounds`, `f0_track`, `spectral_centroid`, `analyze`, `_int_words`, `norm_tokens`, `edit_ops`, `wer`, `wer_aggregate`, `synth_worker`, `synthesize_measured`, `take_row`, `run_asr`, `_pkg_version`, `_file_facts`, `_cmp_takes`, `_host_info`, `main` | `scipy`, `lumen.audio.tts`, `datetime`, `platform`, `resource`, `numpy` |
| `experiments/voice_bakeoff_asr.py` | 67 | `main` | `faster_whisper` |

## 4. Internal import graph (JS)

```mermaid
graph LR
  n0["exp/exp_creative_layer.mjs"] --> n1["creative/kit.js"]
  n0["exp/exp_creative_layer.mjs"] --> n2["creative/project.js"]
  n0["exp/exp_creative_layer.mjs"] --> n3["packs/anime/index.js"]
  n0["exp/exp_creative_layer.mjs"] --> n4["creative/scaffold.js"]
  n0["exp/exp_creative_layer.mjs"] --> n5["core/timeline.js"]
  n0["exp/exp_creative_layer.mjs"] --> n6["core/registry.js"]
  n0["exp/exp_creative_layer.mjs"] --> n7["core/compose.js"]
  n0["exp/exp_creative_layer.mjs"] --> n8["core/project.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n1["creative/kit.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n2["creative/project.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n10["creative/fountain.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n4["creative/scaffold.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n6["core/registry.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n5["core/timeline.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n7["core/compose.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n8["core/project.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n11["packs/anime/timing.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n12["packs/anime/rig.js"]
  n9["exp/exp_phase2_craft.mjs"] --> n13["packs/anime/palette.js"]
  n14["exp/exp_phase3_episode.mjs"] --> n8["core/project.js"]
  n14["exp/exp_phase3_episode.mjs"] --> n15["creative/episode.js"]
  n16["exp/exp_svg_profile.mjs"] --> n17["tools/timeline.js"]
  n18["checks.js"] --> n7["core/compose.js"]
  n18["checks.js"] --> n19["core/srt.js"]
  n18["checks.js"] --> n20["core/cache.js"]
  n18["checks.js"] --> n15["creative/episode.js"]
  n21["cli.js"] --> n8["core/project.js"]
  n21["cli.js"] --> n20["core/cache.js"]
  n21["cli.js"] --> n19["core/srt.js"]
  n21["cli.js"] --> n22["render/stills.js"]
  n21["cli.js"] --> n23["render/engine.js"]
  n21["cli.js"] --> n24["studio/build.js"]
  n21["cli.js"] --> n25["studio/server.js"]
  n21["cli.js"] --> n18["checks.js"]
  n21["cli.js"] --> n4["creative/scaffold.js"]
  n21["cli.js"] --> n10["creative/fountain.js"]
  n21["cli.js"] --> n15["creative/episode.js"]
  n7["core/compose.js"] --> n26["core/svg.js"]
  n8["core/project.js"] --> n5["core/timeline.js"]
  n8["core/project.js"] --> n6["core/registry.js"]
  n8["core/project.js"] --> n7["core/compose.js"]
  n5["core/timeline.js"] --> n26["core/svg.js"]
  n15["creative/episode.js"] --> n1["creative/kit.js"]
  n15["creative/episode.js"] --> n27["creative/series.js"]
  n15["creative/episode.js"] --> n2["creative/project.js"]
  n15["creative/episode.js"] --> n5["core/timeline.js"]
  n10["creative/fountain.js"] --> n1["creative/kit.js"]
  n1["creative/kit.js"] --> n5["core/timeline.js"]
  n1["creative/kit.js"] --> n7["core/compose.js"]
  n2["creative/project.js"] --> n1["creative/kit.js"]
  n2["creative/project.js"] --> n3["packs/anime/index.js"]
  n27["creative/series.js"] --> n1["creative/kit.js"]
  n28["packs/anime/backdrops.js"] --> n26["core/svg.js"]
  n28["packs/anime/backdrops.js"] --> n13["packs/anime/palette.js"]
  n3["packs/anime/index.js"] --> n13["packs/anime/palette.js"]
  n3["packs/anime/index.js"] --> n29["packs/anime/shots.js"]
  n3["packs/anime/index.js"] --> n30["packs/anime/symbols.js"]
  n13["packs/anime/palette.js"] --> n26["core/svg.js"]
  n12["packs/anime/rig.js"] --> n26["core/svg.js"]
  n29["packs/anime/shots.js"] --> n26["core/svg.js"]
  n29["packs/anime/shots.js"] --> n13["packs/anime/palette.js"]
  n29["packs/anime/shots.js"] --> n28["packs/anime/backdrops.js"]
  n29["packs/anime/shots.js"] --> n12["packs/anime/rig.js"]
  n29["packs/anime/shots.js"] --> n30["packs/anime/symbols.js"]
  n29["packs/anime/shots.js"] --> n11["packs/anime/timing.js"]
  n30["packs/anime/symbols.js"] --> n26["core/svg.js"]
  n11["packs/anime/timing.js"] --> n26["core/svg.js"]
  n23["render/engine.js"] --> n8["core/project.js"]
  n31["render/runtime.js"] --> n5["core/timeline.js"]
  n31["render/runtime.js"] --> n6["core/registry.js"]
  n31["render/runtime.js"] --> n7["core/compose.js"]
  n22["render/stills.js"] --> n7["core/compose.js"]
  n32["render/worker.js"] --> n8["core/project.js"]
  n32["render/worker.js"] --> n33["render/bundle.js"]
  n24["studio/build.js"] --> n33["render/bundle.js"]
  n25["studio/server.js"] --> n8["core/project.js"]
  n25["studio/server.js"] --> n24["studio/build.js"]
  n34["p/afterglow/project.mjs"] --> n2["creative/project.js"]
  n34["p/afterglow/project.mjs"] --> n35["p/afterglow/creative.mjs"]
  n36["p/paper_lanterns/project.mjs"] --> n2["creative/project.js"]
  n36["p/paper_lanterns/project.mjs"] --> n37["p/paper_lanterns/creative.mjs"]
  n38["p/paper_lanterns_ep1/episode.mjs"] --> n15["creative/episode.js"]
  n39["p/paper_lanterns_ep1/project.mjs"] --> n38["p/paper_lanterns_ep1/episode.mjs"]
  n40["p/signal/art/antenna_field.js"] --> n26["core/svg.js"]
  n40["p/signal/art/antenna_field.js"] --> n41["p/signal/art/common.js"]
  n42["p/signal/art/carrier_scope.js"] --> n26["core/svg.js"]
  n42["p/signal/art/carrier_scope.js"] --> n41["p/signal/art/common.js"]
  n41["p/signal/art/common.js"] --> n26["core/svg.js"]
  n43["p/signal/art/dawn_dish.js"] --> n26["core/svg.js"]
  n43["p/signal/art/dawn_dish.js"] --> n41["p/signal/art/common.js"]
  n44["p/signal/art/radio_room.js"] --> n26["core/svg.js"]
  n44["p/signal/art/radio_room.js"] --> n41["p/signal/art/common.js"]
  n45["p/signal/pack.js"] --> n41["p/signal/art/common.js"]
  n45["p/signal/pack.js"] --> n44["p/signal/art/radio_room.js"]
  n45["p/signal/pack.js"] --> n42["p/signal/art/carrier_scope.js"]
  n45["p/signal/pack.js"] --> n40["p/signal/art/antenna_field.js"]
  n45["p/signal/pack.js"] --> n43["p/signal/art/dawn_dish.js"]
  n46["p/signal/project.mjs"] --> n47["p/signal/screenplay.js"]
  n46["p/signal/project.mjs"] --> n45["p/signal/pack.js"]
  n48["p/the_last_light/project.mjs"] --> n49["p/the_last_light/screenplay.js"]
  n48["p/the_last_light/project.mjs"] --> n50["p/the_last_light/pack.js"]
  n51["tests/acting.test.mjs"] --> n1["creative/kit.js"]
  n51["tests/acting.test.mjs"] --> n12["packs/anime/rig.js"]
  n51["tests/acting.test.mjs"] --> n13["packs/anime/palette.js"]
  n51["tests/acting.test.mjs"] --> n2["creative/project.js"]
  n51["tests/acting.test.mjs"] --> n5["core/timeline.js"]
  n51["tests/acting.test.mjs"] --> n6["core/registry.js"]
  n51["tests/acting.test.mjs"] --> n7["core/compose.js"]
  n52["tests/checks.test.mjs"] --> n18["checks.js"]
  n53["tests/creative.test.mjs"] --> n1["creative/kit.js"]
  n53["tests/creative.test.mjs"] --> n2["creative/project.js"]
  n53["tests/creative.test.mjs"] --> n3["packs/anime/index.js"]
  n53["tests/creative.test.mjs"] --> n5["core/timeline.js"]
  n53["tests/creative.test.mjs"] --> n6["core/registry.js"]
  n53["tests/creative.test.mjs"] --> n7["core/compose.js"]
  n53["tests/creative.test.mjs"] --> n8["core/project.js"]
  n54["tests/episode.test.mjs"] --> n1["creative/kit.js"]
  n54["tests/episode.test.mjs"] --> n27["creative/series.js"]
  n54["tests/episode.test.mjs"] --> n15["creative/episode.js"]
  n54["tests/episode.test.mjs"] --> n5["core/timeline.js"]
  n54["tests/episode.test.mjs"] --> n18["checks.js"]
  n55["tests/fountain.test.mjs"] --> n10["creative/fountain.js"]
  n55["tests/fountain.test.mjs"] --> n4["creative/scaffold.js"]
  n55["tests/fountain.test.mjs"] --> n1["creative/kit.js"]
  n55["tests/fountain.test.mjs"] --> n2["creative/project.js"]
  n55["tests/fountain.test.mjs"] --> n5["core/timeline.js"]
  n56["tests/kit.test.mjs"] --> n1["creative/kit.js"]
  n57["tests/render_mux.test.mjs"] --> n23["render/engine.js"]
  n58["tests/scaffold.test.mjs"] --> n4["creative/scaffold.js"]
  n58["tests/scaffold.test.mjs"] --> n8["core/project.js"]
  n58["tests/scaffold.test.mjs"] --> n1["creative/kit.js"]
  n59["tests/staging.test.mjs"] --> n1["creative/kit.js"]
  n59["tests/staging.test.mjs"] --> n2["creative/project.js"]
  n59["tests/staging.test.mjs"] --> n5["core/timeline.js"]
  n59["tests/staging.test.mjs"] --> n6["core/registry.js"]
  n59["tests/staging.test.mjs"] --> n7["core/compose.js"]
  n59["tests/staging.test.mjs"] --> n12["packs/anime/rig.js"]
  n59["tests/staging.test.mjs"] --> n13["packs/anime/palette.js"]
  n60["tests/timing.test.mjs"] --> n1["creative/kit.js"]
  n60["tests/timing.test.mjs"] --> n11["packs/anime/timing.js"]
  n60["tests/timing.test.mjs"] --> n2["creative/project.js"]
  n60["tests/timing.test.mjs"] --> n5["core/timeline.js"]
  n60["tests/timing.test.mjs"] --> n6["core/registry.js"]
  n60["tests/timing.test.mjs"] --> n7["core/compose.js"]
  n61["tools/build.js"] --> n17["tools/timeline.js"]
  n61["tools/build.js"] --> n62["tools/serve.js"]
  n61["tools/build.js"] --> n63["tools/srt.js"]
  n64["tools/render.js"] --> n17["tools/timeline.js"]
  n63["tools/srt.js"] --> n17["tools/timeline.js"]
  n65["tools/still.js"] --> n17["tools/timeline.js"]
  n66["tools/test.js"] --> n17["tools/timeline.js"]
```

Edges are also listed in the tables above; the Mermaid view is for a quick visual
of fan-in/fan-out (CLI → everything, projects → kit/pack, pack → core/svg only).

## 5. Python pipeline import notes

Python modules share a directory on `sys.path` (set up in `lumen/audio/__init__.py`) and
use both `from synth import …` and package-relative `from .x import …`. The DAG is:

```
voice.py ──► tts/{common,flite,piper,kokoro}.py  (providers; cache in out/<slug>/voices)
build.py ──► mixer.py (voice stem, ducking, mix)
         ├─► scorepack.py ──► presets/anime.py  | project score.py
         ├─► sfxevents.py ──► dsp/sfx.py
         ├─► ambience.py  ──► dsp/sfx.py
         ├─► dsp/synth.py, dsp/instruments.py
         └─► master.py (2-pass loudnorm, ebur128, loudness curve, waveform JSON)
```

- `lumen/audio/ambience.py` (52 lines) — `build_ambience_stem` → `synth`, `sfx`
- `lumen/audio/build.py` (243 lines) — `log`, `load_json`, `build`, `main` → `synth`, `.ambience`, `.mixer`, `.scorepack`, `.sfxevents`, `.master`, `.`
- `lumen/audio/dsp/instruments.py` (303 lines) — `keys`, `struck`, `_vib_freq`, `pad`, `strings`, `horn`, `_formant_gain`, `choir`, `pluck`, `bass` → `synth`
- `lumen/audio/dsp/sfx.py` (551 lines) — `_slow_lfo`, `_stereo_noise`, `amb_rain`, `amb_wind`, `amb_waves`, `amb_room`, `thunder`, `boom`, `title_boom`, `wind_gust` → `synth`, `instruments`
- `lumen/audio/mixer.py` (232 lines) — `deep_merge`, `smooth_gauss`, `active_mask`, `normalize_bus`, `build_voice_stem`, `_short_rms`, `_auto_duck`, `mix_stems` → `synth`, `.voice`, `copy`
- `lumen/audio/presets/anime.py` (259 lines) — `_crop_scenes`, `build_score`, `_build_score` → `synth`, `instruments`
- `lumen/audio/scorepack.py` (81 lines) — `load_module`, `resolve_score_pack`, `call_score_pack` → `importlib.util`, `inspect`
- `lumen/audio/sfxevents.py` (115 lines) — `SfxRegistry`, `_inten`, `default_registry`, `resolve_registry`, `build_sfx_stem` → `synth`, `.scorepack`, `sfx`
- `lumen/audio/tts/__init__.py` (89 lines) — `normalize_voice_spec`, `get_provider`, `catalog`, `_piper_catalog` → `.common`, `.flite`, `.piper`, `.kokoro`
- `lumen/audio/tts/flite.py` (43 lines) — `FliteProvider` → `.common`
- `lumen/audio/tts/kokoro.py` (86 lines) — `KokoroProvider` → `.common`
- `lumen/audio/tts/kokoro_worker.py` (58 lines) — `main` → `kokoro_onnx`
- `lumen/audio/tts/piper.py` (63 lines) — `PiperProvider` → `.common`
- `lumen/audio/voice.py` (516 lines) — `robotize`, `moving_rms`, `trim_and_normalize`, `envelope_30hz`, `active_duration`, `visemes_for_word`, `_tokens`, `align_words_synth`, `align_words_heuristic`, `resolve_chain` → `.tts`
- `lumen/audio/voices.py` (189 lines) — `_piper_installed_rows`, `_normalize_rows`, `provider_summary`, `cmd_providers`, `cmd_list`, `cmd_pull`, `main` → `.tts`, `.tts.common`

## 6. Directory tree (source + tests + experiments)

```
experiments/
  exp_audio_determinism.py  exp_audio_determinism_v2.py  exp_av_sync.py  exp_creative_layer.mjs  exp_determinism.mjs  exp_ducking.py  exp_font_dependency.py  exp_legacy_parity.py  exp_phase2_craft.mjs  exp_phase3_episode.mjs  exp_render_bench.mjs  exp_render_v2_bench.mjs  exp_svg_profile.mjs  exp_threejs_eval.mjs  exp_tts_voices.py  exp_voice_bakeoff.py  exp_worker_scaling.mjs  voice_bakeoff_asr.py
film/
  the_last_light.js
lumen/
  __init__.py  checks.js  cli.js
lumen/audio/
  __init__.py  ambience.py  build.py  master.py  mixer.py  scorepack.py  sfxevents.py  voice.py  voices.py
lumen/audio/dsp/
  instruments.py  sfx.py  synth.py
lumen/audio/presets/
  __init__.py  anime.py
lumen/audio/tts/
  __init__.py  common.py  flite.py  kokoro.py  kokoro_worker.py  piper.py
lumen/core/
  cache.js  compose.js  project.js  registry.js  srt.js  svg.js  timeline.js
lumen/creative/
  episode.js  fountain.js  kit.js  project.js  scaffold.js  series.js
lumen/packs/anime/
  backdrops.js  index.js  palette.js  rig.js  shots.js  symbols.js  timing.js
lumen/render/
  bundle.js  engine.js  runtime.js  stills.js  worker.js
lumen/studio/
  build.js  server.js
projects/afterglow/
  creative.mjs  project.mjs
projects/paper_lanterns/
  creative.mjs  project.mjs
projects/paper_lanterns_ep1/
  episode.mjs  project.mjs
projects/signal/art/
  antenna_field.js  carrier_scope.js  common.js  dawn_dish.js  radio_room.js
projects/signal/
  pack.js  project.mjs  score.py  screenplay.js  sfx.py
projects/the_last_light/
  pack.js  project.mjs  score.py  screenplay.js
src/art/
  atmosphere.js  gallery.js  lamp.js  lighthouse.js  luma.js  mira.js  ocean.js  pip.js  whale.js
src/audio/
  build_audio.py  build_voice.py  instruments.py  score.py  sfx.py  synth.py
src/browser/
  runtime.js
src/engine/
  core.js  timeline.js
src/film/
  render.js  shots.js
src/studio/
  main.js
studio/
  studio.bundle.js
tests/
  acting.test.mjs  checks.test.mjs  creative.test.mjs  episode.test.mjs  fountain.test.mjs  kit.test.mjs  render_mux.test.mjs  scaffold.test.mjs  scorepack.test.mjs  staging.test.mjs  timing.test.mjs
tools/
  build.js  compile.js  graph.js  render.js  serve.js  srt.js  still.js  test.js  timeline.js
```

## 7. Evidence & outputs map

Tracked evidence is in `out/experiments/*.json` (all other `out/` is gitignored and rebuildable).
Build outputs live in `out/<slug>/` (see `pipeline.md` P6 for the layout).

| Evidence JSON | Measures | Present |
|---|---|---|
| `out/experiments/creative_layer.json` | Creative Kit, 1,200-matrix anime pack (10×4×6×5), 175 looks, score preset, scaffold/doctor, Afterglow artifacts, cached rebuild, core tests (47) | yes (13618 B) |
| `out/experiments/legacy_parity.json` | v2 rebuild parity for The Last Light vs published artifacts | yes (5905 B) |
| `out/experiments/render_v2_bench.json` | render v2 scheduler, sinks, worker scaling, 1080p slice | yes (21043 B) |
| `out/experiments/render_bench.json` | v1 render baseline | yes (7334 B) |
| `out/experiments/worker_scaling.json` | v1 worker scaling baseline | yes (1856 B) |
| `out/experiments/audio_determinism_v2.json` | Signal audio fresh vs cached byte identity | yes (12261 B) |
| `out/experiments/audio_determinism.json` | v1 audio determinism baseline | yes (10266 B) |
| `out/experiments/voice_bakeoff.json` | 12-voice WER/RTF/RSS/F0/determinism bake-off | yes (70669 B) |
| `out/experiments/tts_voices.json` | installed voice inventory | yes (12934 B) |
| `out/experiments/ducking.json` | dialogue ducking measurements | yes (5467 B) |
| `out/experiments/av_sync.json` | audio/video sync measurements | yes (6976 B) |
| `out/experiments/svg_profile.json` | SVG size/composition profile | yes (9456 B) |
| `out/experiments/font_dependency.json` | system font resolution/dependency | yes (2971 B) |
| `out/experiments/determinism.json` | v1 frame determinism baseline | yes (2873 B) |
| `out/experiments/phase2_craft.json` | Phase 2 craft: timing tokens, acting/visemes, 1,200 backdrops, staging/outfits, Fountain, animatic, score checks, Paper Lanterns 1080p pilot, `-shortest` edge | yes (55985 B) |

Published legacy artifacts whose SHA-256 must never change:
`out/the_last_light.mp4`, `out/audio/the_last_light_master.wav`, `out/audio/premaster.wav`,
`out/signal/signal.mp4`, `out/signal/audio/signal_master.wav` (hashes in `plan.md` / `report.md` ADR-015).

## 8. Standard verification commands

```bash
node tools/graph.js                      # refresh this file
npm run test:core                        # node:test core suite
node bin/lumen check afterglow --strict        # creative demo, 46 checks
node bin/lumen check paper_lanterns --strict   # 1080p craft pilot, 46 checks
node bin/lumen check signal --strict           # legacy v2 project, 46 checks
node tools/test.js --strict                    # legacy smoke suite (36 checks, published out/)
node bin/lumen check the_last_light            # legacy published film (41 pass / 3 skip)
node experiments/exp_phase2_craft.mjs          # Phase 2 craft evidence
node experiments/exp_creative_layer.mjs        # Phase 1 evidence (cached build)
```

Current source inventory: **131 files** (92 JS, 39 Python), **32742 lines**.
