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

---

## 2026-12-24 — Phase 3 slice snapshot: 3-minute 1080p episode pilot + research pass (slice complete; long-form open)

### Active slice

Deliver a **3-minute 1080p episode pilot** assembled from a series bible and ordered
episode segments (title/end cards, chapters, SRT, credits, strict checks, cached rebuild),
fix the latent `-shortest` trim edge with MuxGuard, and decide whether Three.js/procedural
research changes the render path. Everything is code/SVG only; no packages or skills
installed; published legacy `out/` files untouched.

### Completed

| Item | Files | Evidence / status |
|---|---|---|
| MuxGuard: pad short audio before `-shortest` | `lumen/render/engine.js` (`muxAudioPadSeconds`, `audioArgs`, `mux_audio_guard`), `tests/render_mux.test.mjs` | ADR-027 (resolves ADR-024); tiny real mux 3/3 frames, 0.006 s pad in `phase3_episode.json → mux_guard_tiny_real_mux`; core tests 54/54 |
| Series bible merge | `lumen/creative/series.js` (`normalizeSeriesBible`, `applySeriesBible`), `tests/episode.test.mjs` | ADR-028; per-character cast merge, deep style/audio/delivery + score per-key merge, inputs not mutated |
| Episode compiler, report, layout validator, CLI + compile report + checks | `lumen/creative/episode.js` (`defineEpisodeProject`, `buildEpisodeReport`, `validateEpisodeLayout`, `EPISODE_SEGMENT_KINDS`), `lumen/cli.js` (`lumen episode`), `lumen/core/project.js` (`episodeReport` path), `lumen/checks.js` | ADR-028; 8 segments/16 scenes/40 shots/30 cues/27 SFX/16 chapters, report matches disk, layout problems `[]`; conditional checks → **49 strict checks** for full episode |
| Episode pilot source | `series/paper_lanterns/bible.mjs`, `projects/paper_lanterns_ep1/{episode.mjs,project.mjs,README.md}` | commit `1a02e8e`; 1920×1080 @ 24 fps, 180 s, title 3 s / op 18 s / act1 52 s / interlude 8 s / act2 73 s / ed 14 s / preview 8 s / end card 4 s |
| Built pilot, strict check and cached rebuild evidence | `experiments/exp_phase3_episode.mjs` → `out/experiments/phase3_episode.json` (21,478 B); build under gitignored `out/paper_lanterns_ep1/` | ADR-030; strict **49/49**, ffprobe 180.0 s/4,320 frames; cached rebuild 7/7 stages cached, 0.3 s engine, hashes unchanged |
| Research pass: Three.js decision, procedural craft tricks, skills read-only | `experiments/exp_threejs_eval.mjs` → `out/experiments/threejs_eval.json` (25,105 B), `docs/RESEARCH_CRAFT.md` §9, `docs/FRAME_RUBRIC.md` | ADR-029; 10 repos, 12 skills, 8 backlog items; Three.js not adopted as dependency; manual five-check rubric adopted; local WebGL2 probe only SwiftShader |
| Evidence wiring + docs | `experiments/run_all.sh` (17 experiments), `report.md` ADR-027–031, `contract.md` C8, `pipeline.md` P8, `roadmap.md` Phase 3/6 records, `design_philosophy.md` changelog, `README.md`, `docs/SYSTEM_PLAN.md` §17, `docs/CODEBASE_MAP.md` §8, `docs/CODEBASE_GRAPH.md` | Regenerated graph; `--check` clean; ADR-031 verification record |

### Measured (this 8-vCPU / 3.3 GiB RAM / no-GPU laptop; 2026-12-24)

- **Pilot cold build** (`/usr/bin/time -v node bin/lumen build paper_lanterns_ep1
  --strict-check --workers 2 --streaming`): wall **634.79 s** (10:34.79), engine
  **633.7 s**, CPU 379%, main-process peak RSS **1,875,424 KB** (excludes Chrome/ffmpeg).
  Stages: compile 0 s, voice 61.08 s, audio 114.17 s, studio 0.09 s, srt 0 s, stills
  7.95 s, render 449.8 s. Strict check PASS **49/49**.
- **Pilot render/audio/voices:** 4,320 frames, streaming sink, 2 workers, capture
  449.49 s = **9.61 fps** effective (workers 2166/2154 frames, avg 195.69/196.82 ms, p50
  191.43/191.95, p95 281.73/281.31); end-to-end **6.81 fps**; render 70.8% of wall.
  Audio −16.0 LUFS I, LRA 3.3, TP −1.5 dBFS, mean dialogue SNR +10.0 dB (min 8.6 / max
  11.4; 30 cues), music spread 6.79 dB, audio build 112.3 s. Voices: 30 cues (14 Kokoro,
  16 Piper), 35.29 s speech, 59.72 s synthesis (mean 1.99 s/cue); versions
  `kokoro-onnx-0.6.1/kokoro-v1.0`, `piper-tts-1.9`. Pilot artifacts: MP4 140,632,239 B
  `65735fdc…`; master WAV 51,840,102 B `8cc486fd…`; poster PNG 550,535 B `d156fad0…`;
  SRT 30 cues 1,774 B; studio bundle 262,375 B; 16 stills; episode report 4,779 B.
- **Cached rebuild:** exit 0 in 1.02 s wall / 0.3 s engine, **7/7 stages cached**, strict
  49/49, MP4/master/poster hashes unchanged. Evidence script re-runs `lumen check
  paper_lanterns_ep1 --strict` → PASS 49/49 (0.80 s).
- **MuxGuard tiny real mux:** 0–0.12 s of Afterglow @ 24 fps requested 3 frames; guard
  `{audio_duration_s: 19.8, pad_seconds: 0.006}`; ffprobe 3 frames/0.125 s, 87,996 B; 4/4
  checks true; 2.0 s wall. Unit tests cover old workaround and failure cases.
- **Core/legacy:** `node --test tests/*.test.mjs` → **54/54 pass, 0 fail, 0 skipped**
  (11 files; 5.84 s). Legacy guard: `tools/test.js --strict` 36/36, signal 46/46,
  the_last_light 41 pass/3 skip, afterglow 46/46, paper_lanterns 46/46, pilot 49/49;
  all 5 published SHA-256 hashes unchanged.
- **Research:** 10 repos / 12 skills / 8 backlog items surveyed 2026-12-24; three
  package/source facts `three@0.188.0` unpacked 19,225,311 B / 1,271 files, base
  module+core 2,175,964 B, `SVGRenderer.js` 17,925 B (no advanced shading, no textures,
  no shadows); local headless Chrome WebGL2 SwiftShader probe trivial shader steady draw
  median 19.3 ms across runs and screenshot 63.9 ms (not GPU throughput).

### Research pass outcome

- **Three.js:** do **not** adopt as core/build dependency; keep **P3 optional browser-side
  previs aid** only if a measured creator need appears. No packages/skills/repos installed
  or copied.
- **Frame rubric:** adopt notmad42's five checks manually (`docs/FRAME_RUBRIC.md`);
  scores 1–5, below 4 OUT, fix weakest first, judge viewed frames only; no automated score
  claimed.
- **Borrow backlog:** P1 procedural SVG flora (space colonization), shape-grammar
  architecture, `<use>` instancing with byte/capture budget, key-light/contact-shadow
  polish, deterministic motion QA/contact sheets; P2 petals/wind secondary motion, seaside
  water caustics; P3 optional Three.js previs. All probe/projection ideas unmeasured until
  implemented.

### Open debt / not done

- **22–24 minute episode exit criteria remain open:** no long-form manifest/build,
  per-segment build caching/partial re-render, batch still review sheets, long-form audio
  stress test, or 22–24 min review pass. Segments compile into one timeline and caching is
  whole-episode fingerprints, not per-segment.
- **Scale envelope:** 180 s cold build took 10:34.79 on 2 workers; render capture 9.61 fps
  at 1080p; worker/RAM envelope for longer episodes not measured; main-process RSS excludes
  Chrome/ffmpeg children; measurements from one laptop.
- **Craft/QA:** no human listening or visual-quality study; frame rubric manual/unscored in
  evidence; research backlog items 1–8 not implemented; Three.js previs P3 deferred; local
  WebGL2 only via SwiftShader software rendering; repo/licence snapshot 2026-12-24 must
  be rechecked before any future reuse; Instagram post had no direct tutorial/repo found.
- **Carried Phase 2 debt:** neural forced aligner deferred (heuristic word/viseme timing,
  Rhubarb mouths), additive pose+gesture composition, fixed two-ghost smear, generic storm
  cycles, no crash recovery/resvg/upscale, Studio viewer-only; phase 1-2 limits unchanged.

### Validation checklist (run after final edits — 2026-12-24)

- [x] `node --test tests/*.test.mjs` → 54 tests, 54 pass, 0 fail (11 files).
- [x] `node tools/test.js --strict` → PASS 36/36.
- [x] `node bin/lumen check signal --strict` → PASS 46/46.
- [x] `node bin/lumen check the_last_light` → PASS 41 pass / 3 skip.
- [x] `node bin/lumen check afterglow --strict` → PASS 46/46.
- [x] `node bin/lumen check paper_lanterns --strict` → PASS 46/46.
- [x] `node bin/lumen check paper_lanterns_ep1 --strict` → PASS 49/49.
- [x] Published legacy SHA-256 unchanged (5/5; see ADR-031).
- [x] `node experiments/exp_phase3_episode.mjs` → clean; `phase3_episode.json` written.
- [x] `node experiments/exp_threejs_eval.mjs` → clean; `threejs_eval.json` written.
- [x] `bash -n experiments/run_all.sh` → syntax OK (17 experiments).
- [x] `node tools/graph.js` → regenerated; `node tools/graph.js --check` clean.
- [x] Docs appended (ADRs 027–031; C8; P8; Phase 3/6 records; design changelog;
      README/SYSTEM_PLAN §17/CODEBASE_MAP §8); local commits on `main`; working tree clean.

### Next actions (Phase 3 remainder → Phase 4)

1. **Long-form episode assembly (22–24 min)**: episode manifest orchestration, per-segment
   fingerprints/caching and partial re-render, chapter/segment SRT + credits checks, batch
   still review sheets; measure one 180 s episode's worker scaling/RAM first to set the
   long-form build envelope. Keep MuxGuard active for every muxed segment.
2. **Craft backlog via measured vertical slices (Phase 6):** P1 SVG procedural flora;
   shared shape-grammar emitter for architecture; `<use>` instancing budgets; lighting/
   contact-shadow polish judged by `FRAME_RUBRIC.md`; deterministic motion QA/contact sheet
   critic; then P2 wind/petals and caustic water. Each needs an experiment + ADR before a
   shipped claim; prefer existing SVG pipeline and zero new runtime dependencies.
3. **QA/rubric calibration:** manually score pilot stills/key frames with the five-check
   rubric and record weakest-first fixes; only then consider calibrated automated proxies.
4. **Phase 4 candidates remain:** worker/RAM tuning, crash recovery/resume, incremental
   renders, resvg, optional upscale; re-evaluate Three.js only as optional external previs
   if a measured authoring bottleneck appears (never in build/render/checks).

### Ponytail / process notes for this slice

- Smallest complete change: MuxGuard is two pure helpers + args/guard record and one unit
  file; episode assembly is a pure data compiler/report/validator + 3 conditional checks;
  no new npm/Python dependency, no core engine forks. Research was read-only and produces
  only JSON/docs plus one manual rubric; no repo/skill found in the render path.
- Skipped deliberately: Three.js dependency/previs implementation, automated frame
  scoring, 22–24 min episode build, per-segment partial builds, installing skills,
  copying repo code, re-running stochastic cold TTS inside evidence (would change pilot
  hashes; observed cold run recorded instead). Known caveats: software WebGL probe only;
  one cold 180 s build; no human review.

---

## 2026-12-24 — Anime pack modularization, purity audit & docs (complete)

### Active slice
Turn the 2,161-line monolith `lumen/packs/anime/{backdrops,rig,shots,symbols}.js` into
folder-based pure modules, add an enforceable static audit plus tests/evidence, refresh
graph/docs, and commit cleanly before resuming Phase 6 frame-rubric craft upgrades
(long-form 22–24 min episode work remains deferred/open).

### Completed (local `main` commits, no remote/push)
- **Module split (53 pack `.js` files, 3,287 lines, largest 175):**
  `backdrops/` 18 modules (`index`, `shared`, `sky`, `skyline`, `rooftop`, `hill`, `room`,
  `street`, `abstract`, `classroom`, `train`, `seaside`, `nightcity`, `weather`,
  `shrine/{index,props,hall,gate}`); `rig/` 17 (`index`, `constants`, `acting`, `eyes`,
  `mouth`, `hair`, `character`, `appearance`, `arms`, `back`, `outfits/{index,shell,sailor,coat,hoodie,dress,shirt}`);
  `shots/` 4 (`index`, `camera`, `staging`, `layers`); `symbols/` 7 (`index`, `snow`,
  `petal`, `letter`, `star`, `bird`, `lantern`). Top-level `backdrops.js`/`rig.js`/
  `shots.js`/`symbols.js` are 2-line compatibility facades preserving all prior exports
  (including `shots.js` default). Flat `index.js`, `palette.js`, `timing.js`.
- **Palette expansion preserved:** all four time palettes have full key set (additive
  keys + `PALETTE_KEYS`); `animeDefs()` adds `an-water-*`, `an-haze-*`, `an-ink-*`,
  `an-glow-warm`, `an-glow-cool` and retuned `an-sky-*`.
- **Audit tooling:** `tools/audit.js` (pure Node stdlib) enforces on
  `lumen/packs/anime/**/*.js` only: 220-line ceiling, purity (no classes/top-level
  mutable state/clock/random/console/Node/browser globals/dynamic execution/assets),
  relative valid imports/re-exports, no unused imports, no import cycles; advisory
  non-pack files >400 lines. `package.json` adds `"audit": "node tools/audit.js"`.
- **Tests/evidence/runner:** `tests/modularity.test.mjs` (3 tests, synthetic violation
  detection included); `experiments/exp_modularity_audit.mjs` writes
  `out/experiments/modularity_audit.json` (2,089 B); `experiments/run_all.sh` now 18
  steps with modularity audit last (step 18/18).
- **Tooling:** `tools/craft_lab.js` frame-lab CLI included for upcoming craft frame
  verification.
- **Graph/docs:** `tools/graph.js` change map/evidence/commands updated for folder
  entrypoints/audit; `docs/CODEBASE_GRAPH.md` regenerated (`--check` clean);
  `docs/CODEBASE_MAP.md` path references + new §9; `README.md` inventory/counts updated;
  living docs appended (ADR-032, C8.6, P9, roadmap/design records).

### Measured results (reference laptop, 2026-12-24)
- Golden pre/post-split oracle: **581 checks / 0 mismatches** across 580 pre-split keys
  (all 10 settings × 4 times × 4 weathers for backdrop + weather layer, 10 `two` shots,
  defs, 6 symbols × 4 palettes × 3 times, 4 projects × every shot × 3 fractions).
- `node --test tests/*.test.mjs` → **57/57 pass** (12 files, ~10.2 s).
- `npm run audit` → **PASS — 53 files, 3,287 lines, max 175
  (`lumen/packs/anime/rig/character.js`), ceiling 220; size=0 purity=0 imports=0
  cycles=0.** Advisory large non-pack files: 10 (largest `experiments/exp_phase2_craft.mjs`
  1,259, `lumen/cli.js` 751, `lumen/creative/kit.js` 585).
- `node experiments/exp_modularity_audit.mjs` → PASS, 2,089 B JSON;
  `bash -n experiments/run_all.sh` clean.
- Published legacy SHA-256 unchanged (5/5; see ADR-031 values).

### Validation checklist (run after final edits — 2026-12-24)
- [x] `node --test tests/*.test.mjs` → 57 tests, 57 pass, 0 fail (12 files).
- [x] `node tools/audit.js` / `npm run audit` → PASS, 0 violations.
- [x] `node experiments/exp_modularity_audit.mjs` → clean; JSON 2,089 B.
- [x] `bash -n experiments/run_all.sh` → syntax OK (18 experiments).
- [x] `node tools/graph.js` → regenerated; `node tools/graph.js --check` clean.
- [x] 5 published legacy SHA-256 hashes unchanged.
- [x] Docs appended; local commits on `main`; working tree clean.
- [ ] Full `experiments/run_all.sh` not re-run (17 existing steps; only new step
      exercised); full film/episode builds intentionally skipped (golden oracle proved
      byte equivalence).

### Next actions
1. **Resume Phase 6 craft (frame-rubric driven):** rewrite low-scoring backdrops
   (`seaside`, `street`/`nightcity` facades, `abstractBg` interior detail) and re-render
   lab frames with `tools/craft_lab.js`; open/score actual images against
   `docs/FRAME_RUBRIC.md` (below 4 OUT, fix weakest first); record evidence in
   `out/experiments/craft_research_v2.json` / `craft_lab_v2.json` and update
   `docs/CRAFT_RULES.md`/`docs/RESEARCH_CRAFT.md` §10 via ADR + docs/experiments wiring.
2. **Long-form (22–24 min) episode exit criteria remain open:** orchestration, per-segment
   caching/partial re-render, batch still review sheets, audio/memory scale measurement.
3. **Carried debt:** neural aligner deferred; research backlog items 1–8 unimplemented;
   rubric manual only; no human listening/visual study.

### Ponytail / process notes for this slice
- Smallest complete change: pure mechanical split + thin facades, one stdlib audit file,
  3 tests, one evidence script and docs; no runtime dependency, no engine/audio/check
  edits, no published artifact rebuild. Unused/dead imports from the split removed;
  missing imports fixed and proven by the golden oracle plus dynamic import checks.
- Skipped deliberately: full `run_all.sh` and full film/episode builds (expensive,
  no new behavior), splitting non-pack large files (advisory only; preserve frozen art),
  visual rewrite of weak backdrops (next slice after commit).
