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
