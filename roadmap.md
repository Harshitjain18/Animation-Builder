# Lumen — Roadmap to Anime-Episode-Grade Production

**Status:** living, append-only · **Created:** 2026-12-23 · **Companion docs:**
`design_philosophy.md` (§2 quality model, §11 summary), `contract.md` (interfaces),
`pipeline.md` (production flow), `plan.md` (active slice), `report.md` (ADRs),
`out/experiments/*.json` (measurements).

**How to use this file**

- Phase headings and exit criteria are appended once and never rewritten. When a phase
  completes, append a dated "completion" block under it with measured evidence links and
  any deviations (with ADR pointers). When a phase scope changes, append an amendment and
  an ADR in `report.md`; do not delete old text.
- "Measured" means observed on the reference machine (8 vCPU i7-8665U, 3.3 GB RAM, no GPU)
  with a tracked JSON in `out/experiments/` or an artifact report under
  `out/<project>/`. Anything not measured is labelled **target** or **hypothesis**.
- Every phase exit requires the reference projects to remain green:
  `node tools/test.js --strict` (36/36), `node bin/lumen check signal --strict` (44/44),
  `node bin/lumen check the_last_light` (39 pass / 3 skip), published SHA-256 hashes
  unchanged, `npm run test:core` green, and no core edits needed for a project/pack-level
  feature (extension contracts in `contract.md`).

```
Phase 0  Foundation              ██████████  done (measured)
Phase 1  Creative Production     ██████████  done 2026-12-23 (Afterglow, 19.8 s)
Phase 2  Directable Craft        ░░░░░░░░░░  next
Phase 3  Episode Assembly        ░░░░░░░░░░  planned (3 min pilot → 22–24 min episode)
Phase 4  Scale & Robustness      ░░░░░░░░░░  planned (1080p / crash recovery / post)
Phase 5  Studio & Collaboration  ░░░░░░░░░░  planned
Phase 6  Continuous Craft        ░░░░░░░░░░  recurring loop
```

---

## Phase 0 — Foundation (complete, measured)

**Goal:** a film-agnostic v2 framework that reproduces the legacy film and proves
generality with a second film, with deterministic builds, cached stages, Studio and
checks.

**Delivered:** `lumen/` core composer/timeline/registry, v2 render engine (dynamic queue,
file/stream sinks), audio pipeline (TTS providers Flite/Piper/Kokoro, voice cache, score/
SFX packs, ducking, two-pass loudnorm, float64 stem cache), Studio v2 (`window.__LUMEN__`,
`lumen serve` Range), CLI + checks, projects `the_last_light` and `signal`, legacy shims,
research/research-backed SYSTEM_PLAN, git baseline `eee565a`.

**Exit evidence (all tracked):**
- `out/experiments/legacy_parity.json`: v2 rebuild of The Last Light matches published
  artifacts (byte-identical SRT/poster/stills/voice WAVs; ±1 LSB master/premaster from
  v1 float32 cache).
- `out/experiments/render_v2_bench.json`: 12 runs, streaming/file equivalence, scheduler
  gain (2w capture −13.4 % on a 48-frame 1080p slice), worker scaling 1–3 workers.
- `out/experiments/audio_determinism_v2.json`: fresh vs cached Signal audio → 14/14 WAVs
  and 5/5 `.npy` byte-identical, 0 differing samples.
- `out/experiments/voice_bakeoff.json`: WER/RTF/RSS/F0/centroid/determinism for 12 voices;
  pinned Piper byte-identical.
- `out/signal/` artifacts: 44/44 strict checks, master `7ebc27c5…`; published
  `out/the_last_light.mp4` `85c67aa3…`, `out/audio/the_last_light_master.wav`
  `4f936e28…`, `out/signal/signal.mp4` `0c3e2217…`.
- `node tools/test.js --strict`: 36/36 on published `out/`.

**Risks carried forward:** measurements on one 8-vCPU/3.3 GB laptop; render bench is a
48-frame slice, not full-film A/B; neural TTS word timing heuristic; Piper is GPL-3.0-or-
later (optional subprocess boundary — ADR-011).

---

## Phase 1 — Creative Production Layer (complete 2026-12-23; measured)

**Goal:** a creator defines a film as creative decisions only (`creative.mjs`), the
system produces a strict-checked film with a reusable visual pack, adaptive score,
scaffold/doctor and tests — with zero core edits for new films.

**Planned deliverables (as written in `design_philosophy.md` §9.4/§11):** Creative Kit,
project compiler, built-in anime visual pack, adaptive score preset, `lumen new` /
`lumen doctor`, no-dialogue SNR guard, core tests, demo film (target 12–16 s), evidence
JSON, living docs + ADRs, Piper license correction, commits.

**Completion block (2026-12-23):**

- **Status:** complete; all deliverables shipped. ADRs: ADR-005 (kit + compiler), ADR-006
  (anime pack 1.0.0), ADR-007 (score preset), ADR-008 (scaffold/doctor), ADR-009 (SNR
  guard), ADR-010 (Afterglow + deviation), ADR-011 (Piper license), ADR-012 (visual
  review fixes), ADR-013 (tests), ADR-014 (evidence), ADR-015 (final validation).
- **Exit-criteria check:**
  - pure creative-kit film with no core edits → `projects/afterglow/creative.mjs`
    (145 lines) compiles via `defineCreativeProject`; builder is film-agnostic.
  - stills pass visual review → all 7 shots of Afterglow reviewed as stills + burned-in
    final MP4 frames (4.0, 15.2, 18.7 s); issues found and fixed (ADR-012: framing was
    dropped before reaching the pack; subtitle newline collapse; speed lines outside
    zoomed view).
  - demo MP4 passes strict checks → 44 passed / 0 failed / 0 skipped; MP4 9,517,734 B,
    1280×720@24, 475 frames, 19.79 s container, SHA-256 `95ed3f4d…`; audio −16.3 LUFS I,
    LRA 4.2, TP −2.5 dBFS, mean dialogue SNR +8.8 dB; master WAV SHA-256 `e0527422…`.
  - legacy validations unchanged → legacy suite 36/36, Signal 44/44, The Last Light
    39 pass / 3 skip, published hashes unchanged (ADR-015).
  - evidence → `experiments/exp_creative_layer.mjs` → tracked
    `out/experiments/creative_layer.json` (pack matrix 480/480 clean/deterministic/
    asset-free; 175/175 looks; 6/6 symbols; score preset deterministic; scaffold 13.6 s
    template; doctor required 5/5 optional 4/4; cached rebuild 0.3 s engine / 0.81 s wall
    with identical hashes; core tests 25/25).
- **Scope deviation:** demo `Afterglow` is **19.8 s**, not the 12–16 s originally
  targeted, to exercise 3 scenes, all six framings, a title card and both installed
  neural providers. Superseded target per ADR-010; scaffold template remains 13.6 s.
- **Carried debt → Phase 2 seeds (no exit blocker):**
  - Kit: unknown cast `role` silently falls back to `lead`; inert `preset` key in
    `audio.score.config`; `lumen new` writes only under repo `projects/`.
  - Pack: level-1 stylized busts; no walk cycle / two-arm gestures; limited backdrops;
    no cloth/hair secondary motion; no shot-to-shot continuity; sun can sit behind a head
    in `two` framing.
  - Checks: no-dialogue SNR branch untested by a project; no per-shot SVG/subtitle
    collision lint; doctor checks presence, not Chrome launch or ffmpeg `rubberband`.
  - Audio: preset is an underscore without leitmotifs; stem peak may exceed 1.0 before
    master; no music structure check.
  - Render: no per-frame retry; streaming only from t=0; episode-scale throughput unmeasured.
- **Next:** Phase 2 below. See `plan.md` for ordered Phase 2 slices.

---

## Phase 2 — Directable Craft (next)

**Goal:** close the gap between "procedural motion-grammar short" and "anime-crafted
shot". The creator gains finer *direction* (timing, emphasis, gaze, staging), while the
system keeps owning craft execution. Target: side-by-side still strips and a 3-minute
pilot that visibly read as anime craft, with measured cost/quality tables.

**Workstreams and candidate modules (each slice gets its own experiment + ADR):**

1. **Timing tokens & shot rhythm** (`lumen/creative/kit.js` + `lumen/packs/anime/shots.js`):
   `hold`, `anticipation`, `impact`, `smear` modifiers on shots/cues; action smears and
   impact frames. *Metric:* still strip per token; timing of hit/smear vs audio onset;
   render cost delta.
2. **Pose & gesture library** (`lumen/packs/anime/rig.js`): turn, both-arm reach, run with
   torso lean/arm swing, walk approximation, hand-to-face gestures. *Metric:* 5×5 pose
   sheet review; SVG-size and frame-ms budgets.
3. **Eye/gaze & facial acting** (`rig.js`): look target, lid shapes, brow nuance, viseme-
   driven mouth refinement. *Metric:* expression×gaze matrix stills; viseme coverage
   measurement.
4. **World-building upgrades** (`lumen/packs/anime/backdrops.js`, `symbols.js`): classroom,
   train interior, shrine, seaside, night city; light shafts, rain reflections/splashes,
   lightning variant; prop symbols. *Metric:* setting×time×weather matrix clean/deterministic;
   stills review per backdrop.
5. **Two-character staging & continuity** (`shots.js`, kit): over-the-shoulder, distance/
   height/facing, two-shot blocking; scene-state carry-over (outfit/time/weather) with
   explicit declarations. *Metric:* staging stills; continuity check unit tests.
6. **Authoring speed:** animatic mode (low-res fast previz render/stills) and a Fountain
   importer (ADR with parser scope + tests; errors aggregated like `CreativeError`).
   *Metric:* pilot authoring time and animatic vs final render time ratio.
7. **Audio direction:** score structure check (scene alignment, dynamics envelope),
   SFX/ambience expansion for new settings, Rhubarb Lip Sync and/or forced-alignment
   evaluation ADR (MIT sidecar; preserves deterministic frame path). *Metric:* alignment
   agreement vs current heuristic; SNR/loudness regression checks.
8. **3-minute pilot (Phase 3 bridge):** 6–8 scenes, all framings, both neural providers,
   1080p timing probe. *Metric:* full evidence JSON (cold build stages, cached rebuild,
   strict checks, artifact hashes, loudness/SNR, frame capture fps, memory).

**Planned exit criteria:**
- Each workstream slice has: code in pack/kit only (no core edits unless contract
  versioned), an experiment JSON, an ADR, review stills, and a guard test where logic
  branches/loops/parsers were added.
- Baseline comparison table in evidence: SVG bytes, ms/frame, strict checks, loudness/SNR
  before vs after, pack matrix still 100 % clean/deterministic/asset-free.
- A 3-minute pilot built via the kit with 44+/44 strict checks, plus measured 1080p
  capture fps and build stage times.
- Legacy suite, Signal strict, The Last Light checks and published hashes unchanged.
- Debt items from Phase 1 addressed or explicitly re-deferred: cast `role` validation,
  inert score `preset` key, no-dialogue SNR test via a silent demo (or test fixture),
  Rust/Chrome-launch doctor note surfaced.

**Risks / unknowns:** procedural rig fidelity may plateau — evaluate Rhubarb/forced
alignment and svgo/flubber only with an experiment (ADR-004 candidates); more complex
SVG increases raster time (budget: keep full-frame capture within measured Phase 1
envelope or gate via `quality`); Fountain importer scope can balloon (limit grammar
subset and document); score checks risk dictating taste rather than verifying structure.

---

## Phase 3 — Episode Assembly

**Goal:** a 22–24 minute episode (acts, cold open, OP/ED if any, eyecatch, next-episode
preview, chapters, credits) built from project data with zero core edits, green strict
checks and full evidence.

**Modules / workstreams:**
- Series bible (`series/<slug>/`): recurring cast, world/palette packs, voice specs, sound
  identity; imported by episode kits (data-level reuse, no core imports).
- Episode manifest & compiler: segments/acts with explicit durations and boundaries,
  chapter markers, multi-part SRT, title/credit cards.
- Continuity ledger (data) + checks: declared outfit/time/weather/prop state and
  per-character knowledge; validation over declaration.
- Batch build/check: per-segment stages and episode-level assembly; incremental rebuilds
  driven by fingerprints; optional segment-level parallel rendering.
- Studio review notes: annotations exported as data for revision loops; chapter scrubbing.
- Subtitle tracks and optional localisation scaffolding (no cloud).

**Exit criteria (targets):**
- 3-minute pilot extended to a 22–24 minute episode manifest; full cold build time, stage
  breakdown and cached rebuild time recorded in an experiment JSON (no unmeasured claims).
- Recall/cut continuity checks green; episode strict checks pass; published legacy hashes
  unchanged.
- Memory/time stays within the 3.3 GB laptop envelope or the minimum documented hardware
  is revised with evidence.

**Risks:** long-form render wall time on CPU-only hardware (needs worker/memory budget
experiment before committing); context/RAM for 30+ min timelines; continuity bookkeeping
may become creator busywork (keep declarations minimal and overridable).

---

## Phase 4 — Scale & Robustness

**Goal:** episode-scale throughput and failure recovery with measured budgets and an
optional post pipeline.

**Candidates:**
- 1080p episode throughput benchmark and worker tuning (1–4 workers, file vs stream, memory
  ceiling); worker crash retry / per-frame retry and resume-from-frame.
- Rasterizer experiment: resvg (Apache-2.0/MIT) vs headless Chrome for frames/stills.
- Optional Anime4K-style post-upscale experiment (quality vs time, must stay optional).
- OpenTimelineIO export (interchange), segmented/parallel episode renders.
- Voice: F5-TTS/StyleTTS2 or other voice-acting/cloning evaluation ADR (GPU/weights terms
  review first); alternate TTS chain experiments; possible Piper/model swap handling in
  cache key.
- Memory/time/size budgets recorded per stage; regression thresholds in checks.

**Exit criteria (targets):** published time/size/loudness/quality report at episode scale;
crash-recovery test (kill a worker mid-render, resume, byte-equivalent output); resvg
decision ADR with measured stills parity and speed; all optional tools remain removable
without core edits.

**Risks:** streaming sink only works from t=0 (resume with file sink); resvg SVG feature
gaps; model licensing for cloning; 3.3 GB RAM caps worker count.

---

## Phase 5 — Studio & Collaboration

**Goal:** a new creator can go from blank folder to reviewed episode cut using only
creative decisions and Studio.

**Candidates:** timeline view with cue scrub + chapter navigation, review annotations
round-trip, project template gallery, pack registry/marketplace conventions (local-first,
no network fetch in build/render), localisation workflows, diff/compare of two cuts.

**Exit criteria (targets):** measured creator workflow walkthrough (commands + screens,
time to first still/animatic/final cut); templates/packs installable without core edits;
Studio interaction checks remain green on all projects.

**Risks:** scope creep into a full NLE; browser-only editing needed before UI complexity
is worth it; keep Studio a viewer/reviewer/exporter unless evidence justifies editing.

---

## Phase 6 — Continuous Craft (recurring)

**Goal:** the system is never "finished"; the improvement loop in
`design_philosophy.md` §9.2 is the product.

**Practice:**
- After every film/pilot, score each §7 module against the §2 dimensions from actual
  rendered work; pick the weakest dimension and run one measured vertical slice.
- Keep monthly/iterative review notes in `plan.md` and ADRs in `report.md`; append
  changelog entries here and in `design_philosophy.md` §14.
- Re-evaluate the open-source landscape (§8) when new projects appear; adopt only via
  experiment + ADR + license check, keeping the GPL boundary (Piper optional subprocess).
- Never delete failed evidence; superseded claims stay in history with supersession links.

**Exit criteria:** none (continuous). Standing gates: reference projects green, evidence
tracked, no undocumented quantitative claims.

---

## Phase 2 completion record (2026-12-23, appended; historical Phase 2 text above unchanged)

**Status: complete (with recorded deviations/debt).** Evidence:
`out/experiments/phase2_craft.json` (`experiments/exp_phase2_craft.mjs`, experiment 15),
refreshed `out/experiments/creative_layer.json`, ADRs 016–026 in `report.md`, contracts C7
in `contract.md`, flow in `pipeline.md` P7, validation in `plan.md`.

**Candidates delivered**

| Candidate (from Phase 2 section above) | Status | Evidence |
|---|---|---|
| Timing tokens (`hold`, `anticipation`, `impact`, `smear`, `hitAt`) + action smear | **Done** — pure interpreter + rendered white/black flash + 2 ghosts | ADR-016; `phase2_craft.json → timing_tokens`; 36/36 framing sweep; `tests/timing.test.mjs` |
| Pose & gesture library (turn/reach/run/walk/point/bow etc.) | **Done** — 8 poses, 6 gestures, 7 expressions | ADR-017; pose×gesture 48/48 clean/det, 46 unique; `tests/acting.test.mjs` |
| Eye/gaze acting + visemes | **Done** — 6 gazes, 5 eye states, partner gaze, Rhubarb A–H/X mouths | ADR-017; 9 mouth rigs clean/det/unique |
| Backdrops: classroom, train, shrine, seaside, night city; room light shafts; rain/lightning | **Done** — 10 settings, storm weather, ambience targets | ADR-018; 1,200/1,200 matrix; 18 bolt/27 flash frames across 9 cycles in 30 s scan |
| Two-character staging + continuity helpers | **Done** — 4 stagings, outfit carry/override snapshots, back rig, role validation | ADR-019; 4/4 stagings, 25/25 back-view rigs |
| Animatic mode + Fountain importer (+ scope ADR) | **Done** — `lumen animatic`, Fountain subset, `lumen import` | ADR-020; 5 scenes/10 shots from 48-line sample; 6.8 s wall animatic, 2.33× capture speedup |
| Score structure check + alignment evaluation ADR | **Done** — scene alignment + RMS envelope; aligner evaluated and deferred | ADR-021, ADR-022; 4/4 films aligned, spreads 6.63/5.99/7.77/7.72 dB |
| 1080p episode pilot (3-min target, 6–8 scenes) | **Partial by design** — 47.3 s, 6 scenes, 14 shots, all framings, 8 cues, 8 SFX, strict 46/46 | ADR-023; `phase2_craft.json → pilot`; throughput 23.3 fps capture / 8.07 fps end-to-end at 1080p |
| (extra) doctor probes + Afterglow rebuild + evidence refresh | **Done** — doctor optional 6/6; Afterglow MP4 `b96cbec2…`, cached rebuild stable | ADR-025; `creative_layer.json` |

**Deviations / debt carried forward**

- Pilot is **47.3 s**, not 3 minutes (1080p build cost ~140 s wall on the reference laptop;
  3-minute/22-min production moved to Phase 3 with throughput tuning). ADR-023.
- **Neural forced aligner deferred**; heuristic timing + Rhubarb mouth alphabet only.
  ADR-022.
- **`-shortest` last-frame trim edge** documented, **not fixed** in core; pilot worked
  around by 3.2→3.3 s, animatic still trims 237/238 frames. ADR-024 → Phase 4 candidate
  (mux frame-count guard + test).
- Afterglow MP4 hash changed (`95ed3f4d…` → `b96cbec2…`) by design after pack changes;
  master/poster hashes and all published legacy hashes unchanged. ADR-025.
- Still level-1.5 craft (procedural rig/backdrops, additive pose+gesture collisions,
  fixed 2-ghost smear, simplified back rig, no scripted lightning); no human listening/
  visual-quality study; 1080p numbers from one laptop with 2 workers; main-process RSS
  excludes Chrome/ffmpeg.

**Exit criteria check:** each candidate implemented, additive (no core edits beyond checks/
CLI/fingerprints as contracted), measured with tracked JSON, covered by tests (47/47), and
legacy verification unchanged (36/36, signal 46/46, the_last_light 41 pass/3 skip, 5
published hashes). ✓

**Next: Phase 3 — Episode Assembly** (unchanged section above): 3-minute 1080p episode
pilot with 6–8 scenes → long-form manifest, per-segment build/caching, chapters/SRT/
credits, episode checks, review sheets; pull forward worker/memory tuning if 1080p
throughput blocks, and fix ADR-024 mux guard. Phase 4 candidates (rendering backends,
crash recovery, resvg, optional upscale) remain open. Phase 6 continuous craft loop
continues after every film.

---

## Phase 3 progress record (2026-12-24, appended; historical Phase 3 text above unchanged)

**Status: slice complete; long-form exit criteria open.** Delivered the 3-minute 1080p
episode pilot (`series/paper_lanterns/bible.mjs`, `projects/paper_lanterns_ep1/`), the
series-bible + episode compiler/report/layout-check layer, MuxGuard (resolves ADR-024),
the Three.js/craft research decision and the manual frame rubric. Evidence:
`out/experiments/phase3_episode.json` (experiment 16), `out/experiments/threejs_eval.json`
(experiment 17), ADRs 027–031 in `report.md`, contracts C8, flow P8, `plan.md` Phase 3
snapshot.

| Phase 3 workstream | Status | Evidence |
|---|---|---|
| Series bible (`series/<slug>/`) recurring cast/format/style/audio/delivery | **Done (data merge)** — `lumen/creative/series.js`; episode values win; inputs not mutated | ADR-028; Hina/Sora/Narrator casts merged; 11 test files / 54 tests |
| Episode manifest/compiler — segments, explicit durations, boundaries, cards, chapters | **Done (3-min slice)** — 8 segments, 16 scenes/chapters, 40 shots, 30 cues, 27 SFX, title/end cards, 30-cue SRT | ADR-028, ADR-030; layout problems `[]`; 49/49 strict checks |
| Batch build/check + cached rebuild | **Partly done** — whole-episode stage cache only; no per-segment cache/partial render | ADR-030; 7/7 stages cached, 1.02 s wall / 0.3 s engine, hashes unchanged |
| `-shortest` last-frame trim edge | **Fixed** — MuxGuard (`muxAudioPadSeconds`, `audioArgs`, `mux_audio_guard`); resolves ADR-024 | ADR-027; tiny real mux 3/3 frames, pad 0.006 s; pilot 180 s pad 0 |
| Continuity ledger + recall/cut checks | **Not started** (existing outfit continuity only) | Open |
| Studio annotations / chapter scrubbing | **Not started** | Open |
| Multi-part SRT / localisation scaffolding | **Not started** (one SRT; chapters in report) | Open |
| Research decision: Three.js + procedural craft + skills read-only | **Done** — not a core dependency; 8 backlog items; manual frame rubric | ADR-029; 10 repos, 12 skills; `docs/RESEARCH_CRAFT.md` §9, `docs/FRAME_RUBRIC.md` |

**Measured (one laptop, 2026-12-24):** pilot cold build wall **634.79 s** (10:34.79) /
engine 633.7 s, main peak RSS 1,875,424 KB (excludes Chrome/ffmpeg), strict **49/49**;
capture 449.49 s = **9.61 fps** effective with 2 workers (2166/2154 frames, avg
195.69/196.82 ms, p50 191.43/191.95, p95 281.73/281.31), end-to-end 6.81 fps, render
70.8 % of wall; audio −16.0 LUFS I, LRA 3.3, TP −1.5 dBFS, mean dialogue SNR +10.0 dB;
MP4 140,632,239 B (`65735fdc…`), master 51,840,102 B (`8cc486fd…`), poster PNG 550,535 B
(`d156fad0…`), SRT 1,774 B (30 cues); cached rebuild 1.02 s wall / 0.3 s engine, 7/7
cached, strict 49/49, hashes unchanged; core tests **54/54**; legacy checks and 5
published hashes unchanged. Research: `three@0.188.0` unpacked 19,225,311 B / 1,271
files; base module+core 2,175,964 B; `SVGRenderer.js` 17,925 B (no advanced shading,
no textures, no shadows); local WebGL2 only SwiftShader (trivial software probe draw
median 19.3 ms, JPEG screenshot 63.9 ms across runs — not GPU throughput).

**Exit criteria check (Phase 3 section above):**
- 3-minute pilot built/measured ✓; **22–24 minute episode manifest** ✗ (open — no
  long-form build, per-segment caching, audio stress test or review pass).
- Episode strict checks pass, layout/report verified, published legacy hashes unchanged
  ✓ for the 3-minute slice; cut-continuity checks beyond outfits ✗.
- Laptop envelope: 3-min cold build fits the 3.3 GB laptop (main RSS 1.88 GB excluding
  Chrome/ffmpeg); 22–24 min memory/time unmeasured ✗.

**Debt carried:** 22–24-min assembly + per-segment build/partial render + batch still
review sheets + chapter/credits checks at scale; research backlog items 1–8 are
unimplemented/unmeasured; rubric is manual only; neural forced aligner deferred
(ADR-022); no human listening/visual-quality study; measurements from one laptop.

**Next:** finish Phase 3 long-form episode assembly/orchestration (22–24 min) and scale
measurements, then Phase 4 scale/robustness candidates; Phase 5 Studio/collaboration;
Phase 6 continuous craft via measured vertical slices. Research backlog additions are
tracked below (append-only).

---

## Phase 6 craft backlog additions (2026-12-24, research pass)

Borrowed ideas only (no repo/skill code copied or installed); each needs an experiment +
ADR before becoming a shipped claim. Details and sources: `docs/RESEARCH_CRAFT.md` §9.6.

1. **P1 — SVG procedural flora pack:** seeded branch skeleton (competing tropisms + crown
   envelope, allometric radii), light-exposed blossom placement, emitted as paths/circles/
   `<use>`; pure generator + structural tests.
2. **P1 — Shape-grammar architecture pack:** JSON `split/repeat/inset/emit/nil` rules,
   per-path hash seeds, plot ownership; emit SVG polygons/rects/lines; no `eval`.
3. **P1 — `<use>` instancing + byte/capture budget:** repeated blossoms/windows/lanterns/
   rain in `<defs>`; measure SVG bytes and Chrome capture time.
4. **P1 — Lighting/contact-shadow polish against `docs/FRAME_RUBRIC.md`:** named key side,
   hue-bearing shadows, soft contact shadows/AO, warm translucent lantern gradients,
   ~10–15% loud-chroma placement on subject, shadows deep but readable.
5. **P1 — Deterministic motion QA/contact-sheet critic:** pure time sampling, story
   stills/contact sheets, independent critic pass; checks for pops/title collisions/
   frozen stretches/loudness faults.
6. **P2 — Weather secondary motion:** seeded wind field for petals/leaves/embers, flutter
   phases, depth layers, follow-through timing.
7. **P2 — Seaside water/caustics layer:** golden-angle wave sums, additive caustic cells
   clipped to water, layered refraction shimmer, optional koi/rings.
8. **P3 — Optional Three.js previs aid:** only if a measured creator-side 3D blocking need
   appears; browser-side authoring aid outside build/render/checks; reversible.

---

## Phase 6 modularization & audit record (2026-12-24, appended)

**Status: structural prerequisite complete; craft backlog items remain open.**
The built-in anime pack is split into 53 pure ESM modules under
`lumen/packs/anime/{backdrops,rig,shots,symbols}/` with 2-line compatibility facades
(`palette.js`/`timing.js`/`index.js` flat), all <=175 lines (ceiling 220). `tools/audit.js`
(`npm run audit`) statically enforces size, purity (no classes/state/clock/random/console/
Node/browser globals/dynamic exec/assets), import/re-export validity, no unused imports
and no cycles; non-pack files >400 lines are advisory only. Evidence:
`out/experiments/modularity_audit.json` (2,089 B, PASS, 0 violations), experiment 18/18
in `experiments/run_all.sh`; `tests/modularity.test.mjs` → core suite 57/57 (12 files);
post-split golden oracle 581 checks / 0 mismatches; 5 published legacy hashes unchanged;
`docs/CODEBASE_MAP.md` §9, ADR-032, C8.6, P9, plan record. No visual quality change yet:
the frame-rubric rewrite of `seaside`, `street`/`nightcity` and `abstractBg` (plus other
weak frames) is the next Phase 6 measured vertical slice; long-form Phase 3 exit criteria
remain open/deferred.
