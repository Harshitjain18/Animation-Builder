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
