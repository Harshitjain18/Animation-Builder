# The Last Light — Research Report

**Building a short film from nothing but code: SVG frames, synthesized voices, procedural music and sound — what worked, what broke, and where the limits actually are.**

| | |
|---|---|
| **Film** | *The Last Light* — 78.50 s, 1920×1080, 24 fps, 1,884 frames, stereo 48 kHz |
| **Engine** | Lumen (Node 23 + headless Chrome 158 + Python 3.14 + ffmpeg 8) |
| **Evidence** | `out/experiments/*.json`, `out/audio/audio_report.json`, `out/reports/render_final.json` |
| **Reproduce** | `node tools/build.js`, `node tools/test.js --strict`, `bash experiments/run_all.sh` |
| **Report date** | 2026-12-22 |

Every number in this report was measured on the machine described in §2 unless it is explicitly labelled a **projection**. Where a measurement is weak (small sample, single run, proxy metric), the weakness is stated next to it.

---

## 1. Executive summary

**What was built.** A complete, reproducible pipeline that turns a declarative screenplay (`film/the_last_light.js`) into a finished short film: every one of the 1,884 frames is a code-generated SVG document rasterised by headless Chrome; all 14 spoken lines are synthesized locally with Flite and post-processed in code; the 78.5 s score, ambience beds and 26 sound effects are synthesized from oscillators, filters and noise; dialogue-keyed ducking and two-pass loudness normalisation are automated. A browser-based preview/inspection tool (*Lumen Studio*) renders the same frames live and plays the mastered soundtrack. A 36-check smoke test and nine experiment scripts (run in nine steps, plus a projection refresh) back the claims in this document.

**The ten findings that matter most.**

1. **SVG is a viable film format at this scale, but the browser's rasteriser — not the SVG generation — is the bottleneck.** Generating a full 1080p frame takes 5–7 ms in Node and 10–18 ms in the browser (`out/experiments/svg_profile.json`, `render_bench.json`). Capturing it as a 1080p JPEG takes 135–568 ms depending on the shot: **85–95 % of per-frame time** (`render_bench.json`). Any optimisation effort belongs on the raster/capture side, not on string building.
2. **SVG filters and CSS blend modes are the single largest controllable cost.** On `dawnFinale`, removing filters and blend modes cuts capture time by 53 % (`371.3 → 174.6 ms`); on `skyReveal` by 52.6 % (`609 → 288.6 ms`); on `whaleEncounter` by 41.3 % (`261.2 → 153.4 ms`). The effects are also what make the frames look good, so this is a genuine quality/cost trade-off, not free speed (ablation in `render_bench.json`).
3. **Parallel rendering saturates quickly on this class of machine.** On a 48-frame slice of the heaviest shot (`skyReveal`), 2, 3 and 4 Chrome workers gave 1.34×, 1.49× and 1.34× speed-ups over one worker on an 8-CPU / 3.3 GB RAM box — more processes mostly bought contention and paging (`worker_scaling.json`).
4. **The full 78.5 s film rendered in 596.0 s (≈ 10 min)**, of which 450.25 s was capture (4.18 fps effective with 2 workers, including subtitles) and ≈ 146 s was x264/AAC encoding. The static half-and-half frame split left worker 1 idle for the final 67.2 s (14.9 % of capture wall) because the second half of the film contains the heaviest shots. Output: 85,144,265 bytes, H.264 High 8.37 Mbps + AAC 320 kbps.
5. **Frames are bit-deterministic.** Across two fresh Chrome processes and repeated same-page renders, all 8 sampled timestamps produced identical SVG SHA-256 hashes and identical lossless PNG bytes (`determinism.json`). The text-bearing frames are the one portability caveat: with Lato/C059 replaced by fallback fonts, the subtitle frame changes on 86,335 pixels (4.16 %) and the end card on 132,007 (6.37 %), while a non-text control frame is byte-identical (`font_dependency.json`).
6. **Dialogue-keyed ducking is doing heavy, measurable work.** During the 47.9 % of the film occupied by dialogue, the raw music+ambience+SFX bed sits only +1.38 dB below the voice (effectively masking it); the ducked mix puts the bed 9.28 dB below the voice — a **+7.90 dB SNR gain** at cue level, with every one of the 14 cues landing between +7.65 and +10.50 dB (`ducking.json`).
7. **The mastered soundtrack hits its targets and is free of clipping**: −15.9 LUFS integrated (target −16), LRA 6.3 LU, −1.5 dBFS true peak; 0 clipped samples in the 24-bit master; mean dialogue SNR +9.2 dB. But it is **not bit-reproducible across build paths**: a fresh full build and a cached-stem build differ by ±1 LSB at 24-bit on 2.37 % of master samples. All 14 voice WAVs and all raw synthesized stems are byte-identical regardless of path (`audio_determinism.json`).
8. **Flite is usable for a multi-character cast only because of DSP.** Raw voices differ by 8.2 dB in RMS (`slt` −16.24 dBFS vs `kal16` −28.15 dBFS) and 71 Hz in median pitch (95.0–166.2 Hz). Pitch/tempo shifts, per-character EQ/compression and a comb/ring-mod/quantisation chain for Pip produce three distinct signatures (narrator F0 114.7 Hz, Mira 185.1 Hz, Pip 120.0 Hz with a 749 Hz spectral centroid vs 318–380 Hz) with plausible intelligibility — but **no speech recogniser was available, so intelligibility is not objectively verified** (`tts_voices.json`).
9. **Lip-sync is envelope-accurate but only approximate at word level.** Mouth amplitude follows a 30 Hz amplitude envelope from the real audio (correlation between the manifest envelope and the WAV RMS was 0.957–0.986 across all 14 cues, and every word timing is monotonic and inside its cue), but word boundaries come from independently synthesized per-word durations scaled to the line, not from forced alignment (`tts_voices.json`, §8). Treat it as stylised animation, not phoneme-accurate lip-sync.
10. **Video cuts land on the intended frame; the two designed non-cut transitions behave as designed.** On the decoded final MP4, hard cuts at 9.0, 20.5, 29.0 and 51.5 s are the largest frame-to-frame change on exactly the intended frame (0 ms offset). The 41.0 s "cut" is a white ignition flash peaking at 40.958 s on the gallery side; the 66.0 s cut is a fade through black (65.958–66.042 s). The ignition boom's low-band threshold onset is at 41.018 s (+18 ms, inside one 24 fps frame) (`av_sync.json`).

**The honest bottom line.** For a ≤ 10-minute short, a stylised 2D look, a handful of voices and offline rendering, "everything from code" works end to end and is reproducible. The approach is not a shortcut to a 90-minute feature: at the measured full-film rate a 90-minute film is a **projection** of ≈ 8.6 h of capture (≈ 14.4 h single-worker) and tens of gigabytes of temporary frames, before counting the hand-authored shot code, sound design and quality review that do not scale automatically (§11, §13).

---

## 2. Scope, environment and deliverables

### 2.1 Constraints

- **Visuals:** every frame is generated as an SVG document by code. No external images, textures, stock footage, bitmaps, `<image>`, `<foreignObject>`, `data:` URIs or network resources. Rasterisation happens only at the final Chrome screenshot step.
- **Voice:** every spoken line is synthesized from text at build time (Flite TTS via ffmpeg, then in-code DSP). No recorded, downloaded or cloned speech.
- **Music and SFX:** every sample is synthesized in Python/NumPy/SciPy from oscillators, filters, noise and code-written note lists; reverb impulse responses are synthetic.
- **Evidence:** every claimed limit in this report is tied to a measurement in `out/experiments/` or another file named in the text.

### 2.2 Reference machine and toolchain

| Component | Version / value |
|---|---|
| CPU / RAM / swap / disk | 8 logical CPUs · 3.3 GiB RAM · 2.0 GiB swap · 7.8 GiB free at render time |
| OS | Linux (Ubuntu userland, x86_64) |
| Node.js | v23.11.0 |
| Headless browser | Google Chrome 158.0.8127.107 (`/usr/bin/google-chrome`), launched by `playwright-core` 1.66 |
| ffmpeg | 8.0.1 (libx264, AAC, `flite`, `ebur128`, `loudnorm`, `rubberband`) |
| Python | 3.14 · numpy 2.3.5 · scipy 1.16.3 · Pillow · matplotlib |
| Fonts on the reference box | Lato, C059, Liberation Serif, DejaVu Sans (all system-installed) |
| Bundlers | esbuild 0.28 |

### 2.3 Deliverables

| Path | What it is |
|---|---|
| `out/the_last_light.mp4` | **The film.** 78.50 s, 1920×1080, 24 fps, H.264 High yuv420p + AAC 48 kHz stereo, 85,144,265 bytes |
| `studio/` + `tools/serve.js` | **Lumen Studio**: live SVG previewer with waveform timeline, subtitles, rate/mute, PNG/SVG export, deep links |
| `out/the_last_light.srt` | 14-cue subtitle file, CRLF, capped before the next cue |
| `out/poster.jpg` / `.png`, `out/stills/` | Poster (77.0 s, no subtitles) and 11 1920×1080 story stills |
| `out/audio/the_last_light_master.wav` | 24-bit 48 kHz stereo master; stems, voice WAVs, report and waveform data alongside |
| `out/experiments/*.json` | Raw evidence for every quantitative claim (9 experiment outputs, §4) |
| `docs/RESEARCH.md`, `README.md` | This report and the quick-start guide |

---

## 3. The film and the pipeline

### 3.1 The Last Light

**Logline.** When the lighthouse lamp goes dark, a young keeper and her floating robot restore the light with a fallen star — and discover who was searching for it.

**Cast and voices.**

| Character | Role | Voice | Treatment |
|---|---|---|---|
| Narrator | Framing voice, 2 cues | `awb` | Pitch 0.91, tempo 0.95, formants preserved, warm EQ, hall reverb (wet 0.26) |
| Mira | Keeper, 8 cues | `slt` | Pitch 1.10, tempo 1.04, formants shifted, presence EQ, small room (0.08) |
| Pip | Floating robot, 4 cues | `kal` | Pitch 1.20, tempo 1.09, formants shifted, bright EQ, robot DSP chain, small room (0.12) |
| Astra | Sky whale, silent | — | No TTS; sings through procedural whale-song synthesis |

**Structure (absolute seconds).**

| # | Scene | Label | Time | Shot(s) | Cues | SFX |
|---|---|---|---|---|---|---|
| 1 | The Dark Tower | EXT. THE CLIFFS — STORM DUSK | 0.00–9.00 | `stormWide` | 1 | 3 |
| 2 | The Keeper & The Robot | INT. LAMP ROOM — NIGHT | 9.00–29.00 | `lampRoomTalk` (9.0–20.5), `lampRoomLuma` (20.5–29.0) | 3 + 2 | 2 + 4 |
| 3 | The Climb | EXT. TOWER GALLERY — NIGHT | 29.00–41.00 | `galleryAction` | 3 | 5 |
| 4 | The Sky Whale | EXT. THE NIGHT SKY — CLEARING | 41.00–66.00 | `skyReveal` (41.0–51.5), `whaleEncounter` (51.5–66.0) | 1 + 3 | 7 + 3 |
| 5 | The Promise Kept | EXT. THE OPEN SEA — DAWN | 66.00–78.50 | `dawnFinale` | 1 | 2 |

Totals: **5 scenes, 7 shots, 14 dialogue cues (109 words, 180 viseme segments, 37.58 s of cue duration = 47.9 % of the film), 26 SFX events** in 16 types (thunder ×4, chime ×3, whale_song ×3, beep ×2, sparkle ×2, magic_shimmer ×2, and one each of title_boom, luma_enter, wind_gust, riser, ignition_boom, beam_ignite, clouds_part, whale_enter, whale_chirp, soft_chime).

The opening title card fades in over local 5.45–8.55 s inside `stormWide` (abs 5.45–8.55 s); the end card fades in at local 8.15 s inside `dawnFinale` (abs 74.15 s) and the film fades to black over the last second.

### 3.2 Architecture

```
 film/the_last_light.js  ── screenplay: cast, shots, dialogue, SFX, ambience
            │
            ▼
 tools/compile.js ──► out/timeline.base.json   absolute times, 1,884 frames @ 24 fps
            │
            ├──► src/audio/build_voice.py ──► out/audio/voice/cNN.wav + voice_manifest.json
            │       Flite (awb/slt/kal) → rubberband → EQ/compressor → Pip robot DSP
            │       → trim/normalise → 30 Hz envelope → approximate words + visemes
            │       │
            │       └─(tools/timeline.js re-attaches durations, envelopes, words to cues)
            │
            ├──► src/audio/build_audio.py ──► out/audio/the_last_light_master.wav
            │       score.py (80 bpm, D major) + instruments.py
            │       sfx.py (ambience beds + 26 events) + synth.py (oscillators, IR reverb)
            │       → 4 stems → dialogue-keyed ducking → two-pass loudnorm (−16 LUFS)
            │
            ├──► src/film/render.js  renderFrame(t, tl, opt) → complete SVG string
            │       shots.js (7 shot functions) + art/*.js (characters, props, FX)
            │       + engine/core.js (easing, noise, SVG helpers, camera)
            │       ├─► tools/render.js  Chrome workers → CDP JPEG → x264/AAC → MP4
            │       ├─► tools/still.js   poster + stills (PNG → JPEG)
            │       ├─► tools/srt.js     subtitles from the same cues
            │       └─► src/studio/main.js (esbuild) → Lumen Studio in the browser
            │
            └──► tools/build.js  orchestrates compile → voice → audio → studio → SRT
                                 → stills → render/mux → verify
```

**The core contract is a pure function of time:**

```js
renderFrame(t, tl, opt) -> string   // t = absolute seconds; opt = { subtitles, quality, finish }
```

- No DOM, no canvas, no filesystem, no network, no clock, no `Math.random`. Randomness comes only from seeded PRNGs (`mulberry32`) and deterministic hashes/noise (`hash`, `noise1`, `fbm1` in `src/engine/core.js`).
- The same function runs in Node (tests, profiling, SVG export), in headless Chrome workers (final render), in the still generator, and in the Studio. The Studio bundle and the render workers are built from the same source via esbuild.
- Global gradient/filter/clip definitions (`globalDefs()`) are cached once per process/page; each frame embeds them plus the active shot body and optional subtitles.

### 3.3 Code map

| Layer | Files (lines) | Notes |
|---|---|---|
| Screenplay | `film/the_last_light.js` (276) | Pure data: cast, scenes, shots, dialogue, SFX, ambience |
| Engine | `src/engine/core.js` (273), `timeline.js` (109) | Math/easing/noise/SVG helpers; screenplay compiler; voice-manifest attachment and overrun validation |
| Director layer | `src/film/shots.js` (1,135), `render.js` (110) | 7 shot functions, camera, performances, transitions; frame composer + subtitles |
| Art modules | `src/art/*.js` (~1,800 total) | `atmosphere`, `ocean`, `lighthouse`, `lamp`, `gallery`, `mira`, `pip`, `luma`, `whale` |
| Audio | `src/audio/*.py` (~2,800 total) | `synth.py`, `instruments.py`, `score.py`, `sfx.py`, `build_audio.py`, `build_voice.py` |
| Tools | `tools/*.js` (~800 total) | `compile`, `render`, `still`, `srt`, `serve`, `build`, `test`, `timeline` |
| Studio | `studio/index.html` (193), `src/studio/main.js` (764) → bundle 216.6 KB | Live preview, timeline, transport, export |

The film is deliberately **bespoke**: each of the seven shots is a hand-written function of local time, built from nine reusable art modules and a shared camera/effect vocabulary. That is what gives the short its variety (storm coast, lamp room, action climb, sky reveal, whale encounter, dawn), and it is also the main scaling limit (§11, L15): a feature needs more shot code, not just more render time.

---

## 4. How the evidence was produced

All experiments live in `experiments/` and write JSON into `out/experiments/`. `bash experiments/run_all.sh` runs all nine steps (roughly 8–12 minutes on the reference machine). The build orchestrator is independent: `node tools/build.js`.

| Experiment (script) | Output JSON | What it proves / measures |
|---|---|---|
| `exp_svg_profile.mjs` | `svg_profile.json` | SVG size, node/feature counts, generation time, purity flags, boundary checks, subtitle delta, 90-min projection |
| `exp_determinism.mjs` | `determinism.json` | SVG SHA-256 and PNG bytes across two fresh Chrome processes and same-page repeats |
| `exp_render_bench.mjs` | `render_bench.json` | Per-shot gen/DOM/capture split; capture formats; filters/blends ablation |
| `exp_worker_scaling.mjs` | `worker_scaling.json` (+ `out/reports/bench_w{1..4}.json`) | End-to-end 1–4 worker runs on a 48-frame slice of `skyReveal` |
| `exp_tts_voices.py` | `tts_voices.json` (+ raw WAVs in `tts_raw/`) | Five raw Flite voices on one line; per-cue processed stem metrics; master measurements |
| `exp_ducking.py` | `ducking.json` | Exact A/B of pre-duck vs ducked buses from identical stems; per-cue and per-scene |
| `exp_audio_determinism.py` | `audio_determinism.json` | Full voice + soundtrack rebuild: fresh vs cached-stem vs cached-stem again; byte and LSB comparison |
| `exp_font_dependency.py` | `font_dependency.json` (+ `fonts/`) | Pixel difference of text frames under default, DejaVu-only and no-font fontconfig environments |
| `exp_av_sync.py` | `av_sync.json` | All 1,884 decoded frames' luma/diffs vs planned transitions; audio band onsets; blank runs |
| `exp_svg_profile.mjs` (rerun) | `svg_profile.json` → `projection.measured_final` | Refreshes the projection block after the final render stats exist |

**Measurement hygiene and caveats.**

- Timing benchmarks use the median of 5 warm-up-excluded renders per shot on a single page (`render_bench.json`), so they measure steady-state single-process cost and exclude page launch, bundle build and font warm-up.
- Format comparison is the mean of 4 timestamps, one capture each — a small sample. Differences of a few percent are within noise and are reported as "not faster here", not as a law.
- Worker scaling uses 48 frames per configuration, so per-worker frame counts are small (48, 24, 16, 12) and tail effects are proportionally large. It also includes encode time in the wall figure.
- Audio A/B uses identical stems with the mixer's own bus gains; levels are pre-master so loudnorm affects both sides equally.
- A/V sync reads 160×90 decoded frames from the final MP4 (one frame = 41.7 ms) and a band-passed 12 ms RMS envelope for the audio onset. Onsets are intentionally not sample-exact.
- No speech recogniser, listening panel or human audience study was available; all voice/audio quality statements are signal measurements, not perceptual ones.

---

## 5. The SVG engine: what the frames are made of

### 5.1 Size and structure

Profile at eight timestamps (`svg_profile.json`; one frame each, generation timed as median over repeated calls in Node):

| Frame (t) | SVG KB | Nodes | Ellipse / circle / line / path / rect / g | Gradients (defs) | `<text>` | Filter refs | CSS drop-shadow | Blend uses | Opacity attrs |
|---|---|---|---|---|---|---|---|---|---|
| `stormWide` (3 s) | 142.6 | 1,472 | 555 / 17 / 363 / 77 / 76 / 171 | 45 | 2 | 2 | 2 | 0 | 787 |
| `lampRoomTalk` (13 s) | 154.6 | 1,808 | 588 / 198 / 145 / 188 / 175 / 256 | 54 | 0 | 28 | 0 | 7 | 777 |
| `lampRoomLuma` (24 s) | 159.0 | 1,856 | 588 / 211 / 153 / 191 / 176 / 262 | 57 | 1 | 28 | 1 | 7 | 809 |
| `galleryAction` (35 s) | 174.7 | 1,886 | 591 / 130 / 302 / 198 / 142 / 251 | 57 | 0 | 4 | 0 | 3 | 906 |
| `skyReveal` (45 s) | 191.5 | 1,929 | 752 / 379 / 151 / 93 / 101 / 227 | 48 | 0 | 87 | 0 | 5 | 1,131 |
| `whaleEncounter` (56 s) | 182.8 | 1,810 | 295 / 612 / 65 / 262 / 57 / 178 | 72 | 2 | 125 | 2 | 4 | 1,166 |
| `dawnFinale` (70 s) | 164.8 | 1,862 | 355 / 472 / 63 / 275 / 99 / 216 | 80 | 2 | 85 | 2 | 7 | 1,008 |
| end card (77 s)* | 150.6 | 1,686 | 352 / 291 / 65 / 277 / 99 / 218 | 80 | 4 | 60 | 0 | 7 | 825 |

\* At t = 77 s the profile's `shotMatches` flag is `false` only because the probe labelled the expected kind "dawnFinale (end card)" while the timeline (correctly) still reports shot kind `dawnFinale`; the end card is an overlay inside that shot, not a separate shot. Node counts include gradient stops (151–260) and `<defs>`; the film draws with roughly 1,300–1,600 visible primitives per frame.

Observations:

- **A frame is compact:** 143–191 KB of markup, 1.5–1.9 k nodes, 45–80 gradients. Generation is **4.3–7.0 ms** in Node (median per sampled frame; 4.34 ms for the end card, 6.99 ms for `galleryAction`).
- **Purity holds:** none of the sampled frames contain `<image>`, `data:` URIs or `<foreignObject>`; the only `<mask>` is one in `skyReveal`; all resource references are internal `url(#id)`.
- **Effects are concentrated:** `skyReveal`, `whaleEncounter` and `dawnFinale` carry 87, 125 and 85 filter references and 5, 4 and 7 `mix-blend-mode` uses; `stormWide` and `galleryAction` carry only 2 and 4 filter references. The gradient-heavy character art uses few filters; the sky/whale/dawn glow layers use many.
- **Boundaries resolve cleanly:** at each of the seven shot start times the active shot matches the timeline; `all_boundaries_ok: true`.
- **Subtitles are cheap and local:** inside cue `c01`, subtitles add 839 bytes (142,680 vs 141,841); outside any cue the output is byte-identical with subtitles on or off.

### 5.2 Determinism

`exp_determinism.mjs` renders eight timestamps (`1.5, 13, 24.5, 36.5, 45, 56, 70, 77 s`) in two separate fresh Chrome processes, twice each, plus an extra repeat in the same page, comparing SVG strings by SHA-256 and lossless PNG screenshot bytes:

| Check | Result |
|---|---|
| SVG identical across processes | 8 / 8 |
| PNG bytes identical across processes | 8 / 8 |
| SVG identical on same-page repeat | 8 / 8 |
| PNG identical on same-page repeat | 8 / 8 |
| Subtitle toggle changes SVG at timestamps inside a cue | yes at 1.5, 24.5, 36.5, 56, 70 s; no subtitle active at 13, 45, 77 s (correct) |

This is a strong result for a string-based renderer: there is no hidden state, no time-dependent seeding, no DOM measurement in the frame path. It is **same-machine, same-browser determinism**; cross-platform determinism is limited by fonts (§5.3) and by browser-dependent filter/blend rasterisation, which was not tested across versions or GPUs.

### 5.3 The system-font dependency (and its measured size)

Titles, end-card copy and subtitles are SVG `<text>` elements using system font stacks: `'Lato'` for overlines, credits and subtitles; `'C059', 'Liberation Serif', serif` for the main title. Everything else in the film is vector geometry. To measure the exposure, `exp_font_dependency.py` rendered the same generated HTML in headless Chrome under three fontconfig environments: the default system set, a directory containing only DejaVu + Liberation Serif (a typical Linux box without Lato/C059), and an empty font directory. The same SVG was used in all three.

| Frame | Default vs DejaVu/Liberation only | Default vs no fonts |
|---|---|---|
| Subtitle frame (t = 2.5 s) | 86,335 differing pixels (4.16 % of 2,073,600); diff bbox x 22–1619, y 782–1009 | 68,792 px (3.32 %) |
| End card (t = 77 s) | 132,007 px (6.37 %); diff bbox x 390–1517, y 380–711 | 128,354 px (6.19 %) |
| `skyReveal` control (t = 45 s, no text) | **0 px, byte-identical** | **0 px, byte-identical** |

The subtitle diff region is larger than the glyphs because the dark scrim bar behind the subtitle is sized from the line's character count, and fallback glyph widths change the perceived layout. None of this breaks the film on another machine — fallback fonts render legibly — but it means the exact bytes (and the title design) depend on which fonts are installed. Embedding subsetted fonts as vector outlines would remove the dependency; that was not implemented.

### 5.4 Character rigs, performance and lip-sync in the frame function

- **Mira, Pip, Luma and the whale** are parameterised vector rigs driven by time and a few state inputs (walk-cycle phase, reach, float bob, blink schedule from `hash`, look direction, speech envelope, viseme shape). Blinks come from a deterministic pseudo-random schedule; body motion is built from eased tracks and sine layers; no physics or skeletal solver is used.
- **Camera** is a single wrapper (`camera(content, {cx, cy, zoom, t})`) applying parallax, zoom and optional roll/shake to a grouped world; each shot picks its own move (slow push in the storm, gentle drift in the lamp room, tilt during the climb, rising reveal in the sky, pull-back at dawn).
- **Lip-sync in the frame:** `speechAt(ctx, speaker)` looks up the active cue for the speaker, samples the cue's 30 Hz amplitude envelope at the current time to drive mouth opening, and picks a viseme shape from `cue.words[].vis` when the time falls inside a word. If the speaker is not talking, the mouth shape is `null`. The same function tells the shot whether a character is talking at all.
- The pipeline therefore needs no audio analysis in the browser: all timing data is baked into `voice_manifest.json`, attached to the timeline by `tools/timeline.js`, and bundled as part of the frame runtime.

---

## 6. Rendering: where the time goes

### 6.1 The render worker loop

Final frames come from headless Chrome (`tools/render.js`):

1. A worker launches Chrome with `--no-sandbox --disable-dev-shm-usage --force-color-profile=srgb --hide-scrollbars` and background-throttling disabled, at a 1920×1080 viewport, device scale 1.
2. For each frame index `i` it computes `t = i / fps`, calls `renderFrame(t, {subtitles})` inside the page, injects the SVG into `#stage.innerHTML`, and waits one `requestAnimationFrame`.
3. It calls CDP `Page.captureScreenshot` with `{format: 'jpeg', quality: 95, optimizeForSpeed: true, captureBeyondViewport: false}`, decodes the base64 response and writes `out/frames/f_000123.jpg`.
4. After all workers finish, ffmpeg encodes `-framerate 24 -i f_%06d.jpg` with libx264 CRF 15, preset slow, High profile, yuv420p, bt709, GOP 48, `-bf 2`, muxes AAC 320 kbps from the mastered WAV, and writes `+faststart`.

Subtitles are burned into the JPEG in the SVG itself (not by ffmpeg), so the Studio, stills and film share one subtitle implementation.

### 6.2 Per-shot cost breakdown

Medians of 5 renders after a warm-up render (`render_bench.json`; 1920×1080, JPEG q95, subtitles off for the bench):

| Shot (t) | SVG gen ms | DOM + rAF ms | Capture ms | Total median ms | Total mean ms | JPEG KB | SVG KB | Capture share |
|---|---|---|---|---|---|---|---|---|
| `stormWide` (3.0) | 10.9 | 11.9 | 135.4 | **158.7** | 160.4 | 211.8 | 139.2 | 85.3 % |
| `lampRoomTalk` (13.0) | 10.4 | 12.8 | 206.2 | **231.2** | 246.2 | 322.8 | 151.0 | 89.2 % |
| `lampRoomLuma` (24.5) | 10.1 | 13.9 | 270.8 | **310.4** | 290.3 | 338.7 | 155.4 | 87.2 % |
| `galleryAction` (36.5) | 11.3 | 13.6 | 191.7 | **222.0** | 223.0 | 266.9 | 168.7 | 86.4 % |
| `skyReveal` (45.0) | 18.3 | 17.1 | 568.1 | **600.6** | 597.2 | 222.4 | 186.9 | 94.6 % |
| `whaleEncounter` (56.0) | 12.2 | 13.6 | 211.0 | **237.5** | 248.7 | 292.7 | 178.5 | 88.8 % |
| `dawnFinale` (70.0) | 10.7 | 11.7 | 304.1 | **326.2** | 345.5 | 296.4 | 161.0 | 93.2 % |
| `dawnFinale` end card (77.0) | 13.3 | 14.2 | 232.2 | **259.9** | 274.8 | 251.2 | 147.1 | 89.3 % |

Reading the table:

- **Capture dominates everywhere (85–95 %).** String generation + DOM insertion + a frame wait together take 22–35 ms; everything else is Chrome rasterising and encoding the screenshot.
- **`skyReveal` is the outlier (600.6 ms, 568.1 ms in capture)**, 2–4× the other shots. It combines the most nodes (1,929), the largest SVG (186.9 KB), 87 filter references, 5 blend layers, an animated cloud/star field and a full-screen mask. `whaleEncounter` has more filter references (125) but fewer blend uses and nodes, and costs 237.5 ms.
- Cost does **not** track SVG size or node count alone: `stormWide` (139.2 KB, 1,472 nodes) is the cheapest (158.7 ms); `galleryAction` (168.7 KB, 1,886 nodes, 4 filter refs, 3 blends) costs 222 ms; `dawnFinale` (161 KB, 1,862 nodes) costs 326.2 ms because of 85 filter refs and 7 blends. **Effect layers, not geometry count, are the differentiator.**
- JPEG size (212–339 KB) is loosely related to visual complexity but not to capture time (`skyReveal` is 222.4 KB yet slowest).

### 6.3 Capture format

Mean of 4 timestamps (13, 45, 56, 70 s), one capture per format (`render_bench.json`):

| Format / options | Mean total ms | Mean capture ms | Mean size KB | vs JPEG q95 size |
|---|---|---|---|---|
| JPEG q95, `optimizeForSpeed` | **354.8** | 326.1 | 283.9 | — |
| JPEG q80, `optimizeForSpeed` | 379.8 | 353.9 | 129.9 | −54.2 % |
| JPEG q60, `optimizeForSpeed` | 375.7 | 349.3 | 87.6 | −69.1 % |
| PNG, `optimizeForSpeed` | 444.5 | 418.5 | 1,614.0 | +468 % |
| PNG, default (optimised compression) | 711.6 | 685.8 | 1,027.6 | +262 % |

**Honest reading.** Lowering JPEG quality cuts bytes dramatically (q80 −54 %, q60 −69 %) but did **not** make capture faster in this setup; the means were 5.9–7.0 % *higher* than q95. That is counter-intuitive and the sample is small (4 frames, one capture each, no repeats), so the defensible conclusion is narrower than "quality does not affect speed": **at these settings bytes were not the bottleneck, and there is no evidence here that lowering JPEG quality speeds up capture.** PNG is clearly worse for the pipeline (slower and 3.6–5.7× larger), even with `optimizeForSpeed`; default PNG is the slowest option at 711.6 ms. JPEG q95 was kept because compression artifacts in dark gradients are the enemy of this film's look, and q95's byte volume (≈ 0.5 GB per minute of film) is manageable.

### 6.4 Where the milliseconds go inside a shot: effects ablation

Capture-only timings (ms) for three heavy shots, stripping effects from the generated SVG without changing layout (`render_bench.json`; single timed render per variant, so treat differences under ~10 % as noise):

| Shot | Full | No filters | No blend modes | No filters + no blends | Flat colour frame |
|---|---|---|---|---|---|
| `skyReveal` (45 s) | 609.0 | 531.0 (−12.8 %) | 438.3 (−28.0 %) | 288.6 (−52.6 %) | 37.0 (−93.9 %) |
| `whaleEncounter` (56 s) | 261.2 | 190.7 (−27.0 %) | 220.2 (−15.7 %) | 153.4 (−41.3 %) | 31.8 (−87.8 %) |
| `dawnFinale` (70 s) | 371.3 | 288.6 (−22.3 %) | 180.5 (−51.4 %) | 174.6 (−53.0 %) | 33.4 (−91.0 %) |

- Removing **both** filter references (`filter="url(#…)"`, CSS `filter:`) and `mix-blend-mode` declarations saves **41–53 %** of capture time on these three shots.
- The two effect families trade places by shot: `skyReveal` is blend-heavy relative to its filters (filters alone −12.8 %, blends alone −28.0 %); `whaleEncounter` is filter-heavy (filters alone −27.0 %, blends alone −15.7 %); `dawnFinale` is dominated by its 7 blend layers (−51.4 % with blends removed alone).
- Even with all filters and blends gone, the remaining vector scene still costs **153–289 ms** versus **32–37 ms** for a flat colour frame. That residual is geometry, gradients, opacity compositing and JPEG/texture size — so filters are the biggest lever, not the only one.
- Caveat: the "no filters / no blends" variants strip effect declarations from the markup, so JPEG bytes also change slightly (e.g. `skyReveal` 224.5 → 237.0 KB with no effects). The timing difference is therefore the net effect of rendering *and* encoding a different image.

### 6.5 Parallel workers

`exp_worker_scaling.mjs` runs the real `tools/render.js` end-to-end on 48 consecutive frames of `skyReveal` (41–43 s, subtitles off, JPEG q95, 1080p), 1 to 4 workers (`worker_scaling.json`):

| Workers | Frames each | Capture s | Effective fps | Speed-up vs 1w | Avg ms / frame / worker | Wall incl. encode s |
|---|---|---|---|---|---|---|
| 1 | 48 | 24.77 | 1.94 | 1.00× | 492.1 | 30.8 |
| 2 | 24 + 24 | 18.45 | 2.60 | 1.34× | 690.5 (678.7 / 702.2) | 24.2 |
| 3 | 16 × 3 | **16.55** | **2.90** | **1.49×** | 895.6 (893.3 / 891.6 / 902.0) | 22.5 |
| 4 | 12 × 4 | 18.44 | 2.60 | 1.34× | 1,280.2 (1,263.6–1,319.3) | 25.0 |

- **Scaling stops at 3 workers on this slice, and 4 workers are as slow as 2.** Going 1 → 2 workers raises per-worker frame time from 492 ms to 690 ms (×1.40); 3 workers to 896 ms (×1.82); 4 workers to 1,280 ms (×2.60). With 8 logical CPUs, four Chrome instances plus the parent process compete for cores and for 3.3 GB of RAM (2 GB swap); the experiment note flags swap/reclaim at 4 workers. There is also a tail effect: 48 frames split 12 ways means each worker gets only a dozen frames.
- **2 workers were chosen for the final film** as the safe point on a memory-tight machine; 3 workers would likely have been a little faster on the full film, but that was not tested at full length.
- **Do not mix the slice rate with the full-film rate.** The `skyReveal` slice runs at 2.60 fps with 2 workers because every frame is near the worst case. The full film averages 4.18 fps with 2 workers because most shots are 1.6–2.5× cheaper than `skyReveal`.

### 6.6 The final render

From `out/reports/render_final.json` and the render log (`/tmp/opencode/render_final.log`):

| Metric | Value |
|---|---|
| Frames / fps / resolution | 1,884 / 24 / 1920×1080, JPEG q95, subtitles burned in |
| Workers | 2, static split `[0, 942)` and `[942, 1884)` |
| Capture wall | 450.25 s → **4.18 fps effective** |
| Worker 1 (frames 0–941, storm → mid-whale) | 381.5 s wall; avg 405.0 ms/frame; p50 395.6; p95 694.4 |
| Worker 2 (frames 942–1883, late whale → dawn) | 448.7 s wall; avg 476.3 ms/frame; p50 410.1; p95 777.8 |
| Worker 1 idle at the end | **67.2 s** (14.9 % of capture wall) |
| Encode + mux (ffmpeg, x264 CRF 15 slow + AAC 320k) | ≈ 145 s (ffmpeg log `elapsed 0:02:25.22`) |
| Total render time | **596.0 s** |
| Output | 85,144,265 bytes; 78.500 s; 8,677,122 bps overall (video 8,365,656; audio 306,105) |
| Video stream | H.264 High, yuvj420p, 1920×1080, 24/1 fps, 1,884 frames; 45 I / 670 P / 1,169 B frames; 8,365.59 kb/s |
| Audio stream | AAC LC, 48 kHz stereo, 320 kb/s nominal (306,105 bps actual), 3,681 frames |
| Temp frames | ≈ 530 MB of JPEG (1,884 × 283.9 KB mean from the format bench; directory cleaned after mux) |

Two scheduling facts are worth separating:

- **Load imbalance.** Worker 2 got the heavier half (sky, whale, dawn) and finished 67.2 s after worker 1. With a shared frame queue or interleaved assignment, capture would have been bounded by total work / 2 ≈ (381.5 + 448.7)/2 ≈ 415 s instead of 448.7 s, saving an estimated ~33 s (7 %). This is an estimate from the two measured wall times, not an implemented result.
- **Encode is serial after capture.** ffmpeg ran after all workers finished, adding ≈ 146 s (24.5 % of total). Piping frames to ffmpeg while capture runs, or running encode on spare cores, could hide most of that on a machine with more headroom; on this 8-CPU box the capture phase already uses several cores.

### 6.7 What the render rate implies at feature length (projections)

Everything in this subsection is a **projection from measured rates, not a measurement at feature length** (`svg_profile.json → projection`; extra arithmetic noted):

| Basis | 90-minute film (129,600 frames) |
|---|---|
| 1 worker at 0.4 s/frame (projection constant in `exp_svg_profile.mjs`) | 14.4 h capture |
| 2 workers at the measured full-film effective rate (4.18 fps) | **8.6 h** capture |
| 2 workers if the whole film were as heavy as `skyReveal` (2.60 fps, measured on the slice) | 13.85 h capture |
| Temp frames at 200 KB average (projection) | 25.2 GB (measured-like average from the format bench was 284 KB → 36.8 GB) |
| Final file at the measured video bitrate (8.37 Mbps × 5,400 s) | ≈ 5.65 GB (content-dependent; CRF 15 on 90 min of this visual density) |

Even the optimistic row is a single overnight-class job on one machine for capture alone (plus encoding, audio, authoring and review). That is the good news: render time is not the wall for a feature. The wall is the next section's L15 — every shot, character pose, score section and sound cue in this film was authored specifically for it.

---

## 7. Audio: every sample from code

### 7.1 Voice pipeline

`src/audio/build_voice.py` (about 11 s for all 14 cues):

1. **TTS:** ffmpeg's `flite` source (`flite=textfile=…:voice=…`) synthesizes each line to 48 kHz mono. Voices used: `awb` (narrator), `slt` (Mira), `kal` (Pip).
2. **Character transform:** ffmpeg `rubberband` filter for pitch/tempo (`pitchq=quality`), with formants preserved for the narrator and shifted for Mira/Pip; then per-character `highpass` + peaking-EQ bands + `acompressor`:
   - Narrator: pitch 0.91, tempo 0.95; HP 55 Hz, +2.2 dB @ 130 Hz, −1.4 dB @ 420 Hz, +1.2 dB @ 3 kHz, compressor 3:1.
   - Mira: pitch 1.10, tempo 1.04; HP 130 Hz, +1.8 dB @ 300 Hz, +1.6 dB @ 4.3 kHz, compressor 2.5:1.
   - Pip: pitch 1.20, tempo 1.09; HP 170 Hz, +1.5 dB @ 1.8 kHz, compressor 3:1.
3. **Pip's robot chain (NumPy):** three comb delays (2.6/5.2/8.1 ms at gains 0.26/0.15/0.08), shallow 61 Hz ring modulation (17 %), 190–7,200 Hz band-pass, a quiet 932 Hz bell gated by the speech envelope (3.5 %), soft saturation and 12-bit quantisation.
4. **Trim and level:** speech-activity trim (35 ms pre, 90 ms post, 6 ms fades), RMS-targeted gain (target 0.115, peak limit 0.90), gentle tanh limiting.
5. **Timing manifest:** a 30 Hz RMS envelope (smoothed, 93rd-percentile normalised, 0.68 power), speech start/end, and approximate word + viseme timings (§8).

### 7.2 What the raw Flite voices are like

The same 14-word opening line synthesized with all five built-in Flite voices (`exp_tts_voices.py`, raw 48 kHz mono, no processing; `tts_voices.json`):

| Voice | Dur s | Active s | Median F0 Hz | F0 IQR Hz | Centroid Hz | wpm | RMS dBFS | Peak dBFS | Crest dB | Voiced frac | Lead sil s | Trail sil s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `awb` | 4.95 | 4.64 | 124.5 | 19.2 | 398.2 | 181.0 | −20.84 | −4.45 | 16.38 | 0.720 | 0.231 | 0.072 |
| `kal` | 4.97 | 4.63 | 95.0 | 12.3 | 583.6 | 181.4 | −19.92 | −2.05 | 17.87 | 0.539 | 0.213 | 0.125 |
| `kal16` | 4.88 | 4.55 | 95.2 | 12.6 | 642.1 | 184.6 | −28.15 | −10.74 | 17.41 | 0.537 | 0.213 | 0.113 |
| `rms` | 5.21 | 4.83 | 104.0 | 14.4 | 537.5 | 173.7 | −21.50 | −6.45 | 15.06 | 0.705 | 0.172 | 0.203 |
| `slt` | 4.74 | 4.37 | 166.2 | 10.3 | 290.5 | 192.1 | −16.24 | −4.27 | 11.97 | 0.842 | 0.202 | 0.160 |

What this shows:

- **Pitch range is narrow and fixed by voice:** 95.0 Hz (`kal`/`kal16`) to 166.2 Hz (`slt`), with tight F0 IQRs (10–19 Hz). Only five voices exist; there is no emotion, age or accent control, and no way to alter speaking rate at synthesis time — all variation has to come from `rubberband` and text punctuation.
- **Raw levels vary by 8.2 dB in RMS** (`kal16` −28.15 vs `slt` −16.24 dBFS) and **by 8.7 dB in peak**, so per-cue normalisation is mandatory. `kal16` is also spectrally brighter (642 Hz centroid) and quieter, which is why `kal` (583.6 Hz, −19.92 dBFS) was chosen as Pip's base; `kal16` would have needed extra gain and still differs in timbre.
- **Leading/trailing silence is ~0.2 s per clip** (0.17–0.23 s lead, 0.07–0.20 s trail), plus internal pauses; trimming is required before placing cues to the screenplay's `at` times.
- **Raw TTS has zero clipping** and high crest factors (12–18 dB); the compressor and soft limiter in the character chain and the final normalisation handle that.
- **No objective intelligibility result.** No ASR or speech-quality model is installed in this environment, and none was run. "Understandable" here rests on the design (mild pitch/tempo shifts, formant preservation for the narrator, shallow modulation for Pip) and my own inspection of the audio, not on a recognition score or listener test.

### 7.3 The processed cast and per-cue measurements

Per-character summary of the final stems (`tts_voices.json → character_summary`):

| Character | Voice | Cues | Median F0 Hz | Mean centroid Hz | Mean wpm | Max peak dBFS | Clipped samples |
|---|---|---|---|---|---|---|---|
| Narrator | `awb` | 2 | 114.7 | 318.4 | 193.9 | −4.66 | 0 |
| Mira | `slt` | 8 | 185.1 | 379.7 | 200.9 | −6.32 | 0 |
| Pip | `kal` | 4 | 120.0 | 749.4 | 142.5 | −3.51 | 0 |

Pip's robot chain raises the spectral centroid to roughly double Mira's while keeping F0 low (the 61 Hz ring-mod and pitch shift interact; the per-cue F0 IQR for Pip is wide — 42–223 Hz — because the autocorrelation tracker catches the ring-mod/comb structure, another reason to treat F0 as a rough descriptor rather than a perceptual truth). Every cue is normalised to about −19 dBFS RMS (range −19.15 to −20.28); peak levels range −9.98 dBFS (Mira's one-word "Whoa.") to −3.51 dBFS (Pip's longest line). The full 14-cue table is in Appendix B.

**Voice reproducibility:** rebuilding all 14 WAVs from scratch produced 14/14 byte-identical files, including across the initial build and the `audio_determinism.json` rebuild (Flite + deterministic DSP + deterministic normalisation).

### 7.4 Music, ambience and SFX

- **Score (`src/audio/score.py`):** an original, code-written score at 80 bpm (beat = 0.75 s) in D major. Sections follow the film: D-minor drone, tremolo bed and title braam in the storm (0–9 s); warm pads, music box and soft bass in the lamp room (9–20.5 s); wonder arpeggios over G → Em9 → A7sus4 (20.5–29 s); eighth-note ostinato, timpani and an ignition fanfare into 41 s; full theme over D–G–Bm–A in the sky reveal (41–51.5 s); tender pads, sparse celesta and harp rolls with the whale (51.5–66 s); theme reprise, cadence and a D-major bloom at the end card (66–78.5 s). Sections change at absolute timestamps — the score is authored to the timeline by hand, not generated by a composition algorithm.
- **Instruments (`instruments.py`):** celesta, glockenspiel, music box, mallet/pluck family, string pads (detuned saw stacks), bowed strings with vibrato, horn, formant-filtered choir, bass, timpani, tom, shaker, tick and clap/snare — all built from PolyBLEP oscillators, additive harmonics, filtered noise and envelopes in `synth.py`, with a synthetic convolution reverb (seeded impulse response, `make_ir`).
- **Ambience (`sfx.py`):** per-scene beds from rain, wind, waves and room tone with crossfades (storm: rain 0.82, wind 0.6, waves 0.85, `seaStorm: true`; lamp room: rain 0.3, wind 0.22, roomTone 0.22, `muffle: true`; gallery: rain 0.85, wind 0.8, waves 0.3; sky: wind 0.22, airy 0.5, waves 0.16; dawn: waves 0.42, airy 0.25). Crossfades, stereo decorrelation and slow LFOs are seeded.
- **SFX (`sfx.py`):** 26 events from 16 generators — thunder (filtered noise bursts with low rumble), booms (pitch-dropping sine + noise + optional braam), wind gust, riser, beep, chime, soft chime, sparkle, magic shimmer, Luma's arrival, beam ignite, clouds part, whale enter/chirp/song (gliding harmonic voices with vibrato and breath noise, seeded). `title_boom` (at 5.45 s) and `ignition_boom` (at 41.0 s) are routed to a separate **impacts bus** that is never ducked and does not overlap a dialogue body.
- **Synthesis determinism:** raw synthesized stems (`ambience_raw`, `music_raw`, `sfx_raw`) were byte-identical across fresh rebuilds (`audio_determinism.json`). Wall time for the full soundtrack without stem cache was 52.5–60.4 s across runs; with `--use-cache`, 10.8–13.7 s.

### 7.5 Mixing and dialogue-keyed auto-ducking

The mixer composes voice (EQ + per-character synthetic reverb), music, ambience and SFX. Music is first normalised to a reference RMS (bus scaling: music −6.4 dB, SFX −2.2 dB, ambience 0 dB). Ducking is keyed to dialogue, not to a broadband VAD:

1. `active_mask` = samples between `cue.start + 0.02 s` and `cue.end − 0.02 s` for every cue, using the cue durations from the voice manifest (i.e. **the full cue span**, including any pauses inside a line).
2. The mask is dilated by 0.26 s (bridging gaps under 0.26 s and adding ≈ 0.13 s pre/post-roll), shifted 0.10 s earlier for extra pre-roll, and smoothed with a 0.16 s Gaussian, clipped at 1.0 after ×1.12.
3. For each bed bus (music cap −29.4 dBFS, ambience cap −33.0 dBFS, SFX cap −30.0 dBFS, floor −20 dB / −18 dB for SFX), the mixer computes the gain needed to keep a 0.24 s short-term RMS under the cap, smooths that gain with a 0.14 s Gaussian, and applies `g_eff = g_smooth ** activity_envelope`. So the bed is reduced only as much as needed to hit the cap, and only while speech is active.
4. Impacts are added back **after** ducking.

Measured effect (exact A/B on identical stems; `ducking.json`; RMS over each cue body from start+0.08 s to end−0.05 s; pre-master levels):

| Scope | Voice dBFS | Bed raw dBFS | Bed ducked dBFS | SNR raw | SNR ducked | Gain |
|---|---|---|---|---|---|---|
| **During speech overall** (47.9 % of film) | −17.19 | −18.57 | −26.46 | **+1.38 dB** | **+9.28 dB** | **+7.90 dB** |
| Cue range (14 cues) | −17.99 … −15.83 | −24.47 … −14.66 | −28.04 … −24.94 | −2.06 … +6.53 dB | **+7.65 … +10.50 dB** | +3.57 … +11.05 dB |

Scene-wide bed reduction (including non-speech stretches, hence smaller than cue-level numbers):

| Scene | Music raw → ducked | Ambience raw → ducked | SFX raw → ducked | Bed raw → ducked | Bed reduction |
|---|---|---|---|---|---|
| storm | −20.82 → −22.79 | −25.10 → −30.08 | −23.99 → −24.26 | −18.18 → −20.04 | +1.86 dB |
| lamp_room | −22.82 → −26.24 | −31.84 → −32.89 | −26.83 → −32.81 | −20.97 → −24.68 | +3.71 dB |
| gallery | −17.45 → −19.23 | −27.22 → −29.99 | −25.77 → −28.42 | −16.45 → −18.37 | +1.92 dB |
| sky | −17.39 → −18.94 | −32.85 → −33.37 | −20.35 → −20.96 | −15.49 → −16.68 | +1.18 dB |
| dawn | −16.85 → −18.47 | −30.22 → −30.73 | −21.40 → −23.93 | −15.39 → −17.18 | +1.79 dB |

Interpretation:

- **Without ducking the film would be badly masked.** In the raw mix the dialogue is only +1.38 dB above the bed on average, and six cues are actually *below* the bed (c05 −0.89, c08 −0.85, c10 −1.70, c11 −2.06, c14 −1.34 dB; c07 +1.15). After ducking, the worst cue is +7.65 dB and the best +10.50 dB.
- The strongest ducker action lands in the sky scene (c10–c12), where the score is loud and the whale-song/beam SFX are present: reductions of 9.35–10.42 dB on those cue bodies. The largest single-cue reduction is c14 (+11.05 dB, narrator over the dawn score).
- **Limits of this design.** Ducking is keyed to cue spans, not to detected speech: a cue whose WAV had long silent padding would keep the bed ducked through the silence. Cues are trimmed tightly here (leading silence 0.0–0.03 s, trailing 0.04–0.08 s per cue stats), so the waste is small, but it is structural. The numbers prove level separation, not perceived clarity; no listening test was run.

### 7.6 Loudness mastering

- Premaster peak was 1.057 (above full scale) and was scaled to 0.94 before mastering; fades of 0.12 s (in) and 0.55 s (out) are applied.
- Two-pass `loudnorm` (`I = −16 LUFS`, `TP = −1.5 dBFS`, `LRA = 11`): pass 1 measured input −14.95 LUFS, TP −0.49 dBFS, LRA 6.20, target offset −0.44; pass 2 (`linear=true`) reported output −15.88 LUFS, TP −1.59 dBFS, LRA 5.70. Final `ebur128` measurement: **I = −15.9 LUFS, LRA = 6.3 LU, TP = −1.5 dBFS** (`audio_report.json`).
- Master file: 3,768,000 samples (78.5 s), 48 kHz stereo, 24-bit; sample peak −2.45 dBFS, RMS −19.05 dBFS, 0 clipped samples, fraction below −60 dBFS = 1.42 %. Momentary loudness (400 ms, 782 readings): median −16.5 LUFS, p10 −23.2, p90 −13.3, **max −10.0 LUFS at 39.9 s** — the riser into the ignition. That is a deliberate dramatic peak, 6 LU above the target; the integrated target is still met because it is brief.
- The final MP4's audio stream re-encodes the master to AAC 320 kbps; the MP4's true-peak/loudness after AAC was not separately re-measured (the master is the reference).

### 7.7 Audio reproducibility: fresh vs cached stems

`exp_audio_determinism.py` runs the whole audio build three ways — fresh without stem cache (float64 stems straight from synthesis), from cache (the mixer saves `cache_*.npy` as float32 and reloads/casts them to float64), and from cache a second time:

| Comparison | Result |
|---|---|
| All 14 voice WAVs (initial vs fresh rebuild) | **14/14 byte-identical** |
| Fresh vs cached: all 25 WAVs | 18/25 byte-identical; the 7 non-identical are the mix/duck product stems, premaster and master |
| Fresh vs cached: master | differs on 178,920 of 7,536,000 samples (**2.37 %**), every difference exactly **±1 LSB at 24-bit** (1.19 × 10⁻⁷ FS), RMS difference 1.84 × 10⁻⁸ FS |
| Fresh vs cached: premaster | 202,030 samples differ (2.68 %), max ±1 LSB |
| Fresh vs cached: `stems/voice.wav` | 266 samples differ at 16-bit (±1 LSB) |
| Cached run 1 vs cached run 2 | **all 30 compared files byte-identical** (including JSON apart from wall-clock fields) |
| Audio metrics (`final_ebur128`, mean SNR, loudnorm passes) | identical between fresh and cached paths |
| Report JSON differences | wall-clock fields only (`build_seconds` in `audio_report.json`; `gen_s` per SFX in `sfx_schedule.json`) |

So the audio pipeline is deterministic **per path**, and the only observed divergence is a deterministic float32-vs-float64 rounding difference introduced by the stem cache — inaudible (one 24-bit LSB on 2.4 % of samples) and irrelevant to the measured loudness/SNR numbers, but it means "rebuild the audio and get the same bytes" depends on whether `--use-cache` is used. The final film's master was built with `--use-cache`. (During development an earlier A/B between a fresh build and a cached build showed the same ±1 LSB pattern.)

---

## 8. Lip-sync and timing: what the numbers do and do not prove

**How word and viseme timing is produced** (`align_words` in `build_voice.py`):

1. The text is tokenised into words; punctuation between tokens assigns a heuristic pause (0.34 s for ellipsis, 0.14 s comma, 0.17 s semicolon/colon/dash, 0.24 s sentence end, ×0.85 when scaled).
2. Each unique (word, voice) is synthesized separately with Flite and its active duration measured and cached (`out/experiments/_words` is temporary; the cache lives only for the build). Word duration is divided by the character's `tempo`.
3. Weights (word duration + pause) are scaled so the line's total equals the processed cue's actual duration.
4. Each word gets a viseme sequence by filtering its letters through a tiny grapheme→viseme map (`a→A`, `e/i/y→E`, `o→O`, `u→U`, `m/b/p→M`, `f/v→F`, others skipped; runs merged, capped at 6 segments, weighted by run length), each with relative start/end fractions mapped onto the word span.

**What was validated:**

| Check | Result |
|---|---|
| Envelope vs actual WAV RMS correlation | 0.957–0.986 across 14 cues (mean ≈ 0.975) |
| Word timings monotonic and inside cue | 14/14 cues; first word starts at 0.0 s in every cue |
| Last word end vs cue duration | ends 0.10–0.19 s before cue end (e.g. c01 4.817 vs 4.993; c12 5.453 vs 5.661) |
| Word/viseme coverage | 109 words, 180 viseme segments, none empty |
| Per-cue durations / speech timing | 0.45 s ("Whoa.") to 5.66 s (Pip's longest line); total 37.58 s |

**What is not proven:**

- **The word boundaries are not true alignments.** They come from summing separately spoken word durations; Flite's coarticulation, stress and sentence-level prosody change individual word lengths, and pause heuristics are guesses. A word's visemes can lead or lag the acoustic word by a noticeable fraction of its duration, especially in fast lines (Mira's 248 wpm in c06).
- **The viseme map ignores most consonants and phonemes.** It is a stylised mouth-shape track (six shapes), not a phonetic lip-sync. There is no test of "do the lips match the phonemes".
- **The envelope correlation is a sanity check, not an accuracy metric.** It confirms the 30 Hz envelope faithfully represents the WAV's loudness contour; it says nothing about word timing accuracy.
- Within the stylised look (characters' mouths are simple shapes), the result reads as in-sync at the level of "mouth moves when the line plays, closes in pauses, and shapes change through the word". That is a design judgement, not a measured outcome.

A stronger pipeline would forced-align phonemes (e.g. DTW against the known text or a phoneme aligner) or derive shapes from the actual audio (formant/energy analysis); both are absent here.

---

## 9. A/V synchronisation on the final MP4

`exp_av_sync.py` decodes all 1,884 video frames from `out/the_last_light.mp4` at 160×90, computes mean luma and frame-to-frame relative difference, and compares them with the six planned transitions; it also decodes the audio and computes a 12 ms RMS envelope in a 35–140 Hz band (30–120 Hz for the title boom) around the planned impact times.

| Planned time | Transition | Intended frame | Largest-change frame in ±0.5 s | Offset | Evidence |
|---|---|---|---|---|---|
| 9.0 s | hard cut to lamp room | 216 | 216 (9.000 s) | **0 ms** | rel change 1.333, 49× window median; luma 0.0037 → 0.1154 |
| 20.5 s | hard cut to Luma shot | 492 | 492 (20.500 s) | **0 ms** | rel change 0.431, 52× median; luma 0.1845 → 0.1967 |
| 29.0 s | hard cut to gallery | 696 | 696 (29.000 s) | **0 ms** | rel change 0.700, 70× median; luma 0.248 → 0.135 |
| 41.0 s | white ignition flash/dissolve into sky | 984 | 977 (40.708 s, rising flank) | by design | flash peaks at frame 983 (40.958 s, luma 0.9267); 41.0 s is 0.9262; see below |
| 51.5 s | hard cut to whale encounter | 1,236 | 1,236 (51.500 s) | **0 ms** | rel change 0.412, 102× median; luma 0.2411 → 0.1965 |
| 66.0 s | fade through black into dawn | 1,584 | 1,589 (66.208 s, fade-in flank) | by design | luma 0.0035 at 65.958–66.042 s; largest change on fade-in |

**The two designed non-cuts in detail.**

- **41.0 s — flash, not a cut.** The last gallery frames brighten into a white ignition flash: frame 983 (40.958 s) is the brightest frame in the film (mean luma 0.9267; frame 984 at 41.0 s is 0.9262, frame 982 0.9204). The 41.0 s sky frame starts inside the flash and dissolves out of it. The largest frame-to-frame change is therefore on the rising flank at 40.708 s (relative change 0.176), not on the 41.0 s boundary — exactly what a flash transition should look like in this metric.
- **66.0 s — fade through black, not a cut.** Mean luma drops to 0.0035 at 65.958–66.042 s (two near-black frames), then the dawn shot fades in; the largest change is at 66.208 s (rel 0.186).

**Blank / near-black runs (mean luma ≈ 0):** 0.000–0.125 s (opening fade-in from black), 8.750–9.000 s (deliberate black-out before the first cut), 65.958–66.042 s (whale→dawn black dip), 78.458–78.500 s (closing fade to black). No unintended blank frames were found.

**Audio alignment.**

- **Ignition boom (planned 41.0 s, `ignition_boom` at local 0.0 of `skyReveal`):** low-band (35–140 Hz) threshold onset at **41.018 s** — +18.0 ms relative to the planned cut and the 41.0 s frame, +59.6 ms after the flash luma peak at 40.958 s. Band peak is at 41.349 s (boom body). One frame is 41.67 ms, so the onset is inside one frame of the cut; the measurement method (12 ms RMS threshold on a band-passed decode) is itself not sample-exact.
- **Title boom (planned 5.45 s):** the 30–120 Hz band peaks at **5.592 s**, 142 ms after the event time. This is a low-band *peak*, not an onset measurement; no threshold-onset figure was computed for the title boom, so the honest statement is: the low-band energy of the title boom peaks 142 ms after its scheduled start, which is consistent with a low-frequency impact swell but does not verify onset alignment. (In the film the title card is fading in over 5.45–8.55 s, so this is not a hard sync point.)
- Audio duration decoded from the MP4 is 78.507 s versus 78.500 s of video (AAC priming/padding).

**What this proves.** Hard cuts are frame-accurate by construction and confirmed on the encoded output; the designed flash/fade transitions behave as authored; the main impact audio lands within a frame of its picture event. What it does not prove: sample-accurate audio sync (not attempted), sync of sound effects other than the ignition boom, or absence of audio/video drift over the whole timeline (the audio is a single continuous track muxed from t = 0, so drift is structurally excluded; decoded duration difference is 7 ms).

---

## 10. Lumen Studio

`src/studio/main.js` (764 lines) is bundled by esbuild into `studio/studio.bundle.js` (216.6 KB, self-contained, no runtime imports) and served with `studio/index.html` by `tools/serve.js` (static server with HTTP Range support for the WAV, `/` → `/studio/`, `favicon.ico` → 204, rebuilds the bundle on start).

**What it does.**

- **Live SVG stage** using the same `renderFrame(t, timeline, {subtitles})` as the renderer, with corner overlays for scene/shot label, timecode and shot number. The right-hand "Live frame" card shows scene, shot, local time, SVG markup size, DOM node count and the measured frame time.
- **Audio-driven playback:** the master WAV plays in an `<audio>` element; the frame shown follows `audio.currentTime`, with a silent clock fallback if the audio cannot start or stalls (watchdog). Play/pause, shot skip, and end-of-film handling.
- **Timeline canvas (112 px):** waveform from `out/audio/waveform.json` (2,400 peak buckets), scene bands and chapter labels, dialogue cue chips, SFX ticks, score ticks, playhead; click and pointer-drag to seek. Chapter chips and a shot list (7 shots / 5 scenes) jump directly.
- **Transport:** 0.5× / 1× / 1.5× rate, mute, CC subtitles toggle, `[` / `]` for previous/next shot, keyboard shortcuts, deep links `?t=13.2` and `?t=76&subs=0`.
- **Export / inspection:** "Save PNG" rasterises the current frame off-screen at 1920×1080 and downloads it; "Copy SVG" copies the frame markup.
- **Right panel:** current-shot dialogue list (clickable, highlights the active speaker), shot list with timings, frame tools.

**Browser QA performed** (headless Playwright driving the studio served on `127.0.0.1:4321`; screenshots in `out/qa/studio/`):

| Check | Result |
|---|---|
| Load, start audio, playback advances with `audio.currentTime` | pass |
| Pause; timeline click and drag seek; chapter chips; shot list; `[`/`]` | pass |
| Subtitles toggle; 1.5× rate; mute | pass |
| Deep links `?t=13.2`, `?t=76&subs=0` | pass |
| Save PNG | 1920×1080 PNG, 2.0–2.46 MB |
| Console errors during the session | 0 |

**Bugs found and fixed during Studio QA (lessons):**

- The HUD timecode read `#0NaN` because the Studio read `tl.fps` instead of `tl.meta.fps` — a reminder that the compiled timeline keeps format metadata under `meta`.
- Seeking while paused did not force a redraw until a later frame tick; `seek()` now force-renders when paused.
- An audio start failure could leave the playhead frozen; a stall watchdog now falls back to the silent clock.

**Studio limits.** The live stage re-renders the full SVG on frame changes; the measured single-frame cost (135–568 ms capture, plus ≈ 20–35 ms generation + DOM) means heavy shots cannot preview at 24 fps in the browser — the audio keeps playing smoothly and the stage shows the frame for the audio clock, dropping frames when the renderer is slower. The Studio is a viewer/inspector and PNG/SVG exporter, not an editor: no timeline editing, no parameter controls, no audio scrubbing.

---

## 11. Proven limits, failure modes and what breaks at scale

Each row states a limit, the measurement behind it, and the consequence. "Projection" marks extrapolations, not measurements.

| # | Limit | Evidence | Consequence / mitigation |
|---|---|---|---|
| L1 | **Capture dominates render time (85–95 % of per-frame cost); JS/SVG generation is not the bottleneck.** | Per-shot table: gen 10–18 ms, DOM+rAF 12–17 ms, capture 135–568 ms (`render_bench.json`) | Optimise raster/capture or reduce what the rasteriser must do; further string-level micro-optimisation gains little |
| L2 | **Filters + blend modes cost 41–53 % of capture time on heavy shots** (up to 53 % on dawn, 52.6 % on sky). | Ablation: sky 609 → 288.6 ms; whale 261.2 → 153.4 ms; dawn 371.3 → 174.6 ms (`render_bench.json`) | Budget effects per shot; replace full-screen filter layers with pre-shaped gradients where possible; this trades look for speed |
| L3 | **Worker scaling saturates around 1.5× on 8 CPU / 3.3 GB RAM; 4 workers = 2 workers.** | 1w 1.94 fps, 2w 2.60 (1.34×), 3w 2.90 (1.49×), 4w 2.60 fps (1.34×) on 48-frame sky slice (`worker_scaling.json`) | Use 2–3 workers per machine; 4+ processes hit memory/CPU contention; slice has tail effects (48 frames) |
| L4 | **Static contiguous worker split wastes time on heterogeneous shots.** | Worker 1: 381.5 s; worker 2: 448.7 s; idle gap 67.2 s = 14.9 % of 450.25 s capture (final render log/stats) | Dynamic queue or interleaved chunks; est. saving ≈ 33 s (7 %) on this film |
| L5 | **Lower JPEG quality reduces bytes but showed no speed gain; PNG is worse.** | q95 354.8 ms / 283.9 KB; q80 379.8 / 129.9; q60 375.7 / 87.6; PNG speed 444.5 / 1,614; PNG default 711.6 / 1,027.6 (mean of 4, n = 1 each) | Keep q95 for quality; don't expect speed from q80/q60 without re-testing; small sample caveat |
| L6 | **TTS is five fixed, robotic voices with no rate/emotion control; raw levels vary 8.2 dB.** | Raw: F0 95–166 Hz, RMS −28.15…−16.24 dBFS, wpm 173.7–192.1 (`tts_voices.json`); no ASR available | DSP chains (pitch/tempo/EQ/robotise) make three distinguishable characters; a feature needs more voices/controls and an intelligibility test |
| L7 | **No perceptual or intelligibility verification exists for voice, music or sound design.** | Experiment notes state it explicitly; only signal metrics measured | All quality claims here are level/spectral proxies; add ASR (e.g. Whisper) + human listening before claiming "intelligible" or "good" |
| L8 | **Lip-sync is approximate at word level.** | Words from separately synthesized word durations scaled to the line; envelope-RMS corr 0.957–0.986 validates the envelope only; no forced alignment | Stylised animation only; upgrade to DTW/phoneme alignment for close-ups |
| L9 | **Audio is deterministic per build path but not across cache paths.** | Fresh vs cached: master ±1 LSB on 2.37 % samples, premaster 2.68 %, stems/voice 266 samples; voices 14/14 identical; cached vs cached identical (`audio_determinism.json`) | Inaudible, but don't compare audio hashes across `--use-cache` states; store float32 caches consistently or cache as float64 |
| L10 | **Text frames depend on system-installed fonts.** | No Lato/C059: subtitle 86,335 px (4.16 %) and end card 132,007 px (6.37 %) differ; non-text control 0 px (`font_dependency.json`) | Embed/subset fonts or convert titles/subtitles to paths for portability and exact reproducibility |
| L11 | **Determinism is only proven for SVG/PNG on this machine and Chrome 158.** | `determinism.json`: 8/8 identical across two processes; no cross-version/cross-OS test | Pin browser version for archival renders; expect raster differences (not layout) from other GPUs/versions |
| L12 | **A 90-minute film is hours of compute and tens of GB of temp frames.** | Projection: 129,600 frames → 8.6 h at measured 2-worker rate (14.4 h at 0.4 s/frame single worker), 25.2 GB at 200 KB/frame (`svg_profile.json → projection`); 13.85 h / 36.8 GB at sky-slice / measured-average rates (this report) | Feasible for offline overnight jobs; not interactive; needs work queue + streaming encode + disk plan |
| L13 | **The Studio cannot preview heavy shots in real time.** | Frame cost 135–568 ms capture + 20–35 ms gen/DOM (`render_bench.json`) | Studio is a viewer; real-time preview would need a reduced-quality mode (lower resolution, effects off, cached frames) |
| L14 | **The art is 2D vector cut-out; there is no 3D, physics, cloth, or automatic animation.** | 7 bespoke shot functions (1,135 lines) + 9 art modules; PP 4.2 | Charming, coherent look within its style; can't do camera moves through modelled space or physically simulated crowds |
| L15 | **Authoring does not scale automatically.** | 7 shot functions, 14 hand-placed cues, 26 SFX, a hand-written score for 78.5 s; 90 min ≈ 69× this runtime | A feature needs a writer's room, shot library, rig reuse and weeks of shot/animation/score authoring; the renderer is the solved part |
| L16 | **Audio build time without cache is ~1 min; encode is serial after capture.** | Full no-cache audio 52.5–60.4 s vs cached 10.8–13.7 s; encode ≈ 145 s after 450 s capture (24.5 % of total) | Use `--use-cache` for iteration; stream frames into ffmpeg or encode during capture on a bigger machine |
| L17 | **Title-boom sync is unverified at onset; only its low-band peak was measured.** | Title boom 30–120 Hz peak at 5.592 s vs planned 5.45 s (+142 ms); ignition boom onset +18 ms (`av_sync.json`) | Measure threshold onset or cross-correlate for every impact if sync claims matter |

### What went wrong / surprised us along the way

- **Lower JPEG quality wasn't faster.** Expected bytes-proportional capture time; got +5–7 % with q80/q60 on a 4-frame sample. Kept q95 and documented the uncertainty.
- **More workers weren't faster.** 4 workers tied 2 workers on the sky slice on this 3.3 GB machine. The default `render.js` worker count (3) is a compromise, and the final render used 2.
- **The first render benchmark differed from the final film's effective rate** (2.60 vs 4.18 fps with 2 workers). Cause: the slice is the single heaviest shot. Reporting one number without the other would mislead.
- **A full audio rebuild looked non-deterministic until we changed the build path.** Two consecutive *fresh* rebuilds were byte-identical; cached rebuilds consistently produced the alternate ±1 LSB master. The cause is float32 cache storage, not randomness. An earlier claim of random audio nondeterminism would have been wrong.
- **Flite's raw level spread is large** (8.2 dB RMS between `kal16` and `slt`); per-cue normalisation was not optional.
- **The scipy smoothing trap:** `scipy.ndimage.gaussian_filter1d` with a very large sigma hung the audio build; the mixer now uses FFT convolution / explicit Gaussian kernels (`smooth_gauss`).
- **Worker process exit:** render worker children using IPC had to call `process.exit(0)` explicitly after finishing or the parent waited forever.
- **Visual polish after the first full render:** Luma's halo radius scaled with character scale (`92 * scale`), making it too small in wide shots — fixed to a constant 92; `lampRoomLuma` Luma scale raised .86 → .92; the end-card scrim enlarged to 940×358 and a global dim layer raised to 0.36 opacity for legibility. The final film and stills were re-rendered after these fixes.
- **Shell self-kill:** `pkill -f 'tools/render.js'` inside a shell whose own command line contains that pattern kills the shell itself (exit 143). Use bracketed patterns or PID/port-based kills.
- **Tests are slower than they look:** `ffprobe -count_frames` in `tools/test.js` accounts for about 20 s of the test run (it decodes all 1,884 frames to verify the frame count).

---

## 12. What would move the needle: recommendations

**Rendering (in rough order of measured impact).**

1. **Replace the static chunk split with a shared frame queue** (or interleaved assignment). Estimated 7 % saving on this film from measured worker walls; more on films with uneven shot costs.
2. **Trim filters/blend layers in the heaviest moments**, or bake static glow layers into gradients. The ablation puts a ceiling of 41–53 % capture reduction; even half of that is worth more than any JS optimisation.
3. **Stream JPEGs to ffmpeg over stdin** (or let a worker start encoding while capture continues) to hide most of the ≈ 145 s encode; keep 2–3 capture workers on 8-CPU/3 GB machines.
4. **Add a preview quality tier to the Studio** (half resolution, `finish: false`, effects off) so scrubbing can approach real time, while the exported PNG/rendered film keeps full quality.
5. **Parallelise the stills** (11 stills currently take ≈ 12 s one page) — trivial, not on the critical path.

**Reproducibility.**

6. **Make the audio cache float64 (or cast consistently)** so fresh and cached builds produce the same bytes; keep the audio determinism experiment in CI.
7. **Embed subsetted fonts or convert title/subtitle text to vector paths** so text frames do not depend on Lato/C059 (measured: up to 6.37 % of pixels change without them).
8. **Pin the Chrome and ffmpeg versions** for archival renders and record them in the render report (the report already records counts and rates; adding the browser version is a one-line change).

**Audio and voice (for a film people can follow).**

9. **Objective intelligibility check:** run an ASR model over the mastered mix (voice + music + SFX) and compare word error rate against the script; add a listening test for mix balance. Neither exists today.
10. **Better TTS and more voices** if the "code-only" constraint permits local engines beyond Flite (the constraint is on recorded/downloaded speech, not on local synthesizers); otherwise invest in more DSP character.
11. **Forced alignment** (DTW against the known text, or a phoneme aligner) for word timing, plus a richer viseme set; this closes the L8 gap.
12. **Derive ducking from the rendered voice envelope** (a VAD/speech mask from the actual stem) rather than cue spans, so silence inside a cue does not hold the bed down; keep the cue-level SNR target ≥ 7–9 dB as an automated test.
13. **Measure every impact's onset**, not just the ignition boom's, and consider a per-SFX latency audit if sample-accurate sync matters.

**Production scale (a real 90-minute film).**

14. **Build a reusable shot/rig library** (parameterised character performances, camera moves, transition types) so new scenes are compositions rather than 1,000-line functions. The current 7 shots are bespoke and that is the largest non-compute obstacle (L14–L15).
15. **Automate visual QA:** contact sheets at fixed intervals (already partially scripted via `tools/still.js` + ffmpeg tile sheets), luma/colour-histogram outliers, subtitle reading-speed checks (characters per second), and an A/V blank/cut detector like `exp_av_sync.py` run on every render.
16. **Plan storage and throughput:** at the measured rate, a 90-minute feature is roughly 8.6 h of capture on a 2-worker box (projection) and ~25–37 GB of temp frames; a streaming encode pipeline removes the temp-frame storage entirely.

---

## 13. Reproduction guide

### 13.1 Prerequisites

Already present on the reference machine: Node v23 + `playwright-core` + `esbuild` (`npm install` if `node_modules` is missing), Python 3.14 + numpy/scipy/Pillow, ffmpeg 8 with `flite`, `rubberband`, `loudnorm`, `ebur128`, libx264 and AAC, Google Chrome at `/usr/bin/google-chrome`, fonts Lato / C059 / DejaVu Sans / Liberation Serif.

### 13.2 One-command build

```bash
node tools/build.js                       # compile → voice → audio → studio → SRT → stills → render+mux → tests
node tools/build.js --skip-render --use-cache   # fast iteration without the ~10 min render (≈ 55 s on this machine)
node tools/build.js --workers 2 --use-cache     # final render with cached audio stems
node tools/test.js --strict               # 36 smoke/artifact checks (fails if anything is missing)
```

Observed stage times (reference machine):

| Stage | Time | Notes |
|---|---|---|
| Compile screenplay | < 0.1 s | Writes `out/timeline.base.json` |
| Synthesize 14 voices (Flite + DSP) | ≈ 11 s | Deterministic; 14 WAVs + manifest |
| Build & master soundtrack (`--use-cache`) | 11–14 s | Full without cache: 52.5–60.4 s |
| Bundle Studio + write SRT | < 0.5 s | esbuild + 14-cue SRT |
| Poster + 11 story stills | ≈ 12 s | Headless Chrome PNG, converted to JPEG |
| Final render + mux | ≈ 596 s | Capture 450 s (2 workers), encode ≈ 145 s |
| Smoke tests | ≈ 20 s | Mostly `ffprobe -count_frames` over 1,884 frames |

`tools/build.js --skip-render --use-cache` completed in 50–55 s including tests across runs on the reference machine (49.9 s on the final verification run).

### 13.3 Individual commands

```bash
node tools/compile.js
python3 src/audio/build_voice.py out/timeline.base.json out
python3 src/audio/build_audio.py [--use-cache]
node tools/render.js --workers 2 --mux --clean     # full film → out/the_last_light.mp4
node tools/render.js --from 41 --to 51.5 --out out/test.mp4 --scale 0.5 --workers 2   # a clip
node tools/still.js 13 45 77 --dir out/stills --name still                          # PNG stills
node tools/srt.js
npm run studio                                    # http://127.0.0.1:4321/studio/  (or node tools/serve.js --port 4321)
```

Studio deep links: `http://127.0.0.1:4321/studio/?t=13.2` (start at 13.2 s), `?t=76&subs=0` (end card without subtitles).

### 13.4 Experiments

```bash
bash experiments/run_all.sh          # all nine experiments (~8–12 min); refreshes out/experiments/*.json
node experiments/exp_svg_profile.mjs         # individual scripts are runnable on their own
node experiments/exp_determinism.mjs
node experiments/exp_render_bench.mjs
node experiments/exp_worker_scaling.mjs
python3 experiments/exp_tts_voices.py
python3 experiments/exp_ducking.py
python3 experiments/exp_audio_determinism.py
python3 experiments/exp_font_dependency.py
python3 experiments/exp_av_sync.py
```

`exp_worker_scaling.mjs` writes temporary MP4s to `out/experiments/bench_w*.mp4` and removes them; its stats remain in `out/reports/bench_w{1..4}.json`. `exp_audio_determinism.py` rebuilds `out/audio` (three times) and leaves it on the cached-stem path, which is the path used for the final film.

---

## 14. Answers to the questions that motivated this work

**Can SVG frames carry a whole short film?**
Yes, at this scale and style. Frames are 143–191 KB of pure SVG (1.5–1.9 k nodes), generation is 4–7 ms in Node, and the full 78.5 s 1080p24 film rendered to an 85 MB MP4 in about 10 minutes on an 8-CPU/3.3 GB machine. The look is stylised 2D vector art with gradients, character rigs, camera moves, particles, glow, weather and transitions — no raster assets at all.

**What is the real bottleneck?**
The browser rasteriser and screenshot path: 85–95 % of per-frame time, with SVG filters and CSS blend modes costing 41–53 % of capture on the heaviest shots. SVG authoring speed is not the bottleneck; effects and capture are.

**Is it deterministic enough to trust?**
Frames: yes — 8/8 SVG hashes and 8/8 PNG byte-compares identical across fresh processes and repeated renders. Audio: numerically yes, byte-wise per cache path — voices and raw stems are byte-identical, mix/master differ by ±1 LSB at 24-bit between fresh and cached-stem builds. Text frames depend on installed fonts (4.2–6.4 % of pixels change without Lato/C059), so embed fonts for cross-machine exactness.

**Is the audio mix actually intelligible?**
Unknown by direct test. Measured: dialogue sits +9.28 dB above the bed during speech after ducking (up from +1.38 dB raw), every cue is between +7.65 and +10.50 dB, the master is −15.9 LUFS / −1.5 dBFS TP / 0 clipped samples, and the voice is normalized consistently. Those are necessary conditions, not proof of intelligibility — no ASR or listener test was available.

**Can this become a 90-minute animated movie?**
The renderer can be scaled (work queue, streaming encode, 3 workers); the measurements say a 90-minute feature is roughly 8.6 h of capture at the film's average rate (projection) plus encode, not a multi-week render farm job. The real obstacles are authoring (every shot, performance, score section and sound cue here is hand-written code: 7 shots, 1,135 lines), voice quality/range (five fixed Flite voices, no intelligibility test), approximate lip-sync, and the complete absence of a human perceptual QA loop. It is a credible path for a small stylised feature with a team writing shot code — not a push-button one.

---

## Appendix A — Per-cue mix table (A/B ducking)

Pre-master levels from `ducking.json`; RMS over each cue body `start+0.08 s … end−0.05 s`.

| Cue | Speaker | Abs time (s) | Voice dBFS | Bed raw dBFS | Bed ducked dBFS | SNR raw dB | SNR ducked dB | Duck reduction dB |
|---|---|---|---|---|---|---|---|---|
| c01 | narrator | 0.80–5.79 | −15.83 | −19.13 | −24.94 | +3.30 | +9.11 | 5.81 |
| c02 | mira | 10.00–12.50 | −17.41 | −22.76 | −27.81 | +5.34 | +10.39 | 5.05 |
| c03 | pip | 13.35–17.01 | −17.94 | −24.47 | −28.04 | +6.53 | +10.10 | 3.57 |
| c04 | mira | 18.05–19.48 | −17.52 | −23.72 | −27.73 | +6.20 | +10.21 | 4.01 |
| c05 | pip | 21.05–24.00 | −17.89 | −17.00 | −25.66 | −0.89 | +7.77 | 8.66 |
| c06 | mira | 24.45–26.73 | −17.39 | −20.69 | −25.98 | +3.29 | +8.59 | 5.30 |
| c07 | mira | 29.80–31.90 | −17.25 | −18.40 | −26.21 | +1.15 | +8.96 | 7.82 |
| c08 | pip | 32.45–34.57 | −17.99 | −17.14 | −26.35 | −0.85 | +8.36 | 9.20 |
| c09 | mira | 36.00–38.12 | −17.33 | −19.33 | −27.22 | +2.00 | +9.89 | 7.89 |
| c10 | mira | 46.75–47.20 | −17.57 | −15.88 | −25.23 | −1.70 | +7.65 | 9.35 |
| c11 | mira | 52.45–54.31 | −17.43 | −15.37 | −25.78 | −2.06 | +8.35 | 10.42 |
| c12 | pip | 55.00–60.66 | −17.86 | −19.83 | −27.39 | +1.97 | +9.53 | 7.56 |
| c13 | mira | 61.75–64.08 | −17.31 | −19.54 | −27.82 | +2.22 | +10.50 | 8.28 |
| c14 | narrator | 66.90–70.01 | −16.00 | −14.66 | −25.71 | −1.34 | +9.71 | 11.05 |
| **Overall during speech** | — | 47.9 % of film | **−17.19** | **−18.57** | **−26.46** | **+1.38** | **+9.28** | **7.90** |

## Appendix B — Per-cue voice stem metrics

From `tts_voices.json`; durations are processed stem lengths (deterministic), F0 is autocorrelation median, `words/visemes` are timing-manifest counts.

| Cue | Speaker | Voice | Dur s | Active s | Peak dBFS | RMS dBFS | F0 Hz | Centroid Hz | wpm | Env–RMS corr | Words / visemes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| c01 | narrator | awb | 4.99 | 4.95 | −4.66 | −19.15 | 114.6 | 341.2 | 169.7 | 0.971 | 14 / 24 |
| c02 | mira | slt | 2.50 | 2.41 | −8.76 | −19.15 | 182.3 | 321.0 | 224.0 | 0.981 | 9 / 14 |
| c03 | pip | kal | 3.66 | 3.55 | −3.61 | −19.33 | 118.9 | 807.1 | 135.2 | 0.970 | 8 / 18 |
| c04 | mira | slt | 1.43 | 1.33 | −8.65 | −19.31 | 193.9 | 296.1 | 225.7 | 0.981 | 5 / 6 |
| c05 | pip | kal | 2.95 | 2.85 | −4.06 | −19.32 | 129.0 | 781.5 | 105.3 | 0.969 | 5 / 13 |
| c06 | mira | slt | 2.29 | 2.18 | −8.35 | −19.20 | 182.0 | 554.0 | 248.0 | 0.969 | 9 / 12 |
| c07 | mira | slt | 2.10 | 2.01 | −7.16 | −19.18 | 183.7 | 399.0 | 179.5 | 0.981 | 6 / 8 |
| c08 | pip | kal | 2.12 | 2.06 | −3.81 | −19.44 | 115.1 | 609.9 | 145.9 | 0.970 | 5 / 8 |
| c09 | mira | slt | 2.12 | 2.02 | −6.32 | −19.23 | 184.2 | 403.1 | 177.9 | 0.970 | 6 / 8 |
| c10 | mira | slt | 0.45 | 0.38 | −9.98 | −20.28 | 194.5 | 323.2 | 159.6 | 0.986 | 1 / 2 |
| c11 | mira | slt | 1.86 | 1.77 | −9.31 | −19.23 | 185.9 | 357.2 | 203.9 | 0.979 | 6 / 10 |
| c12 | pip | kal | 5.66 | 5.56 | −3.51 | −19.26 | 121.0 | 799.1 | 183.5 | 0.957 | 17 / 26 |
| c13 | mira | slt | 2.33 | 2.22 | −8.08 | −19.18 | 192.5 | 384.1 | 189.0 | 0.981 | 7 / 14 |
| c14 | narrator | awb | 3.11 | 3.03 | −4.82 | −19.16 | 114.8 | 295.6 | 218.1 | 0.971 | 11 / 17 |

Pip's F0 IQR is 42–223 Hz across cues (ring-mod/comb sidebands confuse the autocorrelation tracker); treat Pip's F0 as approximate, and the spectral centroid (≈ 610–807 Hz vs 296–554 Hz for Mira) as the more robust descriptor of the robot timbre.

## Appendix C — Raw Flite voice comparison

See §7.2 (table). Raw WAVs are retained in `out/experiments/tts_raw/`.

## Appendix D — Evidence file index

| File | Key fields to read first |
|---|---|
| `out/experiments/svg_profile.json` | `shapes`, `samples[].{bytes,totalNodes,gen_ms_median,filterRefs,blendModeUses}`, `all_boundaries_ok`, `projection` |
| `out/experiments/determinism.json` | `summary.{svg_identical_all,png_bytes_identical_all}` |
| `out/experiments/render_bench.json` | `per_shot`, `formats`, `ablation` |
| `out/experiments/worker_scaling.json` | `rows` (workers 1–4) |
| `out/experiments/tts_voices.json` | `raw_voices`, `character_summary`, `master` |
| `out/experiments/ducking.json` | `overall_during_speech`, `cues`, `scenes` |
| `out/experiments/audio_determinism.json` | `fresh_vs_cached`, `fresh_vs_cached.sample_level_diffs`, `cached_1_vs_cached_2` |
| `out/experiments/font_dependency.json` | `rows[].variants`, `summary` |
| `out/experiments/av_sync.json` | `planned_transitions`, `audio_onsets`, `video_decode.blank_runs` |
| `out/audio/audio_report.json` | `final_ebur128`, `mean_dialogue_snr_db`, `scenes` |
| `out/reports/render_final.json` | `capture_seconds`, `effective_fps`, `workers_stats`, `ffprobe` |
| `out/qa/studio/` | Studio QA screenshots and export test |
| `out/stills/`, `out/poster.jpg` | Visual QA stills at 11 story beats |

---

*End of report.*
