# Lumen Design Philosophy — how we build an anime-episode-grade, code-only film system

**Status:** living document · **Created:** 2026-12-23 · **Policy:** append-only. Never rewrite
history: add dated sections, ADR entries and superseding decisions at the end. Numbers marked
**(measured)** come from JSON evidence under `out/experiments/`; numbers marked **target** are
design goals that must earn their place with a measurement before they are called achieved.

**Related docs:** `contract.md` (interfaces and promises), `plan.md` (build plan),
`pipeline.md` (end-to-end production flow), `roadmap.md` (phased sequence),
`report.md` (ADR-ready decision log), `docs/SYSTEM_PLAN.md` (v2 engineering record),
`docs/RESEARCH.md` (research notes).

---

## 0. How to read and extend this document

1. This is the **why** and the **what good looks like**. `contract.md` is the **interface**,
   `pipeline.md` is the **flow**, `roadmap.md` is the **order**, `report.md` records **decisions**
   as ADRs. When they disagree, the newest dated ADR wins and the other docs get an appended note.
2. Every serious change follows the same loop:
   **question → smallest prototype → measurement → ADR in `report.md` → integrate → guard test → append here**.
3. A module is never "done". It is **good enough at a declared level** with a dated scorecard
   (§7), known gaps, and a next experiment. Scrutiny is continuous, not a phase.
4. We do not delete uncomfortable numbers. Failed experiments stay in `out/experiments/` and are
   cited; that is how the system learns.

---

## 1. Manifesto: what Lumen is and is not

**Lumen is a creative-production system, not a film.** Any given movie (`The Last Light`,
`Signal`, `Afterglow`, an episode of a series) is *an output of the system*. The system is the
asset. Its job is to take a creator's **taste and decisions** (who the characters are, how they
look, what happens, how it sounds and feels) and handle **everything else**: staging, camera,
rigging, lip-sync, lighting, background painting, animation timing, compositing, voice synthesis
and processing, scoring, sound effects, mixing, mastering, QA, packaging, previewing and
revision.

Five commitments define us:

1. **Decisions in, frames out.** A creator should spend attention on story, character, emotion,
   rhythm, style and sound direction — not on Bézier coordinates, ffmpeg flags, keyframe
   interpolation or loudness math. If a creator has to hand-author a path for a common intent,
   the system is incomplete.
2. **Code-only, asset-free renders.** Every frame is a deterministic SVG document produced by
   pure functions of time; every sound is synthesised or locally TTS-processed. No external
   image, audio, font-outline or video assets inside rendered films. Local open-weight TTS models
   are inputs to *voice synthesis*, not embedded media in frames. This constraint keeps films
   reproducible, auditable, portable and legally clean.
3. **Anime craft, not "vector clip-art".** Anime quality is a set of *disciplines*: layout and
   composition, character appeal and acting, controlled timing, staged lighting and colour,
   photographic compositing, layered sound. We implement those disciplines as explicit,
   inspectable primitives and packs, not as one-off hand-tuned scenes.
4. **Modular to the bone; extend without editing core.** Visual packs, rigs, backdrops, TTS
   providers/chains, score presets, SFX registries and projects plug in through small contracts.
   Core (`lumen/core`, render, audio pipeline, CLI) never imports a project by name.
5. **Evidence over assertion.** Every performance, determinism, quality or cost claim points to
   a reproducible experiment and a JSON result. Docs that drift from measurements are bugs.

**What Lumen is not (red lines):** not a cloud render farm, not a GUI-first NLE, not a wrapper
around an external full-film generator, not a system that silently decides story or character
choices, and not a place where the creator's taste is overwritten by defaults without a report.

---

## 2. What "anime-episode level" means

"Anime episode level" is not one property. It is the simultaneous satisfaction of nine
dimensions. Each dimension has a **bar** and a **way to check it**. A film is episode-worthy when
all nine are green on the same cut.

| # | Dimension | What good looks like | How Lumen checks / will check it |
|---|---|---|---|
| 1 | **Story & emotion** | Clear want/obstacle/turn; scenes earn their length; dialogue is speakable; silence and holds are used as deliberately as lines | Creative-kit schema enforces cast/scene/shot/dialogue completeness; `pipeline.md` stage gates (animatic read-through, beat sheet); future: beat-coverage and pacing metrics (lines/min, hold ratio) |
| 2 | **Character appeal & acting** | Characters read at a glance (silhouette, palette, hair, outfit); faces act (eyes, brows, mouth, blush, gaze); poses and gestures have intent; continuity of design across shots | Pack-level golden stills reviewed frame by frame; expression/pose coverage in kit; continuity tests (same character id → same palette/rig) |
| 3 | **Staging & cinematography** | Every shot has a clear subject, intent and camera idea; framing grammar (wide/medium/close/two/insert/action) is used purposefully; eye-lines and screen direction are consistent; cuts land on motion or sound | Shot grammar in `lumen/packs/anime/shots.js`; check for shot variety and continuity; future: composition lint (thirds, headroom, subtitle safe-area) |
| 4 | **Motion & timing** | Not "everything eases linearly": holds, anticipation, overshoot, secondary motion (hair, cloth, particles), blinks, lip-sync, camera pushes, impact frames; action reads in 3–5 frames | Deterministic motion primitives; frame-by-frame diff review; timing table per shot; future: `timing` fields (hold, smear, impact) in the kit |
| 5 | **Background art & colour design** | Backgrounds are composed paintings, not gradients: depth layers, atmospheric perspective, light direction, weather, time-of-day palette scripts; colour supports emotion and continuity | Procedural backdrops (rooftop/hill/room/street/abstract) × 4 time palettes × weather; per-scene colour script; future: more settings and an art-direction pack API |
| 6 | **Compositing & photography** | Light feels photographed: bloom/glow, diffusion, light shafts, rim light, depth haze, particles, vignette, grade; layers integrate characters into backgrounds | Composer style + per-shot lighting tokens; SVG filters kept bounded for speed; measured SVG size/render time budgets (`svg_profile.json`, `render_v2_bench.json`) |
| 7 | **Sound** | Voices are intelligible and characterful; lip-sync and word timing match; score adapts to scene emotion; ambience places the scene; SFX punctuate action; mix protects dialogue, hits loudness targets | Measured: WER/ASR QA, dialogue SNR, LUFS/TP/LRA, audio determinism v2 (`voice_bakeoff.json`, `audio_determinism_v2.json`); adaptive score preset; future: music-structure alignment check |
| 8 | **Continuity & craft discipline** | Same sky, same light, same character colours, same fonts, same margins, same subtitle style across the episode; no pop, no accidental drift, no broken frame | Deterministic pure functions; per-project style/layout tokens; build fingerprints; strict checks; frame-hash determinism tests |
| 9 | **Production reliability** | Rebuilds are incremental and byte-stable; a 20+ minute episode is a pipeline run, not a heroic manual export; failures are diagnosable; every deliverable is verified | Build manifest caching (measured: cached legacy rebuild 1.08 s vs 98.92 s fresh in `legacy_parity.json`); strict checks; worker scaling and streaming benchmarks; future: episode-scale batch orchestration |

**Quality gates (targets to validate, not yet claims):**

- Zero broken/missing frames across a full episode render; frame count exact.
- All strict checks pass on every delivered project.
- Dialogue WER ≤ 5% on processed stems for neural voices (measured baseline: Signal processed
  stems 0% / 7 of 7 exact, The Last Light 8.26% — `voice_bakeoff.json`).
- Master within ±1.0 LU of target, true peak ≤ target; dialogue SNR ≥ +7 dB (the check floor).
- Determinism: identical inputs → identical MP4 frames (measured: 12/12 render-v2 runs identical
  `914b103e…`, `render_v2_bench.json`); audio stems byte-identical (measured: 24/26 files,
  14/14 WAVs, `audio_determinism_v2.json`).
- Render budget: a 24-minute 1080p24 episode (34,560 frames) should complete unattended within a
  bounded wall-clock budget with dynamic workers; we will publish measured fps at episode scale.
- Creator effort: new 15 s short from a creative kit with **zero** visual/audio hand-coding.

---

## 3. How anime is actually made — and how Lumen maps to it

Anime production is a layered, specialised pipeline. Lumen is a **compressed, code-native
production studio**: each traditional department becomes a module with a contract, a measurable
output and a creator-facing intent.

| Traditional stage | What it decides / produces | Lumen equivalent | Creator decides | System owns |
|---|---|---|---|---|
| Concept, series bible, episode premise | World, cast, tone, season arc | Creative Kit (`lumen/creative/kit.js`) + project scaffold | Everything: title, logline, cast, looks, voices, scenes, beats, sound direction | Validation, defaults, consistency, derived assets |
| Script / screenplay | Dialogue, scene order, beats | Kit scenes/shots/dialogue; Fountain import (roadmap) | Story and lines | Auto-timing estimates, subtitle wrapping, overflow detection |
| Episode breakdown / beat sheet | Scene list, A/B plot, cold open, eyecatch | Scene/shot list with labels and durations | Structure, pacing intent | Contiguity, duration sums, check expectations |
| Storyboard / ekonte | Framing, camera, action, dialogue timing | Shot framing grammar (`wide/medium/close/two/insert/action`), poses, expressions, camera moves, cards/captions/symbols | Shot intent (framing, mood, focus, pair, symbol, card, caption) | Composition, camera path, staging, cut handling |
| Layout / setting | Spatial staging, perspective, screen direction | Backdrop layer system + character placement engine | Setting, time of day, weather | Scale, crop, eye-line, safe areas |
| Character design / model sheets | Silhouette, palette, hair, outfit, expressions | Character rig (`lumen/packs/anime/rig.js`) + normalized cast profile | Colours, hair style, outfit, expression, roles, voice | Rig proportions, cel shading, eye/face system, rim light, lip-sync mapping, blink and hair sway |
| Key animation (genga) + in-betweens (douga) | Acting, timing, secondary motion | Pose/camera/particle primitives; deterministic time functions | Pose intent, action feel, expression beats | In-betweens, easing, secondary motion, holds, impact frames (roadmap: timing tokens) |
| Clean-up & colour | Consistent line, flat colour, shadow shapes | Colour-normalized SVG primitives, palette system | Colour choices and accents | Shading logic, palette derivation, lighting tint |
| Art / background painting | Painted worlds with depth and atmosphere | Procedural backdrops: rooftop, hill, room, street, abstract; weather; time palettes (`lumen/packs/anime/backdrops.js`) | Setting, time, weather, scene mood | Skies, skies' clouds/stars, skyline, interiors, rain/snow/petals, depth layering |
| Compositing / photography (satsuei) | Integration: blur, bloom, gradation, light leaks, diffusion, grain | Composer finish (vignette, finish passes), pack lighting, rim light, beams, overlays, card scrims | Mood, emphasis | Vignette, light shafts, glows, cut fades, camera shake |
| Editing / animatic | Rhythm, cut points, hold length | Compiled absolute-time timeline; shot durations; SRT; Studio scrubber | Durations, order, pauses | Contiguity, frame-exact boundaries, subtitle lead/tail |
| Voice recording (after-recording) | Performance, casting, timing | TTS provider chain + per-cue cache + word/viseme timing | Voice per character (provider, voice, speed, chain, reverb) | Synthesis, caching, trimming, word timing, envelopes, ASR QA |
| Music (BGM) | Theme, mood arc, scene transitions | Score packs; built-in adaptive `preset:anime` (roadmap/current work) | Musical mood, tempo, key, moments | Composition, arrangement, mixing to stems |
| Sound effects (SE) | Foley, impacts, environmental accents | Declarative SFX events + registry (`lumen/audio/dsp/sfx.py`, `sfxevents.py`) | Event type and placement | Synthesis, placement schedule, ducking |
| Ambience | Room tone, weather, air | Per-scene ambience config auto-derived from setting/weather/time | Optional overrides | Layered noise/wind/rain/room synthesis |
| Dubbing mix + mastering | Dialogue clarity, dynamics, loudness compliance | Mixer (ducking, caps/floors) + two-pass EBU R128 master | Target loudness / feel (rarely) | Balance, ducking, loudness, true peak, reports |
| Titles, next-episode preview, eyecatch | Episode furniture | Card shots, captions, abstract pack, score stings | Text and placement | Layout, timing, reveal animation |
| QC / delivery | Conformance, packaging, review | `lumen check` (strict), build manifest, poster/stills/SRT/Studio, evidence JSON | Final approval | Checks, hashes, reports, packaging |

**Takeaway:** every traditional department has a home and a contract. "Modular" means a creator
can swap a rig pack, a backdrop pack, a voice provider, a score preset or an SFX registry without
touching the engine — and a developer can improve one department while its tests measure the
interface, not the film.

---

## 4. Anime craft as system primitives

Anime has a recognisable grammar. We make it explicit so it can be *directed as data* and
*improved as code*.

### 4.1 Shot grammar (layout → composition → camera)

- **Framings:** `wide` (environment tells the story, small figures), `medium` (dialogue and
  acting standard), `close` (emotion, eyes, lip-sync), `two` (relationship, facing pair),
  `insert` (object/emotion symbol, no character), `action` (tilted camera, speed lines, motion).
- **Camera:** each framing gets a deterministic, intentional camera path — slow push-ins for
  emotion, drift for establishing, tilt + shake for action — never a random wobble. Camera
  state is a pure function of shot-local time and shot identity.
- **Staging rules (roadmap):** character placed to look into frame centre; subtitle safe area
  kept clear of faces; headroom rules; screen-direction continuity between consecutive shots;
  cut-on-action; no same-framing jump without intent.

### 4.2 Character acting (rig → emotion → lip-sync → life)

- **Design tokens:** palette per character (skin, hair, eye, outfit, accent, line), hair style,
  outfit, ahoge, role. A character looks consistent in every shot because the rig derives all
  shades from these tokens plus the scene's time palette.
- **Face system:** large anime eyes with iris shading, pupil, dual highlights and lower iris
  glow; lashes and brows; expression table (`neutral, soft, smile, resolve, sad, surprise,
  angry`) controlling eye openness, brow angle/lift, blush, mouth shape; blink schedule derived
  from a character-seeded hash; gaze offset for poses.
- **Lip-sync:** driven by the actual processed voice cue — 30 Hz amplitude envelope plus
  per-word viseme segments (`A/E/O/U/M/F`) from the voice pipeline. Mouth shapes are chosen from
  the viseme timeline and modulated by amplitude; no fake "flapping".
- **Secondary motion:** hair sway, ahoge wobble, twin tails/ponytail rotation, idle bob, pose
  lean, arm gestures, all phase-seeded per character and time so two characters never move in
  lockstep.
- **Lighting integration:** time-of-day rim light on hair, cheek and shoulder; ambient tint at
  night; rim intensity scaled by palette. This is compositing *inside* the rig so characters
  never look "pasted on".

### 4.3 World building (backgrounds → weather → atmosphere)

- **Settings:** `rooftop` (railing, skyline, water tank, antenna), `hill` (layered hills, lone
  tree, grass, fireflies), `room` (window view, curtains, desk, shelf, light beam, dust), `street`
  (perspective facades, windows, crosswalk, lamps, vending machine, wires), `abstract` (disc,
  rings, bands, shards — emotional/insert/action).
- **Time-of-day colour scripts:** dawn, day, dusk, night palettes define sky, sun glow, clouds,
  far/mid/near depth, window light, ground, rim, interior, beam and star density. Scenes can
  override time/weather per shot for cuts and time-skips.
- **Weather & particles:** rain, snow, petals — layered background/foreground with deterministic
  seeded motion; ambient dust motes, fireflies, birds.
- **Depth & atmosphere:** far/mid/near silhouettes, atmospheric haze glow, sun rays, horizon
  light, foreground grass/objects.

### 4.4 Symbols, cards, captions

Anime uses visual punctuation: falling petals, a single snowflake, a letter, a star, birds, a
lantern; title/end cards; small time/place captions. Lumen treats these as first-class shot data
(`symbol`, `card`, `caption`), not post-production hacks.

### 4.5 Photographic finishing

The composer's finish layer (vignette in style), pack-level beams/glows/rim light, cut fades,
card scrims, action speed lines and camera shake give the "photographed" feel. Filters are used
sparingly and measured: SVG size and raster time are budgets (`svg_profile.json`,
`render_v2_bench.json`), and heavy full-frame blur is avoided in hot paths.

### 4.6 Sound as three-act structure

1. **Voice:** provider chain (Flite / Piper / Kokoro / plugin), per-character processing chain
   (pitch/tempo/EQ/compression/reverb/DSP), content-addressed per-cue cache, viseme/word timing,
   envelopes, ASR QA (faster-whisper).
2. **Score:** adaptive procedural score presets driven by the compiled timeline (scene boundaries,
   beats, dialogue density), rendered to float64 stems.
3. **Ambience + SFX:** auto-derived layer recipes from setting/weather/time plus explicit events.
4. **Mix + master:** dialogue-keyed ducking, caps/floors, premix, two-pass EBU R128 loudnorm,
   measurements (I/TP/LRA, SNR per cue and per scene) written to `audio_report.json`.

### 4.7 Episode-level furniture (beyond a single short)

To be a *series* system, not a one-film generator, the following are explicit roadmap modules:
cold open and act structure; OP/ED sequences (reusable template shots + score beds); eyecatch
cards; next-episode preview stinger; chapter markers and scene cards; recurring cast/style pack
shared across episodes; episode manifest with batch render/check; continuity ledger (what
changed when); credits/marquee cards; localization-ready subtitles (`--lang` tracks).

---

## 5. Architecture and modularity philosophy

### 5.1 Layers (dependencies point downward only)

```
projects/<slug>/            creative decisions OR compiled manifests (never imported by core)
lumen/creative/             Creative Kit validator/normalizer + defineCreativeProject compiler
lumen/packs/anime/          built-in reusable visual pack (palette, defs, backdrops, rig, symbols, shots)
lumen/core/                 pure timeline compiler, registry, composer, SVG helpers, cache, SRT
lumen/render/               browser runtime, headless Chrome workers, ffmpeg sinks, stills
lumen/audio/                TTS providers, voice, scorepacks, ambience, SFX, mixer, master
lumen/studio/               project-branded Studio builder + static server with Range
lumen/checks.js             project-derived verification suite
lumen/cli.js                thin orchestration: build / render / voice / audio / stills / serve / check / new / doctor
```

**Browser-safety rule:** anything a project manifest imports (screenplay, packs, creative kit,
project compiler) must be pure ESM with no Node APIs, filesystem, network, clock or randomness.
`lumen/render/bundle.js` compiles the same modules for Chrome and Studio; Node tooling imports
the exact same files. One source of truth per frame.

### 5.2 Core contracts (short form; full form in `contract.md`)

- **Visual pack:** `{ id, version?, defs?(): string, shots: { [kind]: (ctx) => svgString }, overlays?: fn[] }`.
  Shots are pure functions of `ctx` (`t, lt, dur, shot, scene, tl, tg, W, H, style, quality`).
- **Shot data:** `{ id, kind, duration, dialogue?, sfx?, art? }` where `kind` resolves in the
  registry and `art` is pack-specific creative direction.
- **Creative Kit:** creator-facing object (`slug, title, logline, format, cast, scenes, audio,
  delivery, style, checks`) validated and normalized by `normalizeCreativeKit`; compiled by
  `defineCreativeProject` into a regular project manifest whose `packs` include
  `createAnimePack(kit)` and whose `screenplay` is the normalized screenplay.
- **TTS provider:** `{ name, VERSION, word_alignment, synthesize(text, spec, out, ...), voices(ctx), pull?(ctx, voice) }`.
- **Score pack:** Python module with `build_score(tl, cfg) -> Track | ndarray(2, n)`; built-ins
  resolved through `preset:<name>` so projects can use music without owning a `.py` file.
- **SFX registry / chains / projects:** registration without core edits.

### 5.3 Design principles

1. **Data over code for creators; code over data for craft.** A creator declares intent; a pack
   implements craft. When a creator writes code, it should be a *pack* improvement that everyone
   can reuse.
2. **Composition, not inheritance.** `defineCreativeProject` composes kit → screenplay → manifest;
   the engine never special-cases "creative projects".
3. **Deterministic by construction.** No `Math.random()`, `Date.now()`, DOM, filesystem or
   network in frame paths. Seeded hashes, pure easing, explicit time. Randomness in voice engines
   is either cached or pinned for reproducibility.
4. **Unique ids, namespaced alpha.** SVG defs/filters/clips are prefixed (`an-…`) and per-character
   clip ids include the character id, so packs and shots compose without collisions.
5. **Scale through parameters, not forks.** Design basis 1280×720 is cover-scaled and cropped into
   `W×H` (even for square/vertical experiments); resolution, fps and cast are project data.
6. **Content-addressed caching at stage granularity.** Compile/voice/audio/studio/SRT/stills/render
   fingerprints include every input tree (including `lumen/packs`, `lumen/creative`); outputs are
   verified by size/hash; `--force`, `--no-cache`, `--force-voice`, `--only`, `--skip-*` give
   surgical control without breaking published deliverables.
7. **Fail loudly, recover gracefully.** Kit validation aggregates every problem in one
   `CreativeError`; build stages fail with actionable messages; optional artifacts degrade to
   `skip` (strict turns skips into failures).
8. **Evidence is a deliverable.** Each capability ships with a small test for branches/loops/parsers
   plus, where quantitative, an experiment script and tracked JSON summary in `out/experiments/`.
9. **The creator's attention is the scarcest resource.** Every new option must either remove a
   decision from the creator or unlock a creative axis. Defaults are opinionated and documented.

### 5.4 Extension map — how to add things without touching core

| To add… | Implement | Register | Core edits |
|---|---|---|---|
| A new visual style | Pack module exporting `defs` + `shots` | Pass in project `packs[]` (or new pack factory) | none |
| A new setting or framing | New functions in a pack (or new pack) behind a kit field | kit normalizer enum + pack shot `art` handling | creative kit + pack only |
| A TTS engine | Provider object | `lumen/audio/tts/__init__.py` `PROVIDERS` | registry line only |
| A character voice chain | Data in cast or `audio.voice.chains` | voice pipeline resolves by name | none |
| A score style | `build_score(tl, cfg)` module | `projects/<slug>/score.py` or `preset:<name>` in `lumen/audio/scorepack.py` | preset registry line |
| A SFX | DSP function registered in `sfx.py` | Use `type` in screenplay/kit | registry line |
| A film/series | Creative kit or manifest + assets-free code | `projects/<slug>/project.mjs` | none |

---

## 6. The creator workflow: creative decisions only

**Invariant:** the creator never writes SVG, Python, ffmpeg commands, easing curves, camera
math or mix numbers unless they *choose* to go deeper (power-user escape hatch: any field can be
overridden; packs remain the place for craft).

| Stage | Creator provides (creative) | System provides (production) | Gate / output |
|---|---|---|---|
| 1. Conceive | Title, logline, cast names, how they look, voices, scenes, lines, moods, sound direction, delivery preferences | Schema validation with all errors at once; missing-field defaults; timing estimates | `lumen new <slug>` scaffold; `lumen doctor` environment report |
| 2. Kit normalize | (writes `creative.mjs`) | `normalizeCreativeKit` → normalized screenplay, auto-scheduled dialogue, wrapped subtitles, ambience recipes, stills/poster plan, check expectations, score/mix defaults | `lumen projects` / `lumen check --only timeline` |
| 3. Animatic & voice preview | Listen; change voices/lines/speeds | Compile timeline; synthesise cues with caching; word/viseme timing; envelopes; overflow warnings | Timeline + voice manifest; Stills/Studio preview |
| 4. Art & picture | Approve look, framing, pacing, cards | Build anime pack frames: backdrops, rigs, acting, lip-sync, weather, camera, compositing | SVG determinism checks; golden stills; strict SVG checks |
| 5. Sound | Tempo/key/mood, key SFX moments, loudness target | Adaptive score, ambience beds, SFX synthesis, ducking, two-pass master, loudness reports | `audio_report.json`; SNR/loudness checks |
| 6. Finish & package | Final review | Studio bundle, SRT, poster, stills, MP4, build manifest, report | `lumen check --strict` all green |
| 7. Revise | Change a line, duration, colour, expression, shot | Fingerprinted incremental rebuild of affected stages only; deterministic outputs | Cached rebuild timing recorded in evidence |

**What the system must never silently decide:** story events, dialogue content, character
identity/design, who speaks, emotional intent, ending, or the removal of scenes. What it *should*
decide and report: missing technical values, subtitle line wraps, timing feasibility, camera
paths inside a chosen framing, mouth shapes from audio, loudness/ducking, check expectations.

---

## 7. Module scrutiny framework and current scorecards

Every module is reviewed on the same axes:

1. **Contract clarity** — is the interface documented and small?
2. **Determinism** — same input → identical output? tested?
3. **Quality ceiling** — how close to anime-episode craft does it get?
4. **Robustness** — bad input, missing files, edge durations, alternate resolutions?
5. **Performance** — cost per frame/cue/episode; measured?
6. **Extensibility** — can a third party improve it without editing core?
7. **Evidence & tests** — which experiment JSON and test guard it?
8. **Debt** — known shortcuts (`shortcut:` comments) and upgrade triggers.

### 7.1 Creative Kit (`lumen/creative/kit.js`)

- **Purpose:** creator-facing contract; validation + normalization + derived defaults.
- **Status (2026-12-23):** implemented in working tree; tests pending; demo pending.
- **Strengths:** aggregates all validation errors; enum checks + alias mapping; auto dialogue
  scheduling with feasibility errors; subtitle wrapping; auto ambience/score/mix/delivery/check
  derivation; pure/browser-safe (compiles into the project bundle).
- **Gaps / next:** Fountain screenplay importer; per-shot override of score/lighting; richer
  timing tokens (hold, beat, impact); dialogue audio preview durations feeding back into timing
  (currently WPS estimate 2.35); cast relation graph for two-shots; localization fields.
- **Tests required:** valid minimal kit; each validation branch (bad slug, bad colour, unknown
  setting/voice, duplicate ids, auto-timing overflow, two-framing needing two cast, unknown chain,
  bad SFX time/card); determinism (same kit → deep-equal normalized object); defaults snapshot.
- **Definition of Done:** `node --test tests/creative_kit.test.mjs` green; used by `Afterglow`
  demo; kit doc in `contract.md`.

### 7.2 Anime visual pack (`lumen/packs/anime/*`)

- **Purpose:** built-in reusable anime art department: palette + defs, procedural backdrops,
  character bust rig, symbols, shot composition/camera/weather/cards.
- **Status (2026-12-23):** palette + defs and rig implemented; backdrops, symbols, shots and pack
  factory in progress; golden still review pending.
- **Scrutiny plan:** inspect stills per setting × time × framing × weather; fix anatomy/clipping,
  colour contrast, subtitle collisions, SVG size budget; measure SVG sizes and render fps on the
  demo; ensure no duplicate ids in any frame; ensure pure function repeat equality.
- **Quality backlog:** eye acting nuance (gaze, lid shapes), hand/arm poses (reach/turn), body
  variety beyond bust, cloth/hair secondary motion, more backgrounds (classroom, train, shrine,
  seaside, night city), depth-of-field foreground layers, rain splashes/wet reflections, lightning
  variant, sun shafts in interiors, shot-to-shot continuity helpers, insert props (phone, letter,
  umbrella), action smear/impact frames.
- **Definition of Done (level 1):** demo project passes strict checks; stills reviewed for every
  scene; 3+ framings and 2+ weathers demonstrated; deterministic SVG test; SVG size within budget.

### 7.3 Core composer, timeline, registry (`lumen/core/*`)

- **Measured:** frame determinism 12/12 identical MP4s (`render_v2_bench.json`); legacy parity
  fresh vs cached byte-identical, legacy audio ±1 LSB on 2.374% samples (`legacy_parity.json`);
  fonts required for legacy text parity (`font_dependency.json`).
- **Gaps:** subtitle layout for vertical/odd aspect ratios; richer style tokens (letterbox,
  grain); camera affects?; overlays unused by anime pack; schema-level lint for shot continuity.
- **Rule:** core changes require parity tests on both reference projects and published hashes
  checked.

### 7.4 Render engine (`lumen/render/*`)

- **Measured:** v2 file sink 2 workers 15.76 s wall / 11.04 s capture vs legacy 17.59 / 12.66
  (`render_v2_bench.json`); streaming saves 11.53 MB frames / 0 MB? (stream writes no frames) but
  not wall time; signal render 107.65 s wall / 80.55 s capture at 720p24 732 frames, 9.09 fps
  effective 2 workers.
- **Gaps / next:** 1080p episode-scale throughput measurement; worker-count sweep for v2; streaming
  from non-zero start support or explicit error; memory ceiling monitoring; tile-based or
  incremental Chromium screenshot optimization research; crash recovery/retry per frame.
- **Contract:** `renderProject(state, opts)`; deterministic JPEG quality/format; clean frame dir
  semantics; stats JSON path for evidence.

### 7.5 Audio pipeline (`lumen/audio/*`)

- **Measured:** TTS bake-off WER Flite 12.86% / Piper 0–4.76% / Kokoro 0%; determinism Flite 5/5,
  Piper stochastic 0/3, Kokoro 0/4, pinned Piper byte-identical; processed stems WER TLL 8.26%,
  Signal 0%; audio determinism v2 24/26 files, 14/14 WAVs, 0 differing samples; fresh Signal
  master matches published `7ebc27c5…` (`voice_bakeoff.json`, `audio_determinism_v2.json`).
- **Gaps / next:** built-in adaptive score preset (`preset:anime`) work in progress; forced
  alignment / Rhubarb-style lip-sync evaluation; real PiPPER model hash in cache key or documented
  `--force-voice` limitation (currently documented); SFX library expansion; ambience recipes for
  new settings; music structure check; loudness target per project already data-driven.
- **Shortcut ledger:** Piper default/Kokoro stochastic voices require cache or pinned settings for
  byte-determinism; voice cache key does not hash model bytes (use `--force-voice` on model swap).

### 7.6 Checks & QA (`lumen/checks.js`)

- **Measured baseline:** Signal strict 44/44; legacy suite `tools/test.js --strict` 36/36;
  published The Last Light 39 pass / 3 skip (no build manifest).
- **Gaps / next:** guard for no-spoken-dialogue projects (SNR NaN/meaningless when zero cues);
  per-shot SVG quality lint (palette contrast, forbidden external refs already covered); subtitle
  safe-area check against character face positions; episode-level batch check; generated reports.
- **Rule:** checks derive from project data, never film names.

### 7.7 Studio & preview (`lumen/studio/*`)

- **Status:** single project-branded UI via `window.__LUMEN__`; `lumen serve` with Range support;
  legacy defaults preserved; studio bundle 183 KB for Signal.
- **Gaps:** shot timeline with scene thumbnails, A/B comparison, subtitle inspect, voice cue
  re-sync view, review comments export; browser memory for long episodes.

### 7.8 CLI, scaffold, doctor (`lumen/cli.js`)

- **Status (2026-12-23):** build/render/voice/audio/stills/serve/check/voices implemented;
  `new` and `doctor` + fingerprint coverage for `lumen/packs` and `lumen/creative` in progress.
- **Contract for `new`:** create `projects/<slug>/` with `creative.mjs` (copy of template with slug
  substituted), `project.mjs` using `defineCreativeProject`, README; refuse existing directory;
  no core edits.
- **Contract for `doctor`:** report Node, Python versions/modules (numpy, scipy, piper-tts,
  kokoro-onnx, faster-whisper), ffmpeg/ffprobe, Chrome path, fonts (Lato/C059 warning), TTS
  voices/models present, disk space; exit non-zero only on missing hard requirements.
- **Gaps:** `lumen upgrade` migration tooling, project lint command, episode batch commands.

### 7.9 Docs & evidence

- **Status:** README + SYSTEM_PLAN + RESEARCH exist; append-only `contract.md`, `plan.md`,
  `pipeline.md`, `roadmap.md`, `report.md` and this file to be written/kept current. License
  correction for piper-tts (GPL-3.0-or-later, measured from installed metadata 2026-12-23) pending
  in README/SYSTEM_PLAN.
- **Rule:** quantitative claims cite JSON; experiments are reproducible scripts; new decisions get
  an ADR line in `report.md`.

---

## 8. Open-source landscape — what we learn, borrow, or avoid

**Method:** GitHub API metadata snapshot on 2026-12-23 (stars, license, last push), plus docs and
license files read directly. Star counts are context, not endorsement. License facts were checked
from repository metadata/license text; model weights can carry separate terms.

| Project | Stars | License (snapshot) | What it teaches / offers | Verdict for Lumen |
|---|---|---|---|---|
| [OpenToonz](https://github.com/opentoonz/opentoonz) | 8,590 | BSD-style source (GitHub: NOASSERTION; see repo license) | Full 2D pipeline: scenes, levels, Xsheets, compositing, scanning, inbetweening workflows | **Adopt ideas:** stage separation and Xsheet-style timeline thinking; not a runtime dependency |
| [Synfig](https://github.com/synfig/synfig) | 2,578 | GPL-3.0 | Vector tweening, bones, layers, renderer | Study layering/tween model; avoid GPL runtime in core |
| [AnimeEffects](https://github.com/hidefuku/AnimeEffects) | 766 | GPL-3.0 | Mesh deformation, rigs for 2D anime, stale since 2021 | Inspiration for deform rigs only; avoid dependency |
| [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync) | 2,938 | MIT | Audio → mouth shapes (Preston Blair visemes) from actual voice; CLI, OpenToonz/Moho export | **Roadmap candidate** as optional QA/alignment sidecar (MIT, local); our current viseme heuristic is syllable-based — compare rigorously |
| [animeStudio](https://github.com/denerFernandes/animeStudio) | 29 | MIT | Early-stage experiment: character from description, SVG rigs, IK/physics, Rhubarb visemes | **Adopt idea:** character-first creation + SVG rigs validate our kit/rig direction; too early to depend on |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | 21,515 | MIT | Generator-based code animation, editor preview | Study preview/scrubbing UX and scene graph APIs; our pure-frame model is simpler and deterministic |
| [Revideo](https://github.com/midrender/revideo) | 4,302 | MIT | Code-video engine with headless render API, zero-dep core | Validates code-video as a category; browser+ffmpeg architecture similar; no need to switch |
| [Remotion](https://github.com/remotion-dev/remotion) | 80,955 | Remotion License (not OSI) | React-based video; strong preview/render ergonomics | Avoid license/dependency; borrow DX ideas only |
| [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) | 2,181 | Apache-2.0 | Editorial interchange (tracks, clips, timing) | **Roadmap candidate:** export/import for editorial hand-off; JSON schema ideas |
| [Kitsu](https://github.com/cgwire/kitsu) | 814 | AGPL-3.0 | Animation production tracking (shots, tasks, review) | Avoid AGPL dependency; borrow production-tracking vocabulary for episode pipeline |
| [Storyboarder](https://github.com/wonderunit/storyboarder) | 3,998 | MIT (repo metadata) | Storyboarding tool, stale 2024 | Inspiration for board/animatic stage; not a dependency |
| [Fountain](https://fountain.io/syntax/) | — | open syntax | Plain-text screenplay format (scene headings, characters, dialogue, transitions) | **Roadmap:** Fountain importer as creator-friendly input alongside creative kit |
| [Paper.js](https://github.com/paperjs/paper.js) | 15,272 | MIT | Vector scene graph / boolean ops | Possible geometry helper for complex rig shapes; core SVG helpers suffice today |
| [resvg](https://github.com/linebender/resvg) | 4,290 | Apache-2.0/MIT | Fast Rust SVG renderer (usvg/resvg) | **Roadmap candidate:** alternative rasterizer benchmark vs headless Chrome (speed/determinism) |
| [svgo](https://github.com/svg/svgo) | 22,884 | MIT | SVG optimisation | Optional pipeline pre-pass; must prove byte/determinism and visual safety |
| [rough](https://github.com/pshihn/rough) | 21,672 | MIT | Hand-drawn sketchy graphics | Style idea for future hand-drawn/rough pack |
| [flubber](https://github.com/veltman/flubber) | 7,053 | MIT | Shape interpolation | Idea for path morphing / smear transitions; current rigs are procedural |
| [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | 6,711 | GPL-3.0-or-later | Local neural TTS (VITS ONNX) used via CLI/venv | **Used as optional local tool** (not bundled into core code); license corrected to GPL-3.0-or-later; pipelines invoke it as a separate program |
| [Kokoro](https://github.com/hexgrad/kokoro) | 10,970 | Apache-2.0 | 82M open-weight TTS with expressive voices | **Used via `kokoro-onnx`**; best WER/determinism-scored quality in bake-off |
| [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | 3,005 | MIT | ONNX runtime package for Kokoro | **Used** in `.tools/py310`; local, no cloud |
| [F5-TTS](https://github.com/SWivid/F5-TTS) | 15,799 | MIT (code) | Flow-matching zero-shot TTS, voice cloning | Roadmap candidate for voice cloning; GPU/heavy; weights terms need review |
| [StyleTTS2](https://github.com/yl4579/StyleTTS2) | 6,396 | MIT | Style/emotion-controllable TTS | Roadmap candidate for emotional acting; GPU/heavy |
| [IndexTTS](https://github.com/index-tts/index-tts) | 25,634 | bilibili-model-license (code/weights vary) | Industrial controllable zero-shot TTS with emotion control, multilingual | Watch closely; license and GPU requirements block core adoption |
| [seed-vc](https://github.com/Plachtaa/seed-vc) | 3,911 | GPL-3.0 (archived) | Voice conversion | Avoid: archived + GPL |
| [ComfyUI](https://github.com/comfyanonymous/ComfyUI) | 152,535 | GPL-3.0 | Node-based generative media | Not core: heavy, GPL, non-code-asset direction conflicts with asset-free renders |
| [pedalboard](https://github.com/spotify/pedalboard) | 6,597 | GPL-3.0 | Audio effects plugins | Avoid GPL dependency; ffmpeg/scipy chains suffice |
| [pyloudnorm](https://github.com/csteinmetz1/pyloudnorm) | 804 | MIT | Loudness measurement | Possible cross-check for ffmpeg EBU R128; not needed as core dependency |
| [librosa](https://github.com/librosa/librosa) | 10,349 | ISC | Audio analysis | Optional experiment tooling; core uses numpy/scipy |
| [Anime4K](https://github.com/bloc97/Anime4K) | 21,902 | MIT | Real-time anime upscaling shaders | Roadmap for post-upscale option; rendered SVG is already resolution-independent |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | 27,712 | MIT | Fast local ASR (CTranslate2) | **Used** for ASR QA of synthesized dialogue in `.tools/py310` |

**Adoption policy**

1. **License firewall:** core runtime stays MIT-compatible (own code + MIT/Apache/BSD/ISC
   dependencies: esbuild, playwright-core, faster-whisper, kokoro-onnx). GPL tools (piper-tts,
   Rhubarb if adopted, OpenToonz, Synfig) are invoked as **external local processes**, never
   vendored or linked into Lumen code. Model weights and voice datasets follow their own cards.
2. **Ideas are free; runtimes must earn their place.** Adopt a dependency only if it passes:
   measurable improvement, offline/local operation, acceptable license, deterministic or cacheable
   behavior, small surface area, graceful absence when not installed.
3. **No cloud in core.** Network/model downloading is an explicit `lumen voices pull` action.
4. **No external media in frames.** Generative image/video models are out of scope for rendered
   frames; local TTS is allowed because it only produces the voice performance input.
5. **Sidecars are optional.** Rhubarb/forced alignment/resvg/Anime4K-style sidecars must be
   optional, measurable, and never break the pure SVG path when absent.

---

## 9. How we break work down and improve continuously

### 9.1 Work hierarchy

```
North-star quality model (§2)
└─ Capability (e.g., "character acting", "episode assembly")
   └─ Module (owns files + contract + scorecard)
      └─ Vertical slice (creator-visible end-to-end increment)
         └─ Experiment (hypothesis + script + JSON evidence)
            └─ Task (≤ a day; one clear diff)
               └─ ADR (decision + alternatives + evidence link)
```

**Granularity rule:** if two engineers (or two agent sessions) cannot tell whom a change belongs
to from module boundaries, the split is wrong. If a module needs another module's internals, the
contract is wrong.

### 9.2 The improvement loop (mandatory for anything non-trivial)

1. **Observe** — review stills/frames/audio, read check output and evidence JSON; name the
   weakest dimension from §2.
2. **Hypothesize** — "close-ups will read better if iris contrast and catchlights increase and
   blush is reduced."
3. **Prototype** — smallest pure change in one module; keep legacy paths intact.
4. **Measure** — render stills slice / run experiment; compare SVG bytes, render seconds, ASR
   WER, SNR, loudness, determinism hashes; save JSON under `out/experiments/` (tracked summaries).
5. **Decide** — write an ADR in `report.md` with context, decision, alternatives, consequences.
6. **Integrate** — commit in a logical unit; add/extend a guard test for branches/loops/parsers.
7. **Document** — append scorecard updates here and in `contract.md`/`pipeline.md` if interfaces
   changed. Never edit old ADR bodies.

### 9.3 Definition of Done (any module change)

- Contract unchanged or explicitly versioned in `contract.md`.
- Pure/deterministic path preserved; no external asset/URL/random/clock in frames.
- One small test covering new logic with branches/loops/parsers (or an experiment JSON when
  measurable).
- Reference projects unaffected: `tools/test.js --strict`, `lumen check signal --strict`,
  published hashes intact unless the change intentionally targets them.
- Evidence recorded or explicitly marked as a design target/todo.
- Risks/skips/limitations written down (ponytail finish line).

### 9.4 Vertical slice order for the current build

1. Creative Kit → `defineCreativeProject` → scaffold (`lumen new`) → doctor.
2. Anime pack (palette/defs → rig → backdrops → symbols → shots) → stills review loop.
3. Adaptive score preset + scorepack `preset:` resolution → mix/master evidence.
4. Demo project `Afterglow` (3 scenes, 2 chars, 720p, installed neural voices) → build to
   ignored `out/afterglow` → strict checks → evidence JSON.
5. Checks guards + tests (`node --test`) + fingerprint coverage for `lumen/packs` /
   `lumen/creative`.
6. Living docs and ADRs; license fixes; commit history.
7. Next slices: shot grammar depth (poses, timing tokens), Fountain importer, episode assembly
   (OP/ED/eyecatch/chapters), batch episode build/check, performance at 1080p/long-form.

---

## 10. Robustness, quality engineering, and operating discipline

- **Determinism:** no clock/random/IO in frame path; seeded hash/noise; pinned Piper settings or
  voice cache for byte-reproducibility; render env pinned (Chrome version recorded in
  fingerprints; ffmpeg version hashed). Test: repeat renders identical.
- **Input robustness:** creative kit aggregates errors; `lumen check` catches missing shots,
  timeline holes, missing WAVs, bad loudness, stale outputs; CLI exits non-zero for hard failures
  and reports skipped optional artifacts.
- **Legacy safety:** `out/the_last_light.mp4` (`85c67aa3…`), `out/audio/the_last_light_master.wav`
  (`4f936e28…`), `out/audio/premaster.wav` (`ea379971…`), `out/signal/signal.mp4` (`0c3e2217…`)
  and `out/signal/audio/signal_master.wav` (`7ebc27c5…`) are published deliverables: never
  overwrite casually; test in scratch dirs (`--out`).
- **Performance budgets:** watch per-frame SVG bytes (sample profile in `svg_profile.json`),
  Chrome capture fps at 720p/1080p, audio build seconds, cached rebuild seconds. New visual
  features must fit the budget or be quality-gated (e.g., `quality` opt).
- **Observability:** `reports/render.json`, `audio_report.json`, `build_manifest.json`,
  `voice_meta.json`, `sfx_schedule.json`, check output, experiment JSON. Every failure should be
  explainable from artifacts.
- **Security & hygiene:** local-first; external URLs never fetched during render; model pulls are
  explicit; `.tools/` (1.4 GB models/venvs), `node_modules`, `dist`, `out/*` (except evidence JSON)
  are gitignored; skills installed via `npx skills add` were reviewed (Snyk medium notices noted in
  `report.md`) and live under `.agents/skills/`.
- **Cost awareness:** CPU-only design validated (no GPU assumed); heavy models optional; voice
  caching turns iteration cost into seconds; build fingerprints avoid re-rendering unaffected
  stages.
- **Licensing discipline:** record installed package licenses from metadata (Piper GPL-3.0-or-later
  corrected 2026-12-23); keep README/SYSTEM_PLAN accurate; cite sources in ADRs.

---

## 11. Roadmap toward anime-episode-grade (append-only; see `roadmap.md` for detail)

**Phase 0 — Foundation (done, measured):** v2 engine, projects (The Last Light, Signal), Studio,
render v2, TTS bake-off, audio determinism, checks, legacy parity, research, git baseline.

**Phase 1 — Creative Production Layer (now):** Creative Kit, anime visual pack, adaptive score
preset, scaffold + doctor, strict checks guard, tests, demo `Afterglow`, evidence JSON, living
docs + ADRs. *Exit:* creator defines a 12–16 s film as pure creative data (no core edits), build
stills pass visual review, demo MP4 passes strict checks, all legacy validations unchanged.

**Phase 2 — Directable Craft (next):** timing tokens (hold/anticipation/impact/smear), more
poses and gestures, richer eye/gaze acting, two-character interaction staging, more backdrops
(classroom, train, shrine, seaside, night city), rain/lighting upgrades, props/symbol packs,
Fountain importer, animatic mode (fast low-res previz), audio score structure checks, Rhubarb/
forced-alignment evaluation ADR. *Exit:* side-by-side stills show clear anime craft improvements;
episode-length 3 min pilot rendered; measured perf/quality table in evidence.

**Phase 3 — Episode Assembly:** episode manifest (acts/cold open/eyecatch/OP/ED/next-episode
preview/chapters/credits), recurring series bible & cast pack reuse, batch build/check, subtitle
tracks, title cards, continuity ledger, Studio review notes. *Exit:* a 22–24 min episode built
from project data with zero core edits; strict checks green; full evidence JSON.

**Phase 4 — Scale & Robustness:** 1080p episode throughput benchmark and worker tuning, crash
recovery, resvg rasterizer experiment, optional Anime4K-style post pass, OpenTimelineIO export,
voice cloning (F5-TTS/StyleTTS2) evaluation ADR, alternate TTS chain experiments, memory/time
budgets. *Exit:* published time/size/loudness/quality report at episode scale.

**Phase 5 — Studio & Collaboration:** richer preview (timeline, cue scrub, review annotations),
project templates gallery, pack registry/marketplace conventions, localization. *Exit:* a new
creator can go from blank folder to reviewed episode cut using only creative decisions and Studio.

**Phase 6 — Continuous craft:** monthly/iterative review of every scorecard; pick the weakest
dimension in §2 from actual rendered work and improve it with evidence. The system is never
"finished"; the loop in §9.2 is the product.

---

## 12. Non-goals and red lines

- No external image/audio/font-outline/video assets in rendered frames; code-only SVG.
- No runtime cloud APIs or network fetches in build/render paths.
- No silent story/character decisions by the system; defaults are explicit and overridable.
- No GPL/AGPL code linked into core; external GPL tools only as optional local subprocesses with
  clear docs.
- No unreviewed "AI magic" that replaces staging/rigging/sound craft; generative models may only
  enter through optional sidecar ADRs that preserve determinism and license clarity.
- No breaking published deliverables or legacy parity without an explicit, documented decision.
- No undocumented quantitative claims; no deleting failed evidence.

---

## 13. Glossary

- **Creative Kit** — creator-facing project definition (cast, scenes, shots, dialogue, look/sound
  direction) validated/normalized by `normalizeCreativeKit`.
- **Visual pack** — reusable pure-SVG shot library with `defs()` and `shots[kind](ctx)`.
- **Rig** — procedural character drawing parameterized by design tokens, expression, pose, speech,
  time.
- **Backdrop** — procedural environment painting parameterized by setting, time, weather, time.
- **Framing** — shot grammar intent (`wide/medium/close/two/insert/action`).
- **Timeline / compiled screenplay** — absolute-time shots, cues, SFX, chapters, frame count.
- **Envelope / visemes** — 30 Hz voice amplitude curve and per-word mouth-shape segments.
- **Stage fingerprint** — SHA-256 of all stage inputs for incremental builds.
- **Evidence JSON** — tracked measurement summary in `out/experiments/`.
- **ADR** — Architecture Decision Record in `report.md` (context, decision, alternatives,
  consequences, evidence).
- **Scorecard** — §7 entry for a module: contract, measurements, gaps, next experiment, DoD.

---

## 14. Append-only changelog

- **2026-12-23** — Created `design_philosophy.md`: north-star quality model, anime production
  mapping, craft primitives, architecture principles, creator workflow, module scrutiny scorecards,
  open-source landscape and adoption policy, improvement loop, roadmap, red lines, glossary.
  Status at creation: Creative Kit + anime pack (palette/defs/rig) in working tree; backdrops,
  symbols, shots, project compiler, score preset, scaffold/doctor, tests, demo, living ADRs and
  piper-tts license fix pending (tracked in `roadmap.md` / `report.md`).
- **2026-12-23 (later) — Phase 1 completion addendum.** All Phase 1 deliverables are now in the
  tree and verified; see `roadmap.md` Phase 1 completion block and `report.md` ADR-005..ADR-015.
  - **Shipped:** Creative Kit v1 (`lumen/creative/kit.js`, aggregated `CreativeError`, auto timing,
    subtitle wrapping), `defineCreativeProject` (`lumen/creative/project.js`), built-in anime pack
    1.0.0 (`lumen/packs/anime/{palette,rig,backdrops,symbols,shots,index}.js`), adaptive score
    preset `preset:anime` + `preset:` resolution (`lumen/audio/presets/anime.py`,
    `lumen/audio/scorepack.py`), scaffold/doctor (`lumen new`, `lumen doctor`,
    `lumen/creative/scaffold.*`), no-dialogue SNR guard (`lumen/checks.js`), fingerprint trees
    covering `lumen/packs` and `lumen/creative`, core tests (`tests/*.test.mjs`, `npm run
    test:core`), demo `projects/afterglow/` (145-line creative kit), evidence script
    `experiments/exp_creative_layer.mjs` → tracked `out/experiments/creative_layer.json`,
    experiments step 14 in `experiments/run_all.sh`, living docs (`contract.md`, `pipeline.md`,
    `plan.md`, `roadmap.md`, `report.md`), and corrected Piper licensing (GPL-3.0-or-later,
    optional local subprocess) in `README.md` and `docs/SYSTEM_PLAN.md`.
  - **Measured (reference machine, tracked in `out/experiments/creative_layer.json`):** anime pack
    matrix 480/480 valid, deterministic, asset-free, no duplicate ids, no NaN/Infinity (5 settings
    × 4 times × 6 framings × 4 weathers; SVG 16,954–75,691 B, mean 41,419 B, 2.58 ms/combo with 3
    renders); 175/175 hair×outfit×expression combinations clean; 6/6 insert symbols; empty cast
    renders; score preset 19.8 s timeline `(2, 950400)` float64 finite deterministic, 4.02 s build
    (pre-master peak 1.2642, rms 0.1742); scaffold 13.6 s / 2 scenes / 4 shots / 3 cues; doctor
    required 5/5, optional 4/4. Demo Afterglow: cold build wall 50.29 s / engine 49.7 s (voice
    8.56, audio 11.16, studio 0.04, srt 0, stills 2.03, render 27.57 s); 475 frames 1280×720@24,
    capture 15.46 s = 30.71 fps effective with 2 workers; MP4 9,517,734 B / 19.79 s container
    (SHA-256 `95ed3f4d…`), master WAV 5.7 MB (`e0527422…`), poster PNG (`6d15e24f…`); audio −16.3
    LUFS I, LRA 4.2, TP −2.5 dBFS, mean dialogue SNR +8.8 dB (min 7); cached rebuild 0.3 s engine
    / 0.81 s wall with 7/7 stages cached and identical artifact hashes; strict checks 44/44; core
    tests 25/25 in ~3.7 s.
  - **Scorecard status updates (supersedes the "not yet shipped" wording in earlier status
    notes; historical text above is left untouched):** §7.1 Creative Kit — shipped, guarded by
    `tests/kit.test.mjs` + `creative_layer.json`; §7.2 anime pack — shipped v1.0.0, measured
    matrix above, still level-1 craft; §7.3–7.4 core/render — unchanged contracts; §7.5 audio —
    score preset shipped, no music-structure check yet; §7.6 checks — no-dialogue guard added,
    no dedicated silent demo yet; §7.8 scaffold/doctor shipped; §7.9 docs & evidence — this doc
    set + `creative_layer.json` tracked.
  - **Scope deviation:** the Phase 1 demo is **19.8 s**, not the 12–16 s stated in §11, because
    Afterglow exercises 3 scenes, all six framings, a title card and both installed neural TTS
    providers (ADR-010 supersedes the 12–16 s target for the demo; the scaffold template stays
    13.6 s). §11's Phase 1 paragraph is preserved as the original target.
  - **Bugs caught and fixed during review/tests (ADR-012):** (1) the kit dropped `framing` before
    the visual pack, so non-medium shots rendered as medium — `art.framing` is now emitted and
    covered by 480/480 `framing_reaches_pack` checks; (2) `wrapSubtitle` collapsed explicit
    newlines before testing for them — explicit line breaks are preserved before whitespace
    collapse; (3) action speed lines sat outside the zoomed camera view — moved inward with
    higher opacity so they read at frame edges; (4) expression with no single focus now applies
    to the listed cast.
  - **Open debt / next:** recorded in `plan.md` and `roadmap.md` Phase 1 completion → Phase 2
    seeds (pose/gesture library, eye acting, backdrops, timing tokens, continuity, Fountain
    importer/animatic, episode assembly). No claim above is a substitute for listening tests;
    neural word timing remains heuristic.
- **2026-12-23 (later) — Phase 2 completion addendum (Directable Craft).** All Phase 2 slices,
  the 1080p pilot and evidence are in the tree and verified; see `roadmap.md` Phase 2
  completion record and `report.md` ADR-016..ADR-026. Historical text above is untouched.
  - **Shipped (all additive; kit stays v1, pack `anime@1.0.0`, engine 2.0.0):**
    - Timing tokens `hold/anticipation/impact/smear/hitAt` with pure phase interpreter
      (`lumen/packs/anime/timing.js`), hit-stop white/black impact flash, 2 smear ghosts;
      framing camera follows timing progress (ADR-016).
    - Acting vocabulary: 8 poses, 6 gestures, 6 gazes (incl. partner resolution + flip
      compensation), 5 eye states, 7 expressions; Rhubarb A–H/X mouth shapes with legacy
      mapping/passthrough/fallback (ADR-017). Neural forced aligner deferred (ADR-022).
    - Backdrops: 10 settings (added classroom, train, shrine, seaside, nightcity) with
      aliases/interiors, light shafts, storm weather with deterministic lightning, derived
      ambience + targets (ADR-018).
    - Two-shot `staging` (`split|faceOff|overShoulder|apart`), back-view rig, costume
      continuity snapshots via scene/shot `outfits`, `role` validation, doctor optional
      rubberband + Chrome headless launch probes (ADR-019).
    - Fountain subset importer + `scaffoldFromKit` + `lumen import`; `lumen animatic` timing
      preview (12 fps, half-scale, streaming, muxed when master exists) (ADR-020).
    - Score structure checks: audio-report scene alignment ≤ 0.05 s + RMS dynamics envelope
      (finite, > −50 dB, spread ≥ 0.5 dB); strict checks now 46 (ADR-021).
    - 1080p craft pilot `projects/paper_lanterns/` (47.3 s, 1920×1080@24, 6 scenes, 14 shots,
      all 6 framings, 8 cues Kokoro/Piper, 8 SFX, explicit craft fields) (ADR-023). Afterglow
      rebuilt after pack changes (new MP4 hash `b96cbec2…`; master/poster unchanged; cached
      rebuild stable) and Phase 1 evidence refreshed (ADR-025).
  - **Measured (reference machine; `out/experiments/phase2_craft.json`, refreshed
    `creative_layer.json`):** timing 10/10 mapping checks + 36/36 framing clean/det; acting
    8/8 pose, 6/6 gesture, 5/5 eye, 6 renders→5 gaze (solo partner→camera), 48/48 pose×gesture
    clean/det (46 unique, 2 documented collisions), 27/27 cross-framing, 9/9 mouth rigs
    distinct; backdrops 1,200/1,200 (10×4×6×5) valid/det/asset-free/no-dup/finite, 16,954–
    86,325 B mean 42,751.5 B, 2.59 ms/combo (2 renders), 10 distinct settings, storm ≠ rain,
    30 s scan on a 32 s shot → 18 bolt/27 flash frames across 9 strike cycles; staging 4/4,
    back-view 25/25 face-free, continuity snapshots render-equivalent, doctor 5/5 required +
    6/6 optional; Fountain 48-line sample → 5 scenes/10 shots/5 cues, 0.25 ms parse+compile,
    10/10 shots clean/det, errors aggregate line-numbered; `scaffoldFromKit` 3 files;
    animatic Afterglow 6.8 s wall, 238 requested/237 muxed, capture 6.21 s (38.34 fps),
    2.33× capture speedup, 0.125× size; score checks all 4 films aligned (delta 0 s),
    spreads 6.63/5.99/7.77/7.72 dB; Afterglow fresh rebuild 41.80 s wall/41.1 s engine, MP4
    9,520,285 B `b96cbec2…`, master 5,702,502 B `e0527422…`, poster 273,144 B `6d15e24f…`,
    cached rebuild 0.91 s wall/0.3 s engine 7/7 cached, strict 46/46; pilot run 2 wall
    140.73 s/engine 140.0 s (render 111.34 s, capture 48.72 s = 23.3 fps; workers avg
    83.07/83.32 ms, p95 103.64/102.01; end-to-end 8.07 fps; 2.25× pixels vs 720p), MP4
    34,218,301 B `74bd8081…`, master 13,622,502 B `bc7702b1…`, audio −16.1 LUFS I / LRA 4.4 /
    TP −3.1, SNR +9.9 dB mean, strict 46/46; core tests 47/47 (~5.3 s).
  - **Bugs / edges found:** pilot run 1 (47.2 s @24) failed 45/1 with 1,132/1,133 frames —
    ffmpeg `-shortest` drops the last frame when `round(duration×fps)/fps > audio duration`
    (also trims animatic 237/238 at 19.8 s @12); documented, not fixed in core, pilot worked
    around by `city_wide` 3.2→3.3 s (ADR-024). The Phase 2 experiment's first lightning scan
    rendered a 3 s shot for 30 s of t, which clamped after 3 s and only sampled cycle 0;
    fixed to a 32 s scan shot. SRT cue counts must split CRLF (`/\r?\n\r?\n/`).
  - **Scorecard status updates (supersedes earlier "not yet shipped/level-1" wording only
    where it refers to Phase 2 scope; historical text above untouched):** §7.1 kit — timing/
    acting/staging/outfits/roles added, errors aggregated; §7.2 anime pack — 10 backdrops +
    storm, 8 poses/6 gestures/6 gazes/5 eye states/Rhubarb mouths, timing interpreter,
    still procedural level-1.5 (no ik/cloth/phoneme alignment); §7.5 audio — score
    structure checks shipped, score still adaptive underscore without leitmotifs; §7.6
    checks — 46 strict checks incl. score alignment/dynamics; §7.8 CLI/scaffold/doctor —
    `import`/`animatic`, doctor probes; §7.9 docs & evidence — `phase2_craft.json` tracked,
    experiment 15 wired.
  - **Deviations / open debt:** pilot 47.3 s not 3 min (ADR-023); no neural aligner
    (ADR-022); `-shortest` edge unfixed (ADR-024); no human listening/visual-quality study;
    1080p throughput measured on one laptop with 2 workers and main-process RSS excludes
    Chrome/ffmpeg; episode-scale orchestration (Phase 3) and crash recovery/resvg (Phase 4)
    remain next; light shafts/dust are implemented for room + classroom (P7/ADR-018).
  - **Next:** Phase 3 Episode Assembly as in `roadmap.md` (3-min 1080p episode pilot,
    segmented builds, chapters/credits, episode checks), pulling mux guard/worker tuning
    forward if needed; keep the Phase 6 continuous improvement loop.
- **2026-12-24 — Phase 3 episode-assembly slice addendum (3-minute 1080p pilot + research decision).**
  The episode slice and the Three.js/craft research pass are in the tree and verified; see
  `roadmap.md` Phase 3 progress record, `plan.md` Phase 3 snapshot, `pipeline.md` P8,
  `contract.md` C8 and `report.md` ADR-027..ADR-031. Historical text above is untouched.
  - **Shipped (all additive; kit stays v1, pack `anime@1.0.0`, engine 2.0.0):**
    - MuxGuard in `lumen/render/engine.js`: pure `muxAudioPadSeconds` + `audioArgs` add
      `-af apad=pad_dur=<pad>` before `-shortest` only when the video span exceeds the
      available audio window; `renderProject` records `mux_audio_guard:
      {audio_duration_s, pad_seconds}` in render reports. Resolves ADR-024 without
      disturbing valid full builds (pad 0). `tests/render_mux.test.mjs` (ADR-027).
    - Series bible `lumen/creative/series.js` (`normalizeSeriesBible`, `applySeriesBible`):
      per-character cast merge, deep style/audio/delivery, shallow format, per-key
      `audio.score` merge; inputs untouched (ADR-028).
    - Episode compiler/report/layout `lumen/creative/episode.js` (`defineEpisodeProject`,
      `buildEpisodeReport`, `validateEpisodeLayout`, `EPISODE_SEGMENT_KINDS`); `lumen
      episode <slug> [--json]`; compile-stage `reports/episode.json` + `manifest.episode`
      descriptor; three conditional checks (contiguous layout, runtime tolerance
      `max(1 s, 2%)`, report match) → full episode strict builds run **49 checks**
      (non-episode builds stay 46). `tests/episode.test.mjs`; 11 files / 54 tests (ADR-028).
    - 3-minute 1080p pilot source `series/paper_lanterns/bible.mjs` and
      `projects/paper_lanterns_ep1/{episode.mjs,project.mjs,README.md}`: 180 s, 1920×1080
      @ 24 fps, 8 segments (title 3 s, op 18 s, act1 52 s, interlude 8 s, act2 73 s, ed
      14 s, preview 8 s, end card 4 s), 16 scenes/chapters, 40 shots, 30 cues (14
      Kokoro/16 Piper, 117 dialogue words), 27 SFX (ADR-030).
    - Research decision (ADR-029): **do not adopt Three.js** as a core renderer, build or
      check dependency — record it only as a deferred optional P3 browser-side previs aid
      outside the render path; borrow 8 procedural/design ideas into the Phase 6 backlog
      (`docs/RESEARCH_CRAFT.md` §9.6); adopt the attached PDF's five checks as the manual
      review rubric `docs/FRAME_RUBRIC.md` (thumbnail ~160 px, light, colors ~10–15% loud
      on subject, readable shadows, depth; 1–5, below 4 OUT, fix weakest first, judge only
      viewed images). No packages, skills or repo code installed/copied.
  - **Measured (reference laptop, 2026-12-24; `out/experiments/phase3_episode.json`,
    `out/experiments/threejs_eval.json`):**
    - Pilot cold build (`/usr/bin/time -v node bin/lumen build paper_lanterns_ep1
      --strict-check --workers 2 --streaming`, measured once; not re-run inside the
      evidence script because stochastic TTS would change pilot hashes): wall **634.79 s**
      (10:34.79) / engine **633.7 s**, CPU 379 %, main-process peak RSS **1,875,424 KB**
      (excludes Chrome/ffmpeg); stages compile 0, voice 61.08, audio 114.17, studio 0.09,
      srt 0, stills 7.95, render 449.8 s; strict **PASS 49/49**. Render capture 449.49 s
      = **9.61 fps** effective (2 workers 2166/2154 frames, avg 195.69/196.82 ms, p50
      191.43/191.95, p95 281.73/281.31); end-to-end **6.81 fps**; render 70.8 % of wall.
      Artifacts: MP4 140,632,239 B `65735fdc…` (ffprobe 180.0 s, 4,320 frames, 1920×1080
      24/1, 6,250,321 bit/s), master 51,840,102 B `8cc486fd…`, poster PNG 550,535 B
      `d156fad0…` (JPG 79,718 B), SRT 1,774 B `4e4b25ec…` (30 cues), studio bundle
      262,375 B, episode report 4,779 B `52a8418c…` (8 segments/16 chapters), 16 stills.
    - Audio/mix: −16.0 LUFS I, LRA 3.3, TP −1.5 dBFS, premix peak 0.937, mean dialogue
      SNR **+10.0 dB** (min 8.6/max 11.4), music −22.18…−15.39 dB (spread 6.79 dB), audio
      build 112.3 s; voices 35.29 s speech, 59.72 s synthesis (mean 1.99 s/cue), providers
      `kokoro-onnx-0.6.1/kokoro-v1.0`, `piper-tts-1.9`.
    - Cached rebuild: same command exit 0 in **1.02 s wall / 0.3 s engine**, 7/7 stages
      cached, strict 49/49, MP4/master/poster SHA-256 unchanged. Standalone strict check
      0.80 s.
    - MuxGuard tiny real mux (0–0.12 s of Afterglow @ 24 fps): exit 0 in 2.0 s, guard
      `{audio_duration_s: 19.8, pad_seconds: 0.006}`, ffprobe **3 frames** / 0.125 s /
      87,996 B, 4/4 checks true; pilot 180 s records pad 0.
    - Core tests **54/54** in 11 files (5.84 s); legacy guard green (`tools/test.js
      --strict` 36/36, signal 46/46, the_last_light 41 pass/3 skip, afterglow 46/46,
      paper_lanterns 46/46, pilot 49/49); 5 published legacy SHA-256 unchanged.
    - Research: `three@0.188.0` (MIT) unpacked 19,225,311 B / 1,271 files; base
      `three.module.js` + `three.core.js` **2,175,964 B**; `SVGRenderer.js` 17,925 B
      (header: no advanced shading/textures/shadows); `EffectComposer.js` 8,726 B. Local
      headless Chrome 158 WebGL2 only via software SwiftShader; trivial one-triangle probe
      steady draw median 19.1/19.5 ms (across-run 19.3 ms), 1080p JPEG screenshot median
      54.6/66.5 ms (across-run 63.9 ms, 62,872 B) — software probe, not GPU throughput.
      10 repos / 12 skills / 8 backlog items surveyed read-only.
  - **Bugs / edges changed:** the ADR-024 `-shortest` last-frame trim edge is **fixed**
    by MuxGuard (short audio is minimally padded; missing/zero probed audio leaves
    behavior unchanged and is tested); episode `declaredDuration` mismatch > 0.002 s and
    bad segment/cast/card data aggregate into `CreativeError` with owning-segment scene
    paths; episode checks skip a missing report without `--strict` and fail in strict.
  - **Scorecard status updates (supersedes "phase 3 not started" wording only where it
    refers to the 3-minute slice/episode layer; historical text above untouched):**
    §4.7 episode furniture is now shipped as data (title/end cards, ordered segment kinds
    incl. op/ed/preview/interlude, chapters, report); §6 workflow supports series bible +
    episode episode manifests with creative decisions only; §7.1 Creative Kit gains
    series/episode modules (kit v1 unchanged); §7.2 anime pack unchanged — still
    level-1.5 procedural craft; §7.3 core unchanged except episode report path; §7.4
    render engine adds MuxGuard + guard record; §7.5 audio unchanged, pilot −16.0 LUFS I /
    +10.0 dB SNR; §7.6 checks — episode builds 49 strict checks, plus the new **manual**
    frame rubric (not automated); §7.7 Studio unchanged (viewer/reviewer; no annotations/
    chapter scrub/batch review sheets); §7.8 CLI adds `lumen episode` (no episode
    scaffold template yet); §7.9 evidence adds `phase3_episode.json` and
    `threejs_eval.json` (experiment runner now 17 experiments).
  - **Deviations / open debt:** pilot is 3 minutes, long-form **22–24 minute episode exit
    criteria remain open** (one contiguous compiled timeline; whole-episode fingerprints,
    no per-segment build/partial render; no continuity ledger beyond outfits, no
    multi-part SRT/localisation, no Studio annotations; no long-form audio/memory
    measurement). Cold 3-min build is 10:34.79 on 2 workers on one laptop; main RSS
    excludes Chrome/ffmpeg; no human listening/visual-quality study; neural forced aligner
    still deferred (ADR-022); all 8 research backlog items are unmeasured until a vertical
    slice experiments them; rubric is manual only; Three.js previs deferred; WebGL probe
    is software-only.
  - **Next:** Phase 3 long-form assembly/orchestration + scale measurements, then Phase 4
    scale/robustness, Phase 5 Studio/collaboration, and Phase 6 continuous craft via
    measured vertical slices ranked in `docs/RESEARCH_CRAFT.md` §9.6.
- **2026-12-24 — Modularization & purity audit (append-only).**
  - **Structural change (no behavioral/visual claim):** built-in anime pack split into
    folder modules `packs/anime/{backdrops,rig,shots,symbols}/` with top-level compatibility
    facades; 53 `.js` modules, 3,287 lines, max 175, all pure functions under a 220-line
    ceiling. `palette.js` additive key/def expansion preserved (`skyDeep`, `cloudHi`,
    `haze`, `sea*`, `stone*`, `wood*`, `neon`, `silk`; `an-water-*`, `an-haze-*`,
    `an-ink-*`, `an-glow-*`).
  - **Audit as operating discipline:** `tools/audit.js` (`npm run audit`) enforces pack
    size/purity/import/cycle rules statically; large non-pack files are advisory only
    (frozen/reference art and one-off experiments intentionally intact). `tests/modularity.test.mjs`
    adds synthetic violation checks; `out/experiments/modularity_audit.json` is tracked
    evidence; `experiments/run_all.sh` is 18 steps.
  - **Measured:** core tests 57/57 (12 files); audit PASS — 53 files, 3,287 lines, max 175,
    0 violations; golden oracle 581 checks / 0 mismatches; 5 published legacy SHA-256
    unchanged. Full `run_all.sh` and full film/episode builds not re-run (oracle proved
    byte-equivalence; existing strict counts stand from ADR-031).
  - **Next:** Phase 6 craft vertical slices judged on opened rendered frames against
    `docs/FRAME_RUBRIC.md`, starting with the weak `seaside`, `street`/`nightcity` facades
    and `abstractBg`; long-form episode exit criteria remain open.
