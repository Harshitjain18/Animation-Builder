# Lumen — Current Build Plan & Status

**Status:** living, append-only · **Created:** 2026-12-23 · **Rule:** add a new dated block
at the end when work advances; never rewrite earlier blocks. `roadmap.md` holds phase-level
direction; this file holds the active slice, exact state and next actions.

**Related:** `design_philosophy.md` (north star), `contract.md`, `pipeline.md`,
`roadmap.md`, `report.md` (ADRs), `out/experiments/creative_layer.json` (measurements).

---

## 2026-12-23 — Phase 1 snapshot: Creative Production Layer (complete)

### Active slice

Creator-defined film at anime-short level: `creative.mjs` → `defineCreativeProject` → normal
manifest → built-in anime pack / adaptive score / TTS / Studio / checks → `out/afterglow`.

### Completed

| Item | Files | Evidence / status |
|---|---|---|
| Creative Kit v1 + validation/defaults/auto timing | `lumen/creative/kit.js` | `tests/kit.test.mjs`; `creative_layer.json → creative_kit` (145-line demo kit; 19 problems aggregated in error demo) |
| Project compiler | `lumen/creative/project.js` | `tests/creative.test.mjs`; manifest `creative` descriptor |
| Built-in anime visual pack 1.0.0 (palette/defs, rig, 5 backdrops, 6 symbols, 6 framings, captions/cards) | `lumen/packs/anime/*` | `creative_layer.json → visual_pack` (480/480 matrix clean, deterministic, asset-free; 175/175 looks; defs 5,793 B) |
| Adaptive score preset `preset:anime` + `preset:` resolution | `lumen/audio/presets/anime.py`, `lumen/audio/presets/__init__.py`, `lumen/audio/scorepack.py` | `tests/scorepack.test.mjs`; `creative_layer.json → score_preset` (19.8 s deterministic, peak 1.2642, rms 0.1742; errors actionable) |
| Scaffold + doctor | `lumen/creative/scaffold.js`, `lumen/creative/scaffold/*`, `lumen/cli.js` (`new`, `doctor`), fingerprint trees | `tests/scaffold.test.mjs`; `creative_layer.json → scaffold/doctor` (template 13.6 s / 2 scenes / 4 shots / 3 cues; doctor required 5/5, optional 4/4) |
| No-dialogue SNR guard | `lumen/checks.js` | code review only; branch flagged below |
| Demo `Afterglow` | `projects/afterglow/{creative.mjs,project.mjs,README.md}` | built to `out/afterglow/` (gitignored): 44/44 strict, MP4 9,517,734 B, 19.79 s, -16.3 LUFS, TP -2.5, SNR +8.8 dB |
| Visual review loop + fixes | `lumen/creative/kit.js`, `lumen/packs/anime/shots.js` | ADR-012: framing propagation, subtitle newline preservation, visible speed lines; 7 preview stills + final MP4 frames inspected |
| Core tests | `tests/{kit,creative,scorepack,scaffold}.test.mjs`, `package.json` scripts | 25/25 pass in ~3.7 s (`creative_layer.json → core_tests`) |
| Evidence script | `experiments/exp_creative_layer.mjs` → `out/experiments/creative_layer.json` | tracked; added to `experiments/run_all.sh` (experiment 14) |
| Living docs + ADRs | `design_philosophy.md` (+§14 addendum), `contract.md`, `pipeline.md`, `plan.md`, `roadmap.md`, `report.md` (ADR-001..014) | this set |
| License correction Piper GPL-3.0-or-later | `README.md`, `docs/SYSTEM_PLAN.md` | ADR-011 |
| Doc pointers + Afterglow note | `README.md`, `docs/SYSTEM_PLAN.md` | pending edit in this commit series |

### Measured results (reference machine: i7-8665U, 8 threads, 3.3 GB RAM, no GPU)

- **Pack:** 480 combos (settings 5 × times 4 × framings 6 × weathers 4) → 480 valid,
  deterministic, asset-free, unique ids, no NaN/Infinity; SVG 16,954–75,691 B (mean 41,419 B);
  2.58 ms per combo (3 renders). 175 look combos clean/deterministic; empty cast renders valid.
- **Score preset:** Afterglow timeline `(2, 950400)` float64, finite, deterministic, 4.02 s
  build; standalone 20 s `(2, 960000)` peak 1.2642, rms 0.1734, 3.83 s.
- **Afterglow cold build:** wall 50.29 s; stages compile 0 s, voice 8.56 s, audio 11.16 s,
  studio 0.04 s, srt 0 s, stills 2.03 s, render 27.57 s. Render 475 frames, capture 15.46 s
  at 30.71 fps effective (2 workers, p50 ~52–53 ms/frame, p95 ~87–88 ms).
- **Afterglow artifacts:** MP4 9,517,734 B, 1280×720@24 H.264 + AAC 48 kHz stereo, 475 frames,
  19.79 s container; SHA-256 `95ed3f4d803bebe47be0548b61a0aa3ac3d64661d3324886306b0fe254ba6514`;
  master WAV SHA-256 `e0527422e1f83ac027869b0748772c2af192985468fdc6edc538be5adf70e953`;
  poster PNG SHA-256 `6d15e24f29d6237018060383a47e328bca535d4d15c737ed828635bc4da86142`.
- **Audio:** -16.3 LUFS I, LRA 4.2, TP -2.5 dBFS, mean dialogue SNR +8.8 dB (min 7).
- **Voices:** c01 Hina Kokoro 0.9355 s; c02 Sora Piper 1.2075 s; c03 Hina Kokoro 0.9927 s;
  c04 Sora Piper 0.8475 s; 4/4 with envelopes + word lists; 0 overruns.
- **Cached rebuild:** engine 0.3 s, wall 0.81 s, 7/7 stages cached + strict check; hashes
  unchanged.
- **Strict check:** 44 passed, 0 failed, 0 skipped.
- **Core tests:** 25 tests / 25 pass / 0 fail (~3.7 s).

### Scope deviation recorded

`design_philosophy.md` §11 set a 12–16 s demo target for Phase 1. Afterglow is **19.8 s**
(3 scenes, 7 shots, all six framings, title card, both neural voices) to exercise the whole
grammar and both installed neural TTS providers. ADR-010 supersedes that target for the
demo; the scaffold template remains 13.6 s.

### Debt / known gaps (explicit)

- Kit: `cast.*.role` unknown values silently fall back to `lead` (no error); `audio.score.config`
  carries an inert `preset:'anime'` key (clean when a second preset arrives); `lumen new` always
  writes under repo `projects/` (no `--dir`); no Fountain importer, no timing tokens
  (hold/anticipation/impact), no per-shot score/lighting override.
- Anime pack: level-1 stylized busts + procedural backdrops; no hand/arm interaction beyond
  `reach`/`run`, no walking/turning bodies, limited backdrops (3 of 5 settings used by demo),
  no cloth/hair secondary motion, no shot-to-shot continuity state. Sun can sit behind a
  character's head in `two` framing (seen in Afterglow; stylistic, not fixed).
- Voice: word/viseme timing is heuristic for Piper/Kokoro; cache key lacks model bytes
  (`--force-voice` needed on model swap); ASR QA is not part of `lumen build` checks.
- Checks: no-dialogue SNR guard has no dedicated project/test; per-shot SVG quality lint and
  subtitle/face collision lint not built yet; doctor does not test Chrome launch or ffmpeg
  `rubberband` at runtime.
- Render: no per-frame retry/crash recovery; streaming only from t=0; episode-scale 1080p
  throughput not yet measured (only 720p short + 1080p slice evidence from phase 0).
- Audio: `preset:anime` is an underscore, not a thematic score with leitmotifs; peak > 1 before
  master is expected but not enforced/clipped at stem level; no music structure check.
- Docs: `README.md`/`docs/SYSTEM_PLAN.md` corrections and pointers are included in this
  change set; `docs/SYSTEM_PLAN.md` remains the v2 (pre-creative-layer) engineering record with
  an appended addendum.

### Validation checklist (must pass before declaring Phase 1 done — run after final edits)

- [ ] `npm run test:core` → 25/25 (or more if tests added)
- [ ] `node bin/lumen check afterglow --strict` → 44/44
- [ ] `node bin/lumen check signal --strict` → 44/44 (legacy v2 project unchanged)
- [ ] `node tools/test.js --strict` → 36/36 (legacy suite, published artifacts)
- [ ] `node bin/lumen check the_last_light` → 39 pass / 3 skip (published out/)
- [ ] `sha256sum out/the_last_light.mp4 out/audio/the_last_light_master.wav
  out/audio/premaster.wav out/signal/signal.mp4 out/signal/audio/signal_master.wav` matches
  published hashes (`85c67aa3…`, `4f936e28…`, `ea379971…`, `0c3e2217…`, `7ebc27c5…`)
- [ ] `node experiments/exp_creative_layer.mjs` regenerates `creative_layer.json` cleanly
- [ ] Git commits on `main` (logical commits; working tree clean except ignored outputs)

### Next actions (Phase 2 — Directable Craft)

Ordered, smallest-risky first; each gets an experiment + ADR before merge:

1. **Timing tokens in the kit** (`hold`, `anticipation`, `impact`, `smear` as shot/cue
   modifiers) and action framing smear frames; test with stills strip.
2. **Poses & gesture library** for the anime rig (turn, reach with both arms, run with torso
   lean and arm swing, walk cycle approximation); compare stills against current baseline.
3. **Eye/gaze acting**: look target, lid shapes, brow nuance, mouth shape refinement from
   visemes; measure with expression matrix stills.
4. **Backdrops**: classroom, train interior, shrine, seaside, night city; room lighting shafts;
   rain reflections/splashes; lightning variant; stills review per setting/time/weather.
5. **Two-character interaction** staging (distance/height/facing, over-shoulder) and continuity
   helpers (scene state: outfit/time/weather carry-over).
6. **Animatic mode** (fast low-res render/stills for timing review) + **Fountain importer**
   (ADR with parser scope and test cases).
7. **Audio**: score structure check (scene alignment, loudness envelope), Rhubarb/forced
   alignment evaluation ADR, SFX/ambience expansion for new settings.
8. **Episode pilot (starts Phase 3):** 3-minute short with 6–8 scenes, then 22–24 min episode
   manifest; measure 1080p throughput before committing to timings.

### Ponytail / process notes for this slice

- Reused existing engine: no core composer/render/audio-pipeline edits except the small
  checks guard, CLI commands, scorepack resolution and fingerprint trees.
- No new runtime dependencies were added (tests use Node's built-in runner; score test uses
  the already-required system python3/numpy/scipy).
- Skipped deliberately: cold full rebuild inside the evidence script (preserves byte hashes),
  ASR QA in checks, Chrome launch test in doctor, dedicated silent-film demo.

---

## 2026-12-23 — Post-validation addendum (filled at end of session)

Validation was run after the final code and documentation edits, on 2026-12-23:

- `npm run test:core` → **25 tests, 25 pass, 0 fail** (0 skipped); wall ≈3.6 s
  (`out/experiments/creative_layer.json → core_tests`, exit code 0).
- `node bin/lumen check afterglow --strict` → **PASS — 44 passed, 0 failed, 0 skipped**.
- `node bin/lumen check signal --strict` → **PASS — 44 passed, 0 failed, 0 skipped**.
- `node tools/test.js --strict` → **PASS — 36 passed, 0 failed, 0 skipped**.
- `node bin/lumen check the_last_light` → **PASS — 39 passed, 0 failed, 3 skipped**
  (published legacy `out/` has no v2 build manifest; expected).
- Published legacy hashes unchanged:
  - `out/the_last_light.mp4` `85c67aa3e98e947442a5facb4016e5d66f9087a6b8d901a0d38225b6c2f4e819`
  - `out/audio/the_last_light_master.wav` `4f936e285d50117df37eee2d6f3ae916c7fbe9eaccfa01caab55b8627acbdf0f`
  - `out/audio/premaster.wav` `ea379971f4977a87e1bb75f0b6030c45cbe902cbe7b5fa76f6e832379561966b`
  - `out/signal/signal.mp4` `0c3e22172d248eb65a7314e01a98a93236e1e9adcc61e23e705f6ab0ab231ab9`
  - `out/signal/audio/signal_master.wav` `7ebc27c5910433f1d3c660182782ca92335fa7b2c6514a0581d5624ed62638e5`
- Afterglow hashes unchanged before/after the cached experiment rerun:
  MP4 `95ed3f4d803bebe47be0548b61a0aa3ac3d64661d3324886306b0fe254ba6514`,
  master WAV `e0527422e1f83ac027869b0748772c2af192985468fdc6edc538be5adf70e953`,
  poster PNG `6d15e24f29d6237018060383a47e328bca535d4d15c737ed828635bc4da86142`.
- `node experiments/exp_creative_layer.mjs` reran cleanly → tracked
  `out/experiments/creative_layer.json` (12,903 B): pack matrix 480/480 clean;
  cached rebuild engine 0.3 s / wall 0.8 s, 7/7 stages cached, strict check included,
  hashes unchanged; core tests recorded 25/25.
- `bash -n experiments/run_all.sh` → syntax OK (experiment 14 wired).

All items in the Phase 1 validation checklist above are checked. Logical commits on
`main`: code/tests/demo/evidence (`feat(creative): ...`) and living docs/ADRs + README/
SYSTEM_PLAN updates (`docs: ...`); working tree clean except ignored outputs. See
`report.md` ADR-015 for the canonical verification record.

---

## 2026-12-23 — Phase 2 snapshot: Directable Craft (complete)

### Active slice

Phase 2 (Directable Craft) closed: timing tokens, acting/visemes, backdrops/storm,
staging/continuity/roles/doctor probes, Fountain importer + animatic, score structure
checks, 1080p pilot `paper_lanterns`, evidence script 15, ADRs 016–026, docs, graph.

### Completed (commits on `main`, local only)

1. `a9c82e1` **Timing tokens** — `hold/anticipation/impact/smear/hitAt` in kit →
   `shot.art.timing`; pure interpreter `lumen/packs/anime/timing.js`; rendered white/black
   impact flash + 2 smear ghost rigs; framing/phase tests (`tests/timing.test.mjs`).
2. `eada527` **Acting** — 8 poses, 6 gestures, 6 gazes, 5 eye states, 7 expressions (scalar
   + per-character maps); partner gaze resolution with flip compensation; Rhubarb A–H/X
   mouths with legacy mapping/passthrough/fallback (`tests/acting.test.mjs`).
3. `025fa7f` **Backdrops** — 10 settings (`classroom, train, shrine, seaside, nightcity`
   added), aliases, interior list, `storm` weather with deterministic lightning, derived
   ambience + targets (`tests/kit.test.mjs`, `tests/creative.test.mjs`).
4. `81143b5` **Staging/continuity/roles/doctor** — `staging` for two-shots
   (`split|faceOff|overShoulder|apart`), scene/shot outfit continuity snapshots, back-view
   rig, `role` validation, doctor optional `rubberband` + `chrome headless launch` probes
   (`tests/staging.test.mjs`, `tests/scaffold.test.mjs`).
5. `d5a1fb8` **Authoring** — `lumen/creative/fountain.js` subset parser + `scaffoldFromKit`,
   `lumen import <file.fountain>`, `lumen animatic <slug>` (12 fps / half-scale / stream
   sink defaults); `tests/fountain.test.mjs`.
6. `2356519` **Score structure checks** — scene alignment ≤ 0.05 s + RMS dynamics envelope
   (finite, > −50 dB, spread ≥ 0.5 dB) in `lumen/checks.js`; branch tests
   (`tests/checks.test.mjs`).
7. `b4a00d4` **Scaffold comments** — corrected gesture/acting enum comments in template.
8. `5477bdc` **1080p pilot** — `projects/paper_lanterns/`: 47.3 s, 1920×1080@24, 6 scenes,
   14 shots, all six framings, 8 cues (Kokoro/Piper 4/4), 8 SFX, score `preset:anime`
   tempo 84 key A, explicit craft poses/gestures/gazes/eyes, stagings, timing on `s_run`,
   outfit continuity; strict 46/46.
9. **Afterglow rebuild** (after pack/kit changes; not a separate commit): fresh 41.80 s
   wall / 41.1 s engine, strict 46/46, new MP4 hash `b96cbec2…`, master/poster unchanged,
   cached rebuild 0.91 s wall / 0.3 s engine, 7/7 cached, hashes unchanged
   (ADR-025). `out/experiments/creative_layer.json` refreshed (matrix 1,200, 47/47 tests).
10. `3907e87`, `de9f384`, `2206b81` **Evidence** — `experiments/exp_phase2_craft.mjs` →
    tracked `out/experiments/phase2_craft.json`; lightning scan fixed to a 32 s shot;
    `experiments/run_all.sh` wired to 15 experiments; `exp_creative_layer.mjs` refreshed
    (fresh-rebuild note, CRLF SRT cue count).
11. **Docs/ADRs** — ADR-016–026; contract C7; this snapshot; pipeline P2/Phase 2 flow;
    roadmap Phase 2 completion; design_philosophy §14 addendum; CODEBASE_MAP §7 corrected;
    README/SYSTEM_PLAN addenda; `docs/CODEBASE_GRAPH.md` regenerated.

### Measured results (reference machine: i7-8665U, 8 threads, 3.3 GB RAM, no GPU; all in `out/experiments/phase2_craft.json` unless noted)

- **Timing:** all 10 mapping checks true; rendered impact/smear clean+deterministic, smear
  adds 2 rig heads; framing sweep 36/36 clean/det (15,924–55,368 B, mean 43,146.3 B,
  104 ms); invalid timing aggregates 4 problems.
- **Acting:** pose sheet 8/8, gesture 6/6, gaze 5 unique/6 renders (solo partner→camera),
  eyes 5/5; pose×gesture 48/48 clean/det, 46 unique (2 documented collisions); cross-framing
  27/27 clean/det; partner gaze resolves to staged side; visemes mapping/passthrough/fallback
  ok, 9 mouth rigs clean/det/unique (7,158–7,393 B); flip compensation verified.
- **Backdrops:** 1,200/1,200 (10 settings × 4 times × 6 framings × 5 weathers) valid,
  deterministic, asset-free, no dup ids, no NaN, framing reaches pack, non-trivial;
  16,954–86,325 B, mean 42,751.5 B; 2.59 ms/combo (2 renders); 10 distinct settings at
  wide/dusk/none. Storm ≠ rain at rooftop/seaside, clean/det; 30 s scan on 32 s shot: 18
  bolt frames, 27 flash frames, 9 strike cycles, first bolt 0.05 s deterministic with flash.
  Ambience targets recorded (e.g. classroom/night/rain −32 dB; seaside/day/storm −27.9 dB).
- **Staging/continuity:** 4 stagings clean/det/unique (44,092–48,661 B), default = split;
  back view 25/25 clean/distinct/face-free; outfit snapshots carry/override/persist and
  carried render equals baseline; validation aggregates 7 problems; doctor required 5/5,
  optional 6/6 (incl. new probes).
- **Fountain/animatic:** 48-line sample → 5 scenes, 10 shots, 5 cues, 0.25 ms parse+compile,
  10/10 shots clean/det; aggregate errors 3 problems + missing title/no headings/non-string
  errors; `scaffoldFromKit` 3 files, warnings stripped, loadable, refusals verified.
  Animatic Afterglow: 6.8 s wall, 238 requested, 237 muxed (12 fps/640×360/stream sink,
  capture 6.21 s = 38.34 fps effective; 2.33× capture speedup vs final, 0.125× size;
  `-shortest` trims 1 frame, ADR-024).
- **Score checks:** all four films aligned (max delta 0 s), `varied_pass`; spreads
  Afterglow 6.63, Signal 5.99, The Last Light 7.77, Paper Lanterns 7.72 dB.
- **Afterglow (refreshed):** fresh 41.80 s wall / 41.1 s engine (compile 0, voice 0.98
  cached, audio 11.44, studio 0.07, srt 0, stills 2.27, render 26.03); main-process peak
  RSS 675,664 KB; MP4 475 frames/24 fps, capture 14.48 s = 32.81 fps effective;
  MP4 9,520,285 B `b96cbec2…`, master 5,702,502 B `e0527422…`, poster 273,144 B
  `6d15e24f…`; audio −16.3 LUFS I / LRA 4.2 / TP −2.5, SNR +8.8; 4 cues (2 Kokoro, 2
  Piper); cached 0.91 s wall / 0.3 s engine, 7/7 cached, hashes unchanged; strict 46/46.
- **Pilot `paper_lanterns`:** 47.3 s 1920×1080@24, 6 scenes, 14 shots, all 6 framings,
  8 cues, 8 SFX, 8 SRT cues, 7 stills, strict 46/46 (0.62 s). Run 2 wall 140.73 s / engine
  140.0 s (voice 0.85 cached, audio 23.93, studio 0.05, srt 0, stills 3.49, render 111.34);
  main-process peak RSS 1,561,344 KB (excludes Chrome/ffmpeg); capture 48.72 s = 23.3 fps;
  workers 568/567 frames, avg 83.07/83.32 ms, p50 82.98/83.08, p95 103.64/102.01; render
  stage 10.19 fps incl. encode, end-to-end 8.07 fps; 2.25× pixels vs 720p. MP4 34,218,301 B
  `74bd8081…`, master 13,622,502 B `bc7702b1…`, poster PNG 489,883 B `933cd216…`;
  audio −16.1 LUFS I / LRA 4.4 / TP −3.1, SNR +9.9 dB mean (min 8.2, max 10.9), music
  spread 7.72 dB. Run 1 (47.2 s, fresh voice 15.78 s, wall 157.88 s) failed strict 45/1
  with 1,132/1,133 frames (`-shortest`, ADR-024); run 2 changed `city_wide` 3.2→3.3 s.
- **Core/evidence:** `node --test tests/*.test.mjs` 47/47 pass, 0 fail (~5.3 s).
  `run_all.sh` 15 steps, `bash -n` ok.

### Scope deviations recorded

- **Pilot length:** 47.3 s, not the 3-minute target — justified by 1080p build cost
  (~140 s wall for 47.3 s on this laptop) and coverage of every new craft feature/framing;
  3-minute episode pilot remains Phase 3 (ADR-023).
- **Neural forced aligner deferred** (ADR-022): Rhubarb mouth alphabet adopted on existing
  heuristic timing; no new dependency/model.
- **Afterglow MP4 hash changed** (`95ed3f4d…` → `b96cbec2…`) because the built-in pack
  changed; master/poster hashes unchanged; published legacy artifacts untouched (ADR-025).
- **`-shortest` last-frame trim edge not fixed in core**; documented with workaround rule
  and Phase 4 fix candidate (ADR-024).

### Debt / known gaps (explicit)

- **Craft still level-1.5:** procedural SVG bust rigs/backdrops, not frame-by-frame
  sakuga; pose+gesture additive collisions (`point+none == stand+point`, `point+point ==
  stand+point`); smear = 2 fixed ghost rigs; no hair/cloth secondary motion; back rig has
  no expressions/gestures; lightning tied to generic 3.1 s cycles, not scene-scriptable.
- **Timing/alignment:** word/viseme timing remains heuristic; no neural forced aligner;
  lip-sync quality unmeasured against ground truth.
- **Authoring:** Fountain subset only (no dual dialogue/transitions/lyrics; mechanical
  shot generation); animatic has no shot-number/timecode overlay; no Studio editing.
- **Audio:** score check is RMS-only; `preset:anime` has no leitmotifs; no human listening
  test.
- **Pilot/scale:** pilot is 47.3 s (not 3 min); 1080p throughput from one laptop with 2
  workers; episode-level segmentation/orchestration/chapters/credits not started; main
  process RSS excludes browser workers.
- **Engine:** `-shortest` frame-trim edge documented but unfixed; voice cache key lacks
  model bytes (use `--force-voice`); Studio is viewer/reviewer only.
- **Verification:** no automated visual-quality metric; checks are structural/objective
  (SVG validity, determinism, counts, loudness/SNR, frame count).

### Validation checklist (run after final edits — 2026-12-23)

- [x] `node --test tests/*.test.mjs` → 47 tests, 47 pass, 0 fail.
- [x] `node tools/test.js --strict` → PASS 36/36.
- [x] `node bin/lumen check signal --strict` → PASS 46/46.
- [x] `node bin/lumen check the_last_light` → PASS 41 pass / 3 skip.
- [x] `node bin/lumen check afterglow --strict` → PASS 46/46.
- [x] `node bin/lumen check paper_lanterns --strict` → PASS 46/46.
- [x] Published legacy SHA-256 unchanged (5 artifacts; see ADR-026).
- [x] `node experiments/exp_phase2_craft.mjs` → clean, JSON regenerated.
- [x] `node experiments/exp_creative_layer.mjs` → clean, JSON refreshed.
- [x] `bash -n experiments/run_all.sh` → syntax OK (15 experiments).
- [x] `node tools/graph.js` → regenerated; `node tools/graph.js --check` → up to date.
- [x] Docs appended (ADRs 016–026, contract C7, plan/pipeline/roadmap/design docs,
      README/SYSTEM_PLAN addenda, CODEBASE_MAP §7 corrected); working tree clean.

### Next actions (Phase 3 — Episode Assembly, roadmap)

1. **3-minute episode pilot** at 1080p (6–8 scenes) or episode manifest (22–24 min)
   with per-segment builds, scene chapters, credits; first measure 1080p throughput vs
   worker count/memory ceiling (Phase 4 candidate pulled forward if blocking).
2. **Episode manifest/orchestration**: segment timeline, per-segment fingerprint reuse,
   partial re-render, episode checks (scene coverage, SRT/chapter alignment), batch
   stills review sheets.
3. **Fix MuxGuard (ADR-024)**: make mux frame count exact (`-shortest` edge) with a test
   for `round(duration*fps)/fps > duration`; keep legacy parity.
4. **Craft follow-ups:** pose/gesture composition blending; aligner pilot gated by an
   error metric using faster-whisper timestamps; scene-scripted weather/lightning events;
   animatic overlay (needs new render option); Fountain shot-duration hints/dual dialogue.
5. Keep studio viewer-only unless evidence justifies editing; keep all new features
   additive (kit v1/pack 1.0.0).

### Ponytail / process notes for this slice

- All Phase 2 features landed additively in `lumen/creative/*`, `lumen/packs/anime/*`,
  `lumen/checks.js` and two CLI commands; engine core/compose/timeline/audio pipeline were
  not restructured.
- No new runtime dependencies; tests use `node:test`; experiment uses existing Node/Python.
- Skipped deliberately: `-shortest` core fix (documented instead), 3-minute pilot (47.3 s
  instead), neural forced aligner, internal cold rebuild inside evidence (preserves
  stable hashes; fresh numbers recorded from the real rebuild), animatic overlay, worker
  retry tuning.
- Known measurement caveats: main-process peak RSS excludes Chrome/ffmpeg children;
  run 1 pilot per-frame numbers are transcribed approximations (report overwritten);
  lightning scan initially hit 3 s shot clamping and was fixed to a 32 s shot.

---

## 2026-12-23 — Phase 2 post-validation addendum (filled at end of session)

Validation was run after the final Phase 2 code, evidence and documentation edits:

- `node --test tests/*.test.mjs` → **47 tests, 47 pass, 0 fail, 0 skipped**
  (`out/experiments/phase2_craft.json → core_tests`, exit 0, ≈5.3 s).
- `node tools/test.js --strict` → **PASS — 36 passed, 0 failed, 0 skipped**.
- `node bin/lumen check signal --strict` → **PASS — 46 passed, 0 failed, 0 skipped**.
- `node bin/lumen check the_last_light` → **PASS — 41 passed, 0 failed, 3 skipped**.
- `node bin/lumen check afterglow --strict` → **PASS — 46 passed, 0 failed, 0 skipped**.
- `node bin/lumen check paper_lanterns --strict` → **PASS — 46 passed, 0 failed, 0 skipped**.
- Published legacy hashes unchanged (5/5; ADR-026).
- Evidence regenerated: `out/experiments/phase2_craft.json` (55,985 B) and
  `out/experiments/creative_layer.json` (13,618 B; Afterglow hashes refreshed; 1,200 matrix; 47/47
  tests). `node tools/graph.js --check` clean; `bash -n experiments/run_all.sh` clean.
- Logical commits on `main` for each slice + evidence + docs; working tree clean except
  ignored outputs. See `report.md` ADR-026 for the canonical Phase 2 verification record.
