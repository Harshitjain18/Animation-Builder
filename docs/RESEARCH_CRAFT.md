# Lumen — Craft Research Notes (Visual, Animation, Directing, Authoring)

**Status:** living, append-only · **Created:** 2026-12-23 · **Purpose:** record the
visual/animation-side research behind Phase 2 ("Directable Craft") the way Phase 0/1
recorded audio/TTS research. Every adopted technique is tied to a small implementation
slice and an ADR in `report.md`; everything else is explicitly deferred.

Sources were read on 2026-12-23. Star counts/licences are not restated here — the
open-source landscape table lives in `design_philosophy.md` §8 and `docs/SYSTEM_PLAN.md`.

---

## 1. Timing: charts, spacing, anticipation, impact and hold

**What the craft sources say**

- A timing chart encodes both *duration* and *spacing*: close spacing reads slow, wide
  spacing reads fast. Easing belongs to the settle, not to the arrival at contact — an
  ease-in right before a hit makes the object look like it knows the floor is there
  ([MediaScaleUp](https://mediascaleup.com/post/animation-timing-charts-what-actually-works-motion)).
- Anticipation is a small preparatory move in the *opposite* direction, read best when it
  is brief (even one frame) and sharply contrasted with the main action
  ([Ani-Gamers 12 Principles of Anime](https://anigamers.com/posts/12-principles-of-anime),
  [Mariel Cartwright GDC 2014](https://media.gdcvault.com/GDC2014/Presentations/Cartwright_Muriel_Animation_Bootcamp_Fluid.pdf)).
- Typical 24 fps beat lengths from a 2D VFX timing guide: anticipation 2–6 frames
  (0.1–0.25 s), impact flash 1–2 frames (0.03–0.1 s), hit-stop 1–4 frames (0.05–0.15 s),
  burst 2–7 frames, dissipation 7–24 frames
  ([ParticleFX Studio](https://www.particlefx.studio/guides/2d-vfx-timing)).
- Anime-specific vocabulary: **impact frame** = 2–4 inverted / black-and-white / few-colour
  frames at contact (Kanada-style); **smear** = one distorted or multi-copy drawing that
  replaces fast in-betweens; **speed lines** = background lines while the figure stays
  intact; **hitstop** = frozen contact (~50–80 ms heavy, 100–150 ms critical)
  ([Slopcannon wiki](https://slop.cc/wiki/impact-frames-and-smears)).
- Contact frame must line up with the sound; a shifted contact frame without re-timing SFX
  weakens the hit ([new-cinema timing chart](https://new-cinema.com/en/glossary/filmmaking/animation-timing-chart)).

**What Lumen adopts (Phase 2.1 — timing tokens)**

- Per-shot `timing: { hold, anticipation, impact, smear, hitAt }` in seconds; kit validates
  bounds against `duration`, defaults are zero/false. `smear: true` becomes 0.12 s.
- Pack maps wall-clock `t` to an effective animation clock `te` plus a phase:
  `hold` (still opening pose) → `anticipation` (wind-up opposite the action, clock paused,
  rig/camera shift backwards) → `action` (ease-in-cubic spacing: slow start, widest gap at
  contact, no slow-in before hit) → `impact` (hit-stop frozen clock + 1–2 alternating
  white/black flash frames with radial lines, decaying over `impact`) → `settle`
  (ease-out to the end).
- Smear window `[hitAt - smear, hitAt)`: two low-opacity ghost rigs offset along motion
  direction on the focus/primary figure (kept to a couple of copies for SVG budget).
- `hitAt` defaults to ~42 % of duration and is validated against `hold + anticipation` and
  `duration - impact`, so an SFX can be placed on it and tested for frame accuracy.

**Deferred:** full exposure-sheet / step-timing (animating on twos/threes), repeat cuts,
per-limb smear deformation, frame-by-frame key poses.

---

## 2. Poses, gesture, silhouette and secondary motion

**What the craft sources say**

- Silhouette first: readable poses separate limbs from torso so the gesture survives as a
  black shape; avoid tangents where hands line up with the torso edge
  ([Animworks](https://anim.works/silhouette-in-animation),
  [Animation Mentor staging](https://www.animationmentor.com/blog/tutorial-use-character-staging-to-guide-viewer-focus/),
  [Wave Motion Cannon on K-On!](https://wavemotioncannon.com/2017/05/27/animation-principles-staging)).
- Blocking order: trunk/line of action → legs → arms → head → hands; break symmetry, use
  negative space, push the line of action
  ([Billy Mpetha notes](https://billympetha.co.uk/animator-articles/character-animation-notes),
  [MediaScaleUp blocking guide](https://mediascaleup.com/post/a-practical-guide-to-character-animation-motion)).
- 2D cut-out rigs: put pivots at real joints, overlap artwork so rotation never opens a
  seam, layer draw order back arm → body → head → front arm; poses are angles over time
  ([Animperia rig guide](https://animperia.com/learn/rig-a-2d-character),
  [SpriteCook](https://www.spritecook.ai/blog/2d-cutout-character-rig-skeletal-animation)).
- Separate primary pose tracks from secondary motion (hair/cloth/tails lagging with bounded
  influence from the parent's motion) and keep a neutral rest pose
  ([layered puppet skill notes](https://raw.githubusercontent.com/marko1616/marko-inochi2d/4de14a9b39ca5bb1f1fa4fa852fdc50b13574cc1/skills/animate-layered-2d-puppets/SKILL.md),
  [Willett et al. 2017 secondary motion](http://gfx.cs.princeton.edu/pubs/Willett_2017_SMF/paper.pdf)).
- Head turns in 2D: replacement drawings at thresholds, or sliding feature layers where the
  far eye narrows and the nose shifts ([MediaScaleUp rigging](https://mediascaleup.com/post/a-practical-guide-to-2d-character-rigging-motion)).

**What Lumen adopts (Phase 2.2 — pose & gesture library)**

- Poses (whole-bust stance): existing `stand, lookUp, turn, reach, run` + `walk` (bust
  bob/shoulder counter-swing/hair lag, crude walk read), `point` (extended arm + finger
  silhouette separated from torso), `bow` (forward torso/head rotation around the neck,
  hair follow-through). Arm pivots stay at the drawn shoulder (`-140..156, 236`) so the
  sleeve never detaches from the torso; arms draw over the torso in front order.
- Gestures (arm overlays on the focus, or per-character via `gestures` map): `none, wave`
  (sin-driven forearm swing around shoulder), `point`, `handOnHip` (bent elbow triangle
  with negative space between arm and torso), `bothArms` (reach with both arms), `handToHeart`.
- Hair/ahoge sway remains the secondary-motion channel; added a bounded lag term driven by
  the pose/gesture so swings settle a few radians behind (no physical sim, deterministic).

**Deferred:** legs/lower body, finger rigs beyond a pointing hand, mesh deformation,
per-character hand props, full 2.5D head turn.

---

## 3. Eye, gaze and facial acting

**What the craft sources say**

- Separate facial controls: eye direction/convergence, upper/lower lids and blink, brows and
  asymmetry, mouth open/close/corners/width/roundness
  ([2D rig skill notes](https://github.com/calesthio/generative-media-skills/blob/main/skills/production/creative-direction/2d-character-rig-animation/SKILL.md)).
- Brows carry much of the thought: raised brows read open/happy-surprised, lowered brows
  read defensive ([Billy Mpetha](https://billympetha.co.uk/animator-articles/character-animation-notes)).
- Lip sync standard: 6 basic Hanna-Barbera mouth shapes A–F (closed MBP, clenched-teeth
  consonants/EE, open EH/AE, wide AA, rounded AO/ER, puckered UW/OW/W) + optional G (F/V),
  H (long L), X (rest) — this is exactly Rhubarb Lip Sync's output set
  ([Rhubarb README](https://github.com/DanielSWolf/rhubarb-lip-sync/blob/master/README.adoc),
  [Animperia lip-sync chart](https://animperia.com/learn/lip-sync-animation)).

**What Lumen adopts (Phase 2.3 — eye/gaze & viseme refinement)**

- Shot fields: `gaze` (`camera, partner, left, right, up, down`; default `camera`),
  `eyes` (`auto, half, narrow, wide, closed`; default `auto`), per-character maps
  `gazes` / `eyes` reinterpret the same way `expressions` does. `partner` in `two`
  framing looks toward the other character (sign from staging position); in other
  framings it falls back to `camera`.
- Rig: iris/eye highlight shifts with gaze; head gains a small tilt/turn toward left/right
  and up/down; closed eyes draw the lash curve; half/narrow reduce lid opening with a
  lower-lid line; wide enlarges iris and lifts brows slightly. Blink schedule remains
  deterministic and yields to `closed`.
- Mouths: render the Rhubarb-alphabet shapes A (closed MBP), B (teeth), C (open), D (wide),
  E (round), F (pucker), G (FV teeth-on-lip), H (long L), plus rest; legacy TTS viseme
  hints (A/E/O/U/F) are mapped into this set. Word lists stay the timing source; this is a
  drawing-quality change, not an alignment claim.

**Deferred:** Rhubarb/forced-alignment integration (see §7), asymmetric brows per side,
cheek/eye-corner wrinkles, lip-sync QA on real voice WAVs inside `lumen build`.

---

## 4. Backgrounds & lighting

**What the craft sources say**

- Strong art direction keeps a consistent sun path/logic across a series, and background
  artists deliberately vary the same time of day by the character's mood (e.g. *The Girl
  Who Leapt Through Time*'s two dusks) — see the interview with art director Kazuki
  Higashiji ([Crunchyroll](https://www.crunchyroll.com/news/features/2016/8/27/feature-why-are-the-backgrounds-of-pa-works-so-beautiful-an-interview-with-anime-art-director-kazuki-higashiji))
  and the PIGMENT talk with Nizo Yamamoto on skies/clouds by season and mood
  ([media arts](https://mediag.bunka.go.jp/article/article-15562)).
- Palette logic: golden hour coral/amber/cream with teal-violet shadows; blue hour
  desaturated indigo with a thin warm horizon rim; overcast flat grey-green with emotion in
  the foreground; night deep blue rather than black; shadows take the colour of the sky and
  the complementary accent (yellow light → violet shadow)
  ([Domer palette notes](https://domer.io/blog/create-breathtaking-anime-skies-ai-art),
  [背景ラボ shadow colour](https://saitama-bg.com/backgroundkouza_kagenoiro2)).
- Rim/backlight separates character from background along hair/shoulder/jaw; hair casts a
  hairline-shaped shadow on the forehead; nose gets a side shadow
  ([Radstream lighting notes](https://blog.radstream.art/blog/anime-lighting)).
- Light needs shadow to read; warm practical light (lamp, window, neon) must tint the
  subject or the subject looks pasted on ([ANIMaD](https://animad.gr/2025/04/01/unlock-the-power-of-light-in-animation-background-art)).

**What Lumen adopts (Phase 2.4 — world-building)**

- Five new procedural settings in `lumen/packs/anime/backdrops.js`: `classroom` (big
  windows, blackboard, desks, practical ceiling light, window light shaft), `train`
  (bench seats, scrolling parallax landscape through windows, hanging straps, handrails,
  floor), `shrine` (torii, stone steps, lanterns, sacred tree, offering box), `seaside`
  (horizon, animated waves, sun/moon path on water, breakwater, birds), `nightcity`
  (dense skyline, neon signs, elevated rail, wet street reflections). Each reads the
  existing four time palettes and the weather layer.
- New weather `storm`: reuses rain streaks/splashes with stronger wind, darker cloud
  wash, and deterministic lightning (skylight flash + polyline bolt at sparse intervals
  derived from hash/time, never random).
- Ambience derivation for the new settings reuses installed bed keys only (roomTone for
  interiors, wind/airy/night for exteriors, rain/muffle).
- Existing palette defs (`an-`) stay the only gradients; no raster assets.

**Deferred:** true per-shot colour script / character colour variants, season-specific
foliage sets, camera exposures of the same set (reverse angles), painted-poster look.

---

## 5. Staging & composition

**What the craft sources say**

- Rule of thirds/halves, lines of focus (eyelines pulling attention), staging in depth
  (foreground figure + smaller background figure), and position signalling power/relationship
  ([Animation Mentor staging](https://www.animationmentor.com/blog/staging-the-12-basic-principles-of-animation),
  [HSM composition lesson](http://hsmuniversity.org/ca/course/vis-101-visual-design-and-composition/lesson-11-composition-in-motion-and-sequence)).
- Foreground figures can be flatter/simpler and still frame the subject; negative space
  should be left for action to read ([Wave Motion Cannon](https://wavemotioncannon.com/2017/05/27/animation-principles-staging)).

**What Lumen adopts (Phase 2.5 — two-character staging)**

- `two` framing gains `staging: split | faceOff | overShoulder | apart` (default `split`).
  `overShoulder` places one figure large/dimmed at the frame edge and the partner smaller
  inside negative space; `faceOff` puts them closer at opposing angles; `apart` pushes
  both to the frame edges. The `partner` gaze automatically faces the other figure.

**Deferred:** arbitrary blocking coordinates, 3+ character group staging, camera-angle
reverse cuts.

---

## 6. Authoring: animatics and Fountain

**What the craft sources say**

- An animatic is the cheap timing pass: one frame/pose per shot held for its intended
  duration against scratch audio, watched end-to-end; burn shot numbers/timecode so notes
  are precise; audio first, pictures second
  ([animatic.ai](https://animatic.ai/guides/how-to-make-an-animatic),
  [ARTSKY](https://www.99stv.com/en/blog/what-is-animatic-after-storyboard-script),
  [SkillVeris](https://www.skillveris.com/blog/turning-static-storyboards-into-animatics)).
- Fountain is a plain-text screenplay markup whose core is four rules: scene headings start
  with `INT/EXT/EST/I/E`; character names are ALL CAPS with dialogue directly below; blank
  lines separate blocks; transitions are uppercase ending in `TO:`. Extensions:
  `@forceCharacter`, `.forceScene`, notes `[[...]]`, boneyard `/* ... */`, title page
  `Key: value`, dual dialogue `^`, parentheticals
  ([fountain.io/syntax](http://fountain.io/syntax),
  [FountainFormat reference](https://fountainformat.com/syntax)).

**What Lumen adopts (Phase 2.6 — animatic + Fountain importer)**

- `lumen animatic <slug>`: low-resolution, low-fps, fast-preset render of the real timeline
  (including real audio if built) into `<outDir>/animatic/` with its own render report;
  measured against the final cut (time ratio) in evidence.
- `lumen/creative/fountain.js`: documented Fountain **subset** — title page (`Title`,
  `Logline`, `Slug`), scene headings (with location→setting and time→time mapping plus
  optional weather words), action paragraphs, character cues (`@` forced, extensions and
  parentheticals stripped), dialogue continuation lines; ignores sections, synopses,
  notes, boneyard, transitions, page breaks. Compiles to a normal raw Creative Kit:
  auto-cast from cues (default look/voice; edit afterwards), each scene gets an
  establishing `wide` shot, each action paragraph a short `wide`/`insert` beat, each
  dialogue block a `medium`/`close` shot sized from `estimateSpeech + padding`. Problems
  are aggregated with line numbers (`FountainError`). CLI: `lumen import <file.fountain>`
  writes `projects/<slug>/{creative.mjs,project.mjs}` and prints warnings.

**Deferred:** full Fountain (dual dialogue timing, lyrics, forced scene numbers),
storyboard-panel timing metadata, animatic shot-number/timecode overlay (needs render
overlay hook or pack style), PDF/FDX import.

---

## 7. Audio direction & alignment (research only for now)

- **Score structure:** underscore presets can be verified structurally without dictating
  taste: checks that each scene boundary coincides with a resolved musical section, that
  the RMS envelope follows scene energy (calm → lift → final), and that the master stays in
  loudness/true-peak targets. Deterministic seed makes the check stable.
- **Forced alignment candidates:** current word timing is heuristic (rule-based syllable
  spread). Tooling surveyed:
  - Rhubarb Lip Sync (MIT, local CLI, outputs A–H/X mouth shapes at ~cents) — ideal for
    jam-proof visemes once audio exists, but it is a mouth-shape recognizer, not a word
    aligner; adds ~? install size (needs evaluation in `.tools/`).
  - stable-ts (MIT, Whisper align, archived 2026) ~±20–50 ms; WhisperX (BSD-2, wav2vec2
    alignment, heavy torch/wav2vec2, best for sub-30 ms); MFA (MIT code, conda/Kaldi, most
    accurate on read speech, heavy); aeneas (AGPL-3.0 — **avoid linking**, subprocess only
    from a separate optional env, coarse ±100–300 ms) — see
    [aligner comparison](https://github.com/harryper/subtitles-tts-skill/blob/main/references/aligner_comparison.md)
    and [FA-BENCH](https://arxiv.org/html/2609.32396v2).
- **Decision for this slice (ADR in `report.md`):** do **not** add a neural forced aligner
  yet. The existing faster-whisper ASR QA is already installed in `.tools/py310` and can
  measure heuristic word timing; Rhubarb/stable-ts/WhisperX need a new model download and
  are heavy relative to 3.3 GB RAM and a 1 s cue. Re-evaluate when a 3-minute pilot shows
  visible lip-sync misses, using a word-timing error metric against ASR/forced alignment
  as the experiment. Keep the provider-neutral `words` schema so an aligner can drop in
  without changing the rig or timeline.
- **Ambience/SFX:** new settings reuse existing procedural beds; new dedicated beds for
  train/sea would need new DSP primitives and are deferred to the audio-direction slice.

---

## 8. Summary table — research → slice → evidence

| Topic | Adopted in this pass | Evidence (tracked) | Deferred |
|---|---|---|---|
| Timing tokens, impact/smear/hold | kit validation + `timing.js` mapping + shot overlays | `phase2_craft.json → timing_tokens`, `timing_frames` | exposure sheets, repeat cuts |
| Poses/gestures, silhouette | 3 poses + 5 gestures in rig, arm pivots at shoulder | `phase2_craft.json → pose_matrix` | legs, fingers, 2.5D head |
| Gaze/lids/visemes | gaze/eyes fields, Rhubarb A–H mouths | `phase2_craft.json → acting_matrix` | Rhubarb/forced alignment |
| Backdrops/weather | 5 settings + `storm` lightning | `phase2_craft.json → backdrops` | colour scripts, reverse angles |
| Staging/continuity | 4 `two` stagings + `outfits` carry-over | `phase2_craft.json → staging` | group blocking |
| Animatic/Fountain | `lumen animatic`, Fountain subset importer | `phase2_craft.json → animatic, fountain` | shot-number overlay, dual dialogue |
| Alignment | evaluation ADR only | `docs/RESEARCH_CRAFT.md` §7 | Rhubarb/WhisperX pilot |

---

## 9. Three.js, procedural craft and frame quality (research pass, 2026-12-24)

**Question.** Is Three.js a viable addition that makes Lumen better, and what procedural
scene and design-craft techniques from public Three.js/SVG work and agent skills can be
borrowed into Lumen's code-only SVG pipeline? This pass only **reads and measures**:
no npm package, repo or skill was installed, cloned into the render path, or copied.

**Evidence:** `out/experiments/threejs_eval.json` (`experiments/exp_threejs_eval.mjs`)
holds the live local WebGL probe, the surveyed repo/skill metadata snapshot (stars,
license, access date 2026-12-24) and the backlog. `docs/FRAME_RUBRIC.md` holds the
adopted frame-review rubric. Claims below marked "fetched" are package/source facts read
from GitHub/npm/unpkg on 2026-12-24; "measured" means run on this laptop now; "proposed"
means a backlog idea, not shipped.

### 9.1 Three.js viability — decision: not a core renderer; deferred optional previs only

Lumen frames are deterministic **SVG strings** from
`renderFrame(t, timeline, registry, ctx)`; checks reject external/raster assets and
Studio previews the same SVG live. Three.js's normal output is a WebGL/canvas raster,
which cannot become the frame contract without abandoning that boundary. The one
SVG-shaped path, the `SVGRenderer` addon (17,925 B fetched), says in its own source header:

> "There are, however, some important limitations: No advanced shading. No texture
> support. No shadow support."

So even `SVGRenderer` does not carry Lumen-style shaded backdrops, translucent light,
textures or shadows; it is aimed at vector logos/icons/diagrams.

| Criterion | Lumen SVG pipeline (today) | Three.js / WebGL route | Verdict |
|---|---|---|---|
| Frame contract | Pure deterministic SVG string, checked no external/raster assets | Canvas/WebGL pixels; SVGRenderer limited as above | SVG wins for this system |
| Runtime payload | zero extra runtime deps beyond installed | `three@0.188.0` (MIT): `build/three.module.js` 675,006 B + imported `three.core.js` 1,500,958 B = **2,175,964 B**; npm package unpacked **19,225,311 B**, 1,271 files (fetched) | Heavy for no measured quality win |
| Hardware | Chrome headless captures SVG; CPU-only laptop works | Needs WebGL2; here only SwiftShader software rendering | Not a performance win on this machine |
| Determinism / checks | Pure functions, no clock, strict checks 49/49 on the episode pilot | Draw/read/screenshot timing varies; no SVG DOM to lint with existing checks | Keep SVG |
| What Three.js is good at | — | Real 3D lighting, instancing, shaders, post effects, interactive camera | Potentially useful as an **optional authoring/previs aid**, not pipeline output |

**Local probe (measured, `threejs_eval.json → local_webgl_probe`).** Headless Chrome
158.0.8127.107 at 1920×1080 exposes WebGL 2.0:

`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`,
max texture size 8192. A trivial single-triangle full-screen shader + 1-pixel `readPixels`:

| Run | Steady draw ms (median) | First draw ms | 1080p JPEG screenshot ms (median) | Screenshot bytes |
|---|---|---|---|---|
| default flags | 19.1, 21.3, 18.6, 20.5, 17.1 (19.1) | 86.6 | 83.2, 47.1, 62.1, 44.3 (54.6) | 62,872 |
| explicit SwiftShader flags | 17.0, 19.5, 18.6, 21.2, 21.8 (19.5) | 54.4 | 99.9, 61.9, 67.3, 65.7 (66.5) | 62,872 |

Across both runs the steady-draw median is 19.3 ms and screenshot median 63.9 ms. These
numbers only prove WebGL2 is reachable through software rendering; they are **not**
representative GPU throughput and were not compared as a full scene benchmark, because
there is no GPU here and the probe renders one triangle, not a Lumen frame.

**Decision (proposed for ADR-029):**
- Do **not** add Three.js to Lumen core, render workers, checks or evidence runtime, and
  do not add a Three.js dependency to `package.json`.
- Keep a **P3 deferred option**: an optional, browser-side creator previs/viewer could be
  evaluated later only if a concrete authoring bottleneck is measured. Any such aid must
  live outside the build/render path, be removable without core edits, and never make
  strict checks depend on a raster or WebGL.
- **Borrow techniques, not the library**: implement the procedural/design ideas below as
  deterministic SVG pack/backdrop work (Phase 6 backlog), where they fit existing
  contracts and checks.

### 9.2 Procedural scene tricks surveyed on GitHub

| Source (snapshot 2026-12-24) | What the repo does (read from README/source) | Borrowable for Lumen SVG | Fit / caveat |
|---|---|---|---|
| [`Leonxlnx/sakura-realm`](https://github.com/Leonxlnx/sakura-realm) (30★, MIT) | Recursive sakura branch skeleton under four competing tropisms + crown envelope; pipe-model radii and allometric lengths; 774,000 blossoms placed by a skylight transport approximation (515,000 drawn at default tier); aerodynamic petals; pure Node generator testable without GL | Space-colonization/tropism tree grown once per seed; blossom rate by light exposure; petals driven by wind + flutter | Very high: pure generator can emit SVG branch paths/circles; no textures or models needed |
| [`Thre4dripper/Infinity-Castle-ThreeJs`](https://github.com/Thre4dripper/Infinity-Castle-ThreeJs) (27★, MIT) | Architectural grammar: chapters → districts → plots → rooms; every cell answers "wall here?" by hashing coordinates+seed, no stored world; plot ownership makes every building complete from foundation to roof; parts-kit furnishing; quality tiers; synthesized construction soundscape follows generation rate | Grammar tiers with coordinate+seed hashing; guaranteed-complete structures (plot attribution); quality tiers; sound intensity tied to visible generation | High for `shrine`/`nightcity` backdrop detail; deterministic pure functions fit frame-time constraints |
| [`Nonmaju/facade-studio`](https://github.com/Nonmaju/facade-studio) (0★, MIT) | JSON shape grammar `split / repeat / inset / emit / nil`; small expression parser, no `eval`; per-shape path-hash seeds so moving one slider does not reshuffle others; one `InstancedMesh` per material; world-space UVs | Shape grammar -> SVG rects/lines/polygons; per-path hash RNG; `<use>` instancing per repeated element; no-eval parser | Very high and small: directly portable logic to a pure JS backdrop generator with structural tests |
| [`richardanaya/wright-house-generator`](https://github.com/richardanaya/wright-house-generator) (0★, no license declared) | Seedable plan grammar: hearth, wings (L/T/pinwheel/cruciform), carport, terrace, roofs, ribbon windows; mulberry32, no `Math.random` during plan build | Seeded production rules for building silhouettes and window rhythm; invariants (no overlaps, complete roofs) as tests | Ideas only because license is unclear; do not copy code |
| [`IceCreamYou/THREE.Terrain`](https://github.com/IceCreamYou/THREE.Terrain) (942★, MIT) | Procedural terrain with seeded RNG passed through heightmap/scatter/grass LOD; ships its own `SKILL.md` for agents | Seed propagation into scatter placement; LOD/quality tiers; documenting a module for agents | Medium: seeded scatter/density applies to blossoms, crowd, stars, rain |
| [`ScottieFox/caustic-volume`](https://github.com/ScottieFox/caustic-volume) (194★, MIT) | Real-time water caustics: 24 travelling waves with golden-angle directions so equal-length waves do not align; wave heights chosen for equal bending so sharp highlights land on the floor; ripple GPU sim with CPU fallback | Sum-of-sines phase field + golden-angle spread; additive caustic cell net clipped to water; fallback quality tier | Medium-high for `seaside` water shimmer in pure SVG; no real refraction needed |
| [`iamtechartist/water-world`](https://github.com/iamtechartist/water-world) (70★, MIT) | Flat water sheet: waves bend the view ray to a sand depth function; depth absorbs red first; long waves make caustics; surface mirrors sky/buildings more at grazing angles; waterfall from ropes/drops; all sound synthesized | Layered water bands, depth tint gradient, mirrored-sky bands, offset ripple nets, falling drop streaks | Medium: visual principles translate to layered SVG paths/gradients, not literal shaders |
| [`jasonwebb/morphogenesis-resources`](https://github.com/jasonwebb/morphogenesis-resources) (2,325★, no license declared) | Curated link collection on digital morphogenesis: space colonization, L-systems, differential growth, reaction-diffusion, etc. | Idea index for procedural flora/ornament | Reference only (link list; no code copied) |
| [`jeromeetienne/threex.volumetricspotlight`](https://github.com/jeromeetienne/threex.volumetricspotlight) (139★, MIT, last push 2015) | Three.js volumetric spotlight cone extension | Soft additive gradient cones for light shafts | Low-medium: current room/classroom shafts already exist; cone gradients can enrich exteriors/nightcity |
| [`mrdoob/three.js`](https://github.com/mrdoob/three.js) (122,236★, MIT) | The 3D library itself; `EffectComposer` addon 8,726 B; renderer/tonemapping/post stack | Post-processing concepts (bloom, AO, DOF, tone mapping) as SVG gradient/overlay craft | Concepts only; library not added |

### 9.3 The attached Instagram post — nine keywords translated to SVG

The attached screenshot (`twentyai.xyz`, read 2026-12-24) lists nine techniques for a
code-built Three.js cherry-blossom valley. It is a keyword checklist, not a tutorial; web
search found no companion repo, so each idea was mapped independently to what Lumen can
own (and what it cannot):

| Post keyword | Three.js meaning | Lumen SVG translation (proposed) |
|---|---|---|
| space colonization + instanced blossoms | Grow branches toward light; draw thousands of blossoms via GPU instancing | Pure recursive/space-colonization branch skeleton -> path skeleton; blossoms as `<use>` instances or grouped circles with per-path seeds |
| shape grammar | Rules subdivide a structure into parts | JSON `split/repeat/inset/emit/nil` grammar emitting deterministic SVG polygons/rects/lines |
| instancing + procedural PBR textures | InstancedMesh + runtime-synthesized textures | `<use>` instancing for repeated motifs; SVG `<pattern>`/seeded speckle strokes instead of PBR (no real PBR in SVG) |
| translucency + lantern light | Emissive/transmissive shading | Layered translucent paper gradients, warm radial glow halos, additive inner highlight strokes |
| soft shadows + ambient occlusion | Shadow maps, SSAO/GTAO | Soft contact-shadow ellipses under figures/props, shadow-gradient bands, shadow hue kept instead of grey/black |
| refractive water | Bend view ray through surface | Layered offset wave paths and duplicated reflected sky bands; fake shimmer, not physical refraction |
| caustics + koi animation | Animated caustic net + fish | Additive caustic cell net clipped to water; small koi silhouettes following a seeded sine path |
| volumetric light + falling petals | Light shafts, particle petals | Additive low-opacity gradient cones/bands; seeded falling petals with flutter and parallax |
| cinematic finish | Post-processing grade | Vignette, color-grade overlay, grain via deterministic pattern/hash, bloom halos around practical lights |

These are ideas, not claims of Three.js parity. The Lumen equivalents trade physical
rendering for authored 2D control, smaller frames and strict SVG checks.

### 9.4 Skills and guides read (not installed)

All items were read via raw GitHub files/README on 2026-12-24; nothing was installed and no
skill files were copied into the repo. Star counts are a snapshot, not a quality score.
Licenses come from the GitHub API metadata, which is `none declared` for a few repos; for
those only ideas were taken.

| Repo (★, license) | Read | Useful ideas worth borrowing |
|---|---|---|
| [`anthropics/skills`](https://github.com/anthropics/skills) (211,252★, no license in API metadata) | `algorithmic-art`, `canvas-design`, `frontend-design`, `webapp-testing`, `skill-creator` SKILL.md headings/rules | Write an algorithmic philosophy/physics first; seeded randomness and fields; name 4–6 palette hex values before layout; critique/review pass; recon-then-action browser testing; close browsers; keep skills as reusable folders, not one-off prompt fragments |
| [`mromidev/claude-animated-shorts`](https://github.com/mromidev/claude-animated-shorts) (7,583★, MIT) | README, `SKILL.md`, `references/STYLE_BIBLE.md`, report headings/measurements (`depth`, `lighting`, `grade`, `motion`, `outlines`) | **Measured craft loop.** Freeze lights per shot; ink width falls with distance; DOF is a deliberate per-beat choice; shadow colour keeps surface hue (warm wood, green grass) instead of grey; sunset shadows go violet-blue; lift/warm the black point; keep lit chroma high enough; vignette; no static hold; contact sheets + measured numbers before claiming a look. Their Three.js+Remotion pipeline is different; only principles borrowed |
| [`rossark0/rossark-motion-skill`](https://github.com/rossark0/rossark-motion-skill) (1,062★, MIT) | SKILL/MOTION headings and rules | One clock per group; loop-closed keyframes; gaze glide ~500 ms and hold ≥1 s; blinks every 3–4 s (close ~110 ms, hold 30–50 ms, reopen ~190 ms, slower than close); breathing; follow-through lag 90–140 ms; no teleporting; asymmetry; measure with contact sheets and edge tracking, not eyeballing |
| [`echris6/motion-video-kit`](https://github.com/echris6/motion-video-kit) (1,541★, MIT) | README, business-motion-film SKILL, `quality-bar.md`, `gauntlet.md`, `three-js-patterns.md` | Deterministic seekable render contract `render(localTime)` with no RAF/timers/physics history; builder != independent critic; full-film gauntlet catches single-frame pops, title splices, blank gaps, 10 s frozen stretches, loud SFX/ducking; frame 0 must be a finished composition; no text collisions; lead subject 60–85% in feature beats; lab-measured fixes |
| [`agiwhitelist/auteur`](https://github.com/agiwhitelist/auteur) (944★, MIT) | README and tool descriptions | Lock art direction before code; references/moodboard contact sheet; executable anti-slop linter; throttled-CPU Playwright motion QA; show contact sheets and numbers in delivery |
| [`Moh4696/open-3d-skills`](https://github.com/Moh4696/open-3d-skills) (824★, MIT) | `skills/threejs-scene/SKILL.md`, `references/performance.md` | Post order/tone mapping notes; one shadow-casting sun; low sun 5–10° gives long shadows; night is mostly absence of light with a few practical lamps + bloom; instancing/merged geometry; named camera vantages; auto quality tiers; SwiftShader perf numbers not comparable to real GPU; measure first |
| [`JDhruv14/line-art-animation`](https://github.com/JDhruv14/line-art-animation) (1,760★, MIT) | README + repo metadata | Dependency-free SVG ink figures that walk/react and day/night scene cycles; worth a deeper read in a later craft slice for line boil/ink detail; not copied yet |
| [`Nutlope/hallmark`](https://github.com/Nutlope/hallmark) (72,318★, MIT) | GitHub description only | Anti-AI-slop design skill; surveyed for breadth, no specific technique adopted this pass |
| [`remi-kailli/blender-procedural-animation-skill`](https://github.com/remi-kailli/blender-procedural-animation-skill) (245★, NOASSERTION) | GitHub description + README summary | Blender 3D short-film multi-agent pipeline with golden poses and 12 principles; only the idea of golden-pose review sheets; no assets/code copied, Blender not adopted |
| [`gamedev-skills/awesome-gamedev-agent-skills`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (17,614★, Apache-2.0), [`viettranx/3dviz-pro-max`](https://github.com/viettranx/3dviz-pro-max) (1,845★, MIT), [`doorlessai/explainer-video`](https://github.com/doorlessai/explainer-video) (5,762★, MIT) | GitHub metadata/README index only | Show the breadth of Three.js/Blender/explainer skill catalogues; noted for future optional 3D research, nothing adopted |

Things deliberately **not** taken from these skills: installing them, copying their code
or templates, changing the build into Remotion/Three.js/Blender, their specific scripts or
brand styles, or using "AI slop" rules as unmeasured claims. The transferable value is the
review loop, deterministic-seekable timing discipline and measured craft checks.

### 9.5 The attached "frame" PDF by notmad42 — five checks

The 3-page PDF (read via `pdftotext`) gives the creator rubric adopted as
[`docs/FRAME_RUBRIC.md`](FRAME_RUBRIC.md): **thumbnail** at ~160 px, **light** (name the
key side), **colors** (~10–15% loud, on the subject), **shadows** (deep, not flat/black,
see things inside), **depth** (foreground/midground/background + haze); score 1–5 each,
**below 4 is OUT**, fix the weakest check first, and if the judge cannot see the image it
must say so and stop. Example reply shape from the PDF: `shadows 3 bottom right is flat
black` -> `OUT. shadows is below 4. fix: lift the bottom right until the grass shows.`

Adoption: manual/agent review rubric for Phase 6 story stills and key frames, documented
now; no automated "frame score" is claimed. Candidate automated proxies (chroma budget,
shadow detail, foreground/background edge separation, thumbnail legibility) require
calibration against real judged frames before becoming checks.

### 9.6 Backlog — borrow into SVG, ranked

1. **P1 — SVG procedural flora pack** (Phase 6): seed-grown branch skeleton (competing
   tropisms + crown envelope, allometric radii) and light-exposed blossom placement;
   emit paths/circles/`<use>`; pure generator + structural tests. Sources: `sakura-realm`,
   `morphogenesis-resources`.
2. **P1 — Shape-grammar architecture pack**: JSON `split/repeat/inset/emit/nil` rules,
   per-path hashes, plot ownership for complete structures; emit SVG polygons/rects/lines;
   no `eval`. Sources: `facade-studio`, `Infinity-Castle-ThreeJs`, `wright-house-generator`
   (ideas only; no license declared).
3. **P1 — `<use>` instancing + byte/capture budget**: repeated blossoms, windows, lanterns,
   rain in `<defs>`, then measure SVG bytes and Chrome capture time. Sources:
   `facade-studio`, `open-3d-skills`, `sakura-realm`.
4. **P1 — Lighting/contact-shadow polish against the frame rubric**: one named key side,
   hue-bearing shadows, soft contact ellipses/AO, warm translucent lantern gradients,
   10–15% loud-chroma placement, shadows that stay readable. Sources: notmad42 PDF,
   `claude-animated-shorts` lighting/grade reports, `open-3d-skills`.
5. **P1 — Deterministic motion QA / contact-sheet critic**: pure time sampling, story
   stills + contact sheets, independent critic pass, checks for pops/title collisions/
   frozen stretches/loudness faults. Sources: `motion-video-kit`, `rossark-motion-skill`,
   `auteur`.
6. **P2 — Weather secondary motion**: seeded wind field for petals/leaves/embers with
   flutter phases and depth layers; follow-through timing. Sources: `sakura-realm`,
   `rossark-motion-skill`, post keywords.
7. **P2 — Seaside water/caustics layer**: golden-angle wave sums, additive caustic cell
   net clipped to water, layered refraction shimmer, optional koi/rings. Sources:
   `caustic-volume`, `water-world`, post keywords.
8. **P3 — Optional Three.js previs aid**: only if a creator-side 3D blocking need is
   measured; outside build/render/checks; reversible. Source: this evaluation.

### 9.7 Search method and limits

- `websearch` returned "No search results found" for every query tried; DuckDuckGo HTML
  hit a bot challenge; Bing returned unrelated regional results. Research therefore used
  the GitHub REST API (`api.github.com/search/repositories`, `api.github.com/repos/...`),
  `raw.githubusercontent.com` README/SKILL files, `registry.npmjs.org/three/latest`,
  `unpkg.com`, the attached PDF (via `pdftotext -layout`), and the attached image.
- No direct tutorial/repo for the Instagram post was found; the nine keywords were
  researched independently through the repos above.
- Skill/repo reading was targeted (README/SKILL/reference headings and rules, a few source
  headers), not a line-by-line audit of every repository. The star counts are a
  2026-12-24 snapshot. Licenses must be rechecked before any code reuse; this pass copies
  no third-party code.
- Projection warning: SVG translations of 3D techniques are expected to improve craft
  but have not yet been implemented or measured; each candidate needs an experiment and
  ADR before it becomes a shipped claim.
