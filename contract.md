# Lumen — Interface Contracts

**Status:** living, append-only · **Created:** 2026-12-23 · **Policy:** promises in this file
are versioned. Add new sections and dated amendments at the end; never silently change an
existing promise. Breaking changes bump the contract version and get an ADR in `report.md`.

**Related:** `design_philosophy.md` §5 (architecture), `pipeline.md` (how contracts are used),
`report.md` (decisions behind them).

---

## C0. Global rules (all contracts)

- **Pure frame path:** visual code runs identically in Node and the browser; no filesystem,
  clock, network, `Math.random`, or external assets/URLs/fonts. Frame output is a deterministic
  SVG fragment for a given `(time, timeline, registry, style)`.
- **Engine knows no film:** `lumen/core`, `lumen/render`, `lumen/audio` (pipeline) and
  `lumen/studio` never import a project or pack by name. Projects and packs are data/modules
  passed in or resolved by path.
- **Asset-free renders:** no `<image>`, `data:image`, `<foreignObject>`, external `href`/`url()`,
  `@import`, or web fonts in generated frames. Text uses system fonts with declared fallbacks.
- **Two layers of API:** creator-facing (Creative Kit, scaffold, doctor) and author-facing
  (project manifest, visual pack, shot ctx, score/SFX packs, CLI/checks). Author-facing APIs are
  unchanged by the creative layer unless stated below.
- **Hygiene requirements for any pack output:** valid `<svg>…</svg>` wrapper from `renderFrame`,
  no `NaN`/`Infinity`/`undefined` tokens, no duplicate `id="…"` in one frame, repeat calls equal.
- **Evidence:** every performance/quality claim about a contract points to JSON under
  `out/experiments/`.

---

## C1. Creative Kit v1 (`lumen/creative/kit.js`)

**Entry point:** `normalizeCreativeKit(rawKit) -> normalizedKit`. Throws `CreativeError`
(`err.problems: string[]`, one message per problem, paths like `cast.hina.colors.hair`) after
collecting **all** problems. Pure ESM, browser-safe, never mutates input, deterministic
(deep-equal on repeat calls).

**Exports:** `normalizeCreativeKit`, `CreativeError`, `estimateSpeech(text, wps=2.35)`,
`wrapSubtitle(text, maxChars=40)`, `parseVoiceSpec(voice)`, enum arrays `FRAMINGS`, `SETTINGS`,
`SETTING_ALIASES`, `TIMES`, `WEATHERS`, `HAIR_STYLES`, `OUTFITS`, `EXPRESSIONS`, `POSES`,
`SYMBOLS`, `ROLES`.

### C1.1 Top-level kit fields

| Field | Required | Default | Rules |
|---|---|---|---|
| `slug` | yes | — | `/^[a-z0-9][a-z0-9_-]*$/` |
| `title` | no | title-cased slug | non-empty trimmed string |
| `logline` | no | `''` | string |
| `format` | no | `{width:1280,height:720,fps:24,sampleRate:48000,aspect:'16:9'}` | positive finite; width/height even (H.264); `1 ≤ fps ≤ 60` |
| `cast` | yes | — | object, ≥ 1 character (see C1.2) |
| `scenes` | yes | — | array, ≥ 1 scene (see C1.3) |
| `audio` | no | derived | see C1.5 |
| `style` | no | see C1.6 | deep-merged over kit style defaults |
| `delivery` | no | see C1.7 | stills/poster/srt flags |
| `checks` | no | see C1.8 | expectations + `minDialogueSnr` |
| `studio` | no | `{}` | passed through |
| `outDir` | no | `out/<slug>` | string path |

### C1.2 Cast entry (`cast.<id>`)

- `id` must match `/^[A-Za-z_][A-Za-z0-9_-]*$/`.
- `voice` (unless `silent: true`): `"provider:voice"` string or object
  `{provider='piper', voice (required), ...opts}`. Default when omitted:
  `{provider:'piper', voice:'en_US-lessac-high', lengthScale:1.02}`. Provider names are not
  restricted to a fixed list here (runtime TTS registry validates providers).
- `silent: true` omits `voice`; such characters can appear but do not need TTS cues.
- `colors`: `skin, hair, eye, outfit, accent, line`, each `#rrggbb`; defaults
  `{skin:'#f6d7c3',hair:'#2a2740',eye:'#5b7bd5',outfit:'#e9e4f2',accent:'#e2607a',line:'#221a2d'}`.
- `hair`: `long|bob|short|ponytail|twin` (default `long`);
  `outfit`: `sailor|coat|hoodie|dress|shirt` (default `sailor`);
  `expression`: `neutral|soft|smile|resolve|sad|surprise|angry` (default `neutral`).
- `ahoge`: boolean; default `true` for `short|ponytail|twin`, else `false`.
- `name`: default title-cased id. `role`: `lead|support|narrator` (unknown values fall back to
  `lead` without an error today — see debt in `plan.md`).
- `chain`: built-in name (`narrator|mira|pip`), an object, or a key defined under
  `audio.voice.chains`; anything else is a validation problem. `reverb`: optional passthrough.

### C1.3 Scene (`scenes[i]`)

- `id` default `scene<N>`; valid id pattern; unique.
- `setting`: `rooftop|hill|room|street|abstract` (default `rooftop`); aliases
  `classroom→room`, `station→street`, `field→hill`, `city→street`, `interior→room`. If omitted
  and `label` starts with `INT`, default is `room`.
- `time`: `dawn|day|dusk|night` (default `dusk`); `weather`: `none|rain|snow|petals`
  (default `none`).
- `title` default title-cased id; `label` default `EXT./INT. <ID> — <TIME>`.
- `ambience`: optional explicit bed object; otherwise derived (see C1.5).
- `ambienceTarget`: optional dB; otherwise derived: `-32` room / `-30` exterior, `+1` rain,
  `-1` night.
- `shots`: non-empty array (see C1.4).

### C1.4 Shot (`scenes[i].shots[j]`)

- `id` default `<sceneId>_s<k>`; unique across the kit. `duration` required, finite `> 0`.
- `framing`: `wide|medium|close|two|insert|action` (default `medium`). **Always passed to the
  visual pack as `art.framing`.**
- `time`, `weather`: inherit the scene unless overridden (same enums).
- `cast`: array of character ids; `pair`: two character ids for `two` framing (if omitted for
  `two`, defaults to the first two cast ids / first two cast keys; fewer than two is an error).
- `focus`: character id; auto-selected for `medium|close|action` as the first non-silent
  dialogue speaker → `pair[0]` → first listed cast → first cast key. `focus` (when valid) is
  added to `art.cast`.
- `expression`: expression applied to `pair` for `two`, else to `focus`, else to listed
  `cast`. `expressions`: `{characterId: expression}` per-character override.
- `pose`: `stand|lookUp|turn|reach|run` (default `run` for `action`, else `stand`).
- `symbol`: `snow|petal|letter|star|bird|lantern` (used by `insert`).
- `caption`: uppercase overlay text (top-left) for the shot duration.
- `card`: string or `{text, sub?}` title/end card overlay, or forbidden other types.
- `dialogue`: array of `{speaker, text, at?, subtitle?, id?}` (not yet compiled ids):
  - `speaker` must be a defined cast id; `text` non-empty trimmed string.
  - **Auto timing:** if `at` omitted, cursor starts at `dialogueStart` (default `0.65 s`); line
    placed at `at`, then `cursor = at + estimateSpeech(text) + dialogueGap` (default gap
    `0.45 s`) where `estimateSpeech = round(words/2.35 + 0.55, 2)`. Auto lines must satisfy
    `at + estimateSpeech ≤ duration − 0.35`, otherwise a CreativeError explains how to fix it.
  - **Explicit `at`:** must be `≥ 0` and `< duration − 0.1`; skips the fit check.
  - **Subtitle:** `subtitle` override if non-empty, else `wrapSubtitle(text, max(24, round(width/32)))`.
    `wrapSubtitle` preserves explicit `\n` (trimmed); collapses whitespace otherwise; lines
    `> maxChars` are split into two balanced lines at a word boundary.
  - `id`: assigned by `compileScreenplay` (`c01`, `c02`, …) if omitted.
- `sfx`: array of `{type (non-empty string), at? (default 0, ≥ 0 and ≤ shot duration), ...params}`.
- `dialogueStart` / `dialogueGap`: optional per-shot override numbers.

### C1.5 Derived audio contract

- `audio.score`:
  - omitted or object without `pack`: `{pack:'preset:anime', config:{preset:'anime', tempo:76, key:'D', ...audio.score}}`;
  - `{pack, config}`: passed through (`pack` may be `preset:<name>` or a project-relative path);
  - `false`: score omitted.
- `audio.sfx`: optional custom SFX registration object, passed through.
- `audio.voice`: `{alignment:'auto', ...audio.voice}` (may carry `chains`, `mixPresets`, etc.).
- `audio.ambienceTargets`: `{sceneId: dB}` (see C1.3).
- `audio.mix`: deep merge of `{targets:{lufs:-16.0, tp:-1.5, lra:9}}` with kit overrides.
- `audio.impacts`: passed through when present.
- Derived ambience bed per scene:
  - room: `{roomTone: 0.22 + (night ? 0.06 : 0)}`; exterior: `{wind: (night || weather≠none ? 0.26 : 0.16), airy: 0.16}`;
  - rain adds `{rain: room ? 0.24 : 0.42}` plus `muffle: true` indoors or `wind: 0.34` outdoors;
  - night outdoors adds `night: 0.18`.
- Derived subtitle style scales `DEFAULT_STYLE.subtitles` by `height/1080` and centers at
  `width/2`; explicit `style.subtitles` deep-merges over the scaled values.

### C1.6 Other derived fields

- `delivery.srt` default `true`; `delivery.poster` default `{at: max(0, duration-1), nosubs:true}`
  (or `false`/object override); `delivery.stills` default one per scene at
  `round(scene.start + 0.55·scene.duration, 2)`; `delivery.stillsSubtitles` default `false`.
- `checks`: kit `checks` passed through, `checks.expect` merged over computed
  `{width, height, fps, duration, scenes, shots, cues, sfxEvents}`, `minDialogueSnr` default `7`.
- `style` default `{background:'#04060f', vignette:0.42, finish:true, subtitles:<scaled>}`.
- Returned normalized kit also contains `screenplay` (compiled-compatible screenplay object)
  and `baseDuration` (compiled duration in seconds).

### C1.7 `defineCreativeProject(rawKit)` (`lumen/creative/project.js`)

- Pure ESM, browser-safe. Normalizes via C1 and returns an ordinary project manifest with:
  `slug, title, logline, outDir, screenplay, packs:[createAnimePack(kit.cast)], style, audio,
  delivery, checks, studio, creative:{source:'creative-kit', kitVersion:1, pack:'anime',
  packVersion:ANIME_PACK_VERSION}`.
- The engine (`lumen/core/project.js`, render, audio, checks, Studio) treats the result as
  any other manifest; `creative` is descriptive metadata only.

**Kit version:** `kitVersion = 1`. Additive fields are non-breaking. Renaming/removing a field
or changing a default's meaning bumps `kitVersion` and requires an ADR.

---

## C2. Visual pack contract & built-in anime pack `anime@1.0.0`

**Existing pack contract (unchanged):** a pack is
`{id, version?, defs?(): string, shots: {[kind]: (ctx) => svgFragment}, overlays?: [fn]}`.
`createVisualRegistry(packs)` rejects duplicate ids and missing shot functions. Shot ctx:

```
ctx = { t, lt, dur, shot, scene, tl, tg, W, H, quality, style }
```

- `t` = time clamped inside shot, `lt` = same local time, `tg` = global shot start + t,
  `dur` = shot duration, `W,H` = frame size.
- Pack must be a pure function of ctx and return an SVG fragment string (no `<svg>` wrapper).

**Built-in anime pack (`lumen/packs/anime/index.js`):**

- `createAnimePack(castOrKit)` → `{id:'anime', version:'1.0.0', defs: animeDefs,
  shots:{anime: makeAnimeShot(cast)}}`. Accepts a normalized cast map or anything with `.cast`.
- `ANIME_PACK_VERSION = '1.0.0'`; `SYMBOL_NAMES = ['snow','petal','letter','star','bird','lantern']`;
  `animeDefs()` returns deterministic SVG `<defs>` markup (measured 5,793 bytes, no external refs).
- **Input `shot.art` fields read:** `framing, setting, time, weather, focus, pair, cast, moods,
  pose, symbol, card, caption`. Missing fields fall back to
  `framing='medium', setting='rooftop', time='dusk', weather='none'`; `moods[id]` overrides the
  cast member's `expression`; empty/missing cast renders backdrops/symbols/cards without error.
- **Supported grammars:**
  - framings `wide | medium | close | two | insert | action` (staging, camera motion, speed
    lines for action, prop/symbol framing for insert);
  - settings `rooftop | hill | room | street | abstract`;
  - times `dawn | day | dusk | night`; weather `none | rain | snow | petals`;
  - cast rig: hair `long|bob|short|ponytail|twin`, outfit `sailor|coat|hoodie|dress|shirt`,
    expressions `neutral|soft|smile|resolve|sad|surprise|angry`, poses
    `stand|lookUp|turn|reach|run`, `ahoge` boolean;
  - symbols `snow|petal|letter|star|bird|lantern`; captions; cards `{text, sub?}`.
- **Rig speech:** uses `ctx.tl` cue envelope for the speaking character (30 Hz amplitude → mouth
  shapes, plus viseme hint when `words` exist); blinks are deterministic from global time and
  character id.
- **Guarantees (measured on the 480-combination matrix and 175-combination look matrix):**
  deterministic, asset-free, unique ids, finite numbers, valid wrapper for every supported
  combination (`out/experiments/creative_layer.json` → `visual_pack`).

**Extending:** a new visual pack is a new module + entry in a project's `packs` array (or a
future pack registry); no core file changes. A new language of kits can call the same pack.

---

## C3. Score pack contract & `preset:` resolution

**Existing contract (unchanged):**

- `audio.score` may be `null/false` (no score), a callable, a path string, `{pack, config}`, or
  (via `resolve_score_pack`) `{pack: 'preset:<name>', config}`.
- A score pack is a Python module defining `build_score(tl, cfg)` returning a stereo `Track`
  or `(2, n)` ndarray; single-argument forms `build_score(dur)` / `build_score(tl)` remain
  supported by `call_score_pack`'s signature inspection.
- `tl` is the compiled timeline dict (`duration, scenes[{start,end,duration,...}], cues, sfx,
  cast, ...`); `cfg` is the project's `audio.score.config` dict.

**New resolution rule:**

- `lumen/audio/scorepack.py` exposes `PRESETS_DIR = lumen/audio/presets/` and
  `PRESETS = ('anime',)`. `pack = 'preset:<name>'` resolves to
  `<PRESETS_DIR>/<name>.py` only if `name` is in `PRESETS`; unknown names raise
  `ValueError: unknown score preset "<name>" (built-in: <list>)` before any filesystem access.
  Relative/absolute paths and missing-file errors are unchanged.
- Adding a preset = drop `lumen/audio/presets/<name>.py` and register `<name>` in `PRESETS`
  (registry line, not core logic). Presets must be deterministic and finite.

**Built-in `preset:anime` (`lumen/audio/presets/anime.py`):**

- `build_score(tl, cfg)` follows timeline scenes: first scene gentle (pad, celesta, sparse
  pluck, bass), middle scenes lift/drive (strings/horn melody, plucked ostinato, timpani,
  shaker, choir), final scene final (choir, strings, horn, celesta/glock, harp roll, tonic
  cadence). Missing/scene-less timeline synthesises 3 acts; numeric `tl` is treated as duration;
  zero/negative duration returns a 0.01 s silent track.
- Config keys: `tempo` (bpm, 48–140, default 76), `key` (major root `C, C#/Db, D, … B`, default
  `D`), `intensity` (0.35–1.25, softly clamped, default 0.85), `seed` (int, default 7).
  Unknown keys are ignored (including the kit's inert `preset:'anime'`).
- Errors (`ValueError`, actionable message): bad tempo (out of range or non-numeric), unknown
  key, non-numeric intensity.
- Output: float64 stereo `Track` of `round(duration·48000)` samples, finite, deterministic.
  Peak may exceed 1.0 before the mixer master (measured 1.2642); loudness/true-peak targets
  are enforced downstream by the mix/master stage and verified by `lumen check`.

---

## C4. CLI contracts (`lumen/cli.js`)

Existing commands (`projects`, `build`, `render`, `voice`, `audio`, `stills`, `serve`, `check`,
`voices`) keep their flags and defaults. New commands:

| Command | Contract |
|---|---|
| `lumen new <slug> [--title T]` | Validates slug (`/^[a-z0-9][a-z0-9_-]*$/`); title defaults to title-cased slug; creates `projects/<slug>/{creative.mjs,project.mjs,README.md}` from `lumen/creative/scaffold/` with placeholders filled (JS-string-escaped in `creative.mjs`); refuses existing directory with non-zero exit; prints created files and next commands. |
| `lumen doctor [--json]` | Reports required checks (Node ≥ 20, `python3` + numpy + scipy, ffmpeg, ffprobe, Chrome binary) and optional checks (Piper venv + installed `.onnx` voices, Kokoro + faster-whisper venv + model files, Lato/C059 fonts, free disk at repo root). Exit `0` iff all required checks pass. `--json` prints `{ok, checks:[{name, ok, required, detail}]}`. No network access. Env overrides: `LUMEN_PYTHON`, `LUMEN_TOOLS_DIR`, `LUMEN_CHROME`. |

**Build fingerprints:** the compile fingerprint hashes `{fpVersion:2, trees:[projectDir,
lumen/core, lumen/packs, lumen/creative, src/art, src/film, ...extra]}` plus stage inputs;
editing the built-in pack, kit, scaffold-related creative code or project invalidates affected
stages. Render engine/ffmpeg version hashing is unchanged.

**npm scripts:** `test:core` = `node --test tests/*.test.mjs`; `test:all` = core tests + legacy
`node tools/test.js --strict`; `doctor`, `new`, `build:afterglow`, `check:afterglow` map to the
CLI. Existing scripts unchanged.

---

## C5. Checks contract (`lumen/checks.js`)

- Sections and CLI unchanged: `timeline, svg, voice, audio, delivery, build`; `--strict` turns
  optional skips into failures; `--only` selects sections.
- **Amendment (no-dialogue audio guard):** the dialogue-SNR assertion runs only if at least one
  compiled cue is non-silent. Otherwise the check is reported as passed with
  `no spoken dialogue — dialogue SNR check not applicable` / `silent / instrumental film`
  instead of comparing an undefined SNR. Dialogue films (Signal, The Last Light, Afterglow) are
  unaffected (Afterglow: mean SNR +8.8 dB ≥ 7 dB).

---

## C6. Compatibility & amendment log (append-only)

- **2026-12-23 — C1–C6 added** with the creative layer: Creative Kit v1, project compiler,
  built-in anime pack 1.0.0, score pack `preset:` resolution, `lumen new`/`doctor` + fingerprint
  trees, no-dialogue SNR guard, core test suite. Legacy project/visual/score/SFX/studio/checks
  contracts unchanged. Legacy published artifacts and validations unchanged (see `plan.md`).
- **Contract versions:** kit `1`, anime pack `1.0.0`, Lumen engine `2.0.0` (package version
  unchanged).

---

## C7. Phase 2 craft amendments (2026-12-23, append-only; kit stays v1, pack stays `anime@1.0.0`)

All additions are additive: existing kits/manifests keep their meaning and defaults. Unknown
new fields are optional.

### C7.1 Creative Kit additions
- **Enums** (exported from `lumen/creative/kit.js`):
  - `SETTINGS` = `rooftop | hill | room | street | abstract | classroom | train | shrine | seaside | nightcity`;
    `SETTING_ALIASES` = `{station→street, field→hill, city→street, interior→room}`;
    `INTERIOR_SETTINGS` = `room | classroom | train`.
  - `WEATHERS` = `none | rain | snow | petals | storm`.
  - `EXPRESSIONS` = `neutral | soft | smile | resolve | sad | surprise | angry`.
  - `POSES` = `stand | lookUp | turn | reach | run | walk | point | bow`.
  - `GESTURES` = `none | wave | point | handOnHip | bothArms | handToHeart`.
  - `GAZES` = `camera | partner | left | right | up | down`.
  - `EYES` = `auto | half | narrow | wide | closed`.
  - `STAGING` = `split | faceOff | overShoulder | apart`.
  - `ROLES` = `lead | support | narrator`; `TIMING_KEYS` = `hold | anticipation | impact | smear | hitAt`.
- **Cast:** `role` (default `lead`) validated against `ROLES`. `outfit` initial state unchanged.
- **Scene:** `outfits?: { characterId: outfit }` persists from that scene onward (stateful
  carry across scenes) and updates the accumulated outfit snapshot; unknown characters or
  outfits are validation errors. `ambienceTarget?: number` overrides the derived target.
- **Shot `art` additions** (all normalized into `shot.art`):
  - `pose`, `gesture`, `gestures`, `gaze`, `gazes`, `eyes`, `eyeStates`, `staging`.
    `gesture`/`gaze`/`eyes` are scalar defaults; `gestures`/`gazes`/`eyeStates` are maps
    `{characterId: value}`; `gaze` and `eyes` also accept a map directly. Unknown ids/values
    aggregate in `CreativeError`. `gaze: 'partner'` resolves to the staged partner side for
    `two` shots and falls back to `camera` for solo shots.
  - `staging`: only valid when `framing === 'two'`; default `split`.
  - `timing?: { hold?, anticipation?, impact?, smear?, hitAt? }` in seconds (rounded to 3
    decimals). `smear: true` = 0.12 s; `hitAt` defaults to `0.42 * duration`; `hold`,
    `anticipation`, `impact` non-negative numbers; `smear` boolean or non-negative number;
    `hitAt` positive; `hold + anticipation < duration`; `hitAt ≥ hold + anticipation`;
    `hitAt + impact ≤ duration`; `smear ≤ hitAt`. Emitted only when provided.
  - `outfits`: complete per-shot snapshot `{characterId: outfit}` after applying scene
    carry-forward and one-shot shot overrides (override does not persist).
- **Derived audio:** ambience for the 5 new settings + `storm` (`roomTone`, `muffle`,
  `waves`, `seaStorm`, `wind`, `rain`, `night`); `ambienceTarget` formula: interior −32.0,
  seaside −29.5, otherwise −30.0; +1.0 rain, +1.6 storm, −1.0 night (rounded 0.1 dB).
  `audio.voice.alignment` unchanged (`auto`).
- **kitVersion / output shape:** no new version key; `normalizeCreativeKit` output fields
  unchanged plus the above.

### C7.2 Anime pack `anime@1.0.0` additions
- New module `lumen/packs/anime/timing.js` exports `resolveTiming(raw, duration)`,
  `mapTiming(raw, t, duration, fps)`, `DEFAULT_HIT_FRACTION = 0.42`,
  `SMEAR_TRUE_SECONDS = 0.12`, `TIMING_KEYS`. `mapTiming` returns
  `{...tm, active, dur, te, phase, phaseT, phaseP, prog, windup, drive, hit, flash, smearU}`
  with phases `free | hold | anticipation | action | impact | settle`; pure, deterministic,
  defensive clamps; `flash` nullable `{frame, color, ...}` (frame 0 white, frame 1 black,
  alternating); `smearU` nonzero only on `[hitAt − smear, hitAt)`.
- `characterRig` supports `back: true` (back view, no face), `gaze`, `eyes`, `pose`,
  `gesture`, `gestures`, `gaze(s)`, `eyeStates`, `flip` (gaze/direction compensated),
  and Rhubarb mouths.
- `speechAt(ctx, speaker)`: adds Rhubarb shape output. Legacy shapes map
  `A→D, E→B, O→E, U→F, F→G, M→A`; when `dialogue[].visemeSet === 'rhubarb'`, valid
  Rhubarb shapes `A B C D E F G H X` pass through; unknown/missing shape → `C`; no active
  dialogue → `{talking:false, shape:null}`. `words[].vis` schema unchanged (`[[shape,
  start, end], ...]`).
- `shots.js`: timing phases drive camera/shot progress; contact frame white flash, next
  black flash with radial lines; smear window draws 2 ghost rigs; `two` framing honors
  `staging`; back-view rigs for over-shoulder.
- `backdrops.js`: 10 settings, `storm` weather (deterministic lightning with 3.1 s cycle
  window; flash `<0.34 s`, bolt `<0.22 s`; hash-gated per cycle) in exterior shots.

### C7.3 Fountain helper contract (`lumen/creative/fountain.js`)
- `parseFountain(text)` returns a raw kit object `{slug, title, logline?, cast, scenes,
  warnings?}` (plus `fountain` metadata); deterministic; pure ESM.
- Supported: title page (`Title`/`Slug`, `Logline`, ignored known metadata with warning),
  `INT./EXT. LOCATION - TIME [- WEATHER]`, action paragraphs, character cues (uppercase or
  `@Forced`, extensions/parentheticals stripped) + dialogue, ignored notes `[[...]]`,
  boneyard `/*...*/`, sections `#`, synopses `=`, page breaks, transitions, centered text.
  One establishing `wide` shot per scene (opening action as caption) + one `medium`/`close`
  shot per dialogue line sized `estimateSpeech(text) + 1.6 s`.
- Errors: `FountainError` with line-numbered `problems[]` and message `Fountain import has
  N problem(s):` for invalid slug, empty cue, unknown location, missing title, no scene
  headings, non-string input. Warnings: ignored title fields (e.g. `Director:`), preamble.
- `scaffoldFromKit(destDir, kit)` writes `creative.mjs` (warnings stripped), `project.mjs`,
  `README.md`; refuses existing directory, invalid slug and non-object kit.

### C7.4 CLI / doctor / checks / build
- **CLI:** `lumen import <file.fountain>` (writes `projects/<slug>/`, prints warnings and
  next commands); `lumen animatic <slug> [--out FILE] [--fps N] [--scale S] [--quality N]
  [--crf N] [--preset P] [--workers N] [--no-mux] [--no-subs]` (defaults: 12 fps, scale
  0.5, quality 80, CRF 30, `veryfast`, streaming sink, 2 workers, muxed, subs burned,
  report `<outDir>/animatic/animatic_report.json`). Existing commands/flags unchanged.
- **Doctor:** required checks unchanged (5). Optional checks add
  `ffmpeg rubberband filter (optional)` and `chrome headless launch (optional)`
  (`--headless --dump-dom about:blank` probe); optional total 6.
- **Checks additions (audio section):** `audio report scenes align with timeline scenes`
  (same count/ids, start/end within 0.05 s) and `score dynamics follow the scenes (RMS
  envelope)` (all finite, loudest > −50 dB, spread ≥ 0.5 dB when all scene levels present;
  no levels → not applicable; partial → finite). Delivery check count rises to 46 in strict
  builds with all artifacts.
- **Scaffold template:** comments in `lumen/creative/scaffold/` corrected to the real
  gesture/acting enum names (no generated-file contract change).
- **Build:** fingerprints unchanged (compile tree already includes `lumen/packs` and
  `lumen/creative`, so pack/kit edits invalidate compile → downstream stages). `-shortest`
  muxing behavior unchanged; see ADR-024 for the documented last-frame trim edge.

### C7.5 C6 amendment log entry
- **2026-12-23 — Phase 2 craft amendments (C7)** added: timing tokens, acting/gaze/eyes
  and Rhubarb visemes, 5 new settings + aliases + storm + ambience targets, two-shot
  staging + costume continuity snapshots + role validation, Fountain subset +
  `scaffoldFromKit`, `lumen import` / `lumen animatic`, doctor optional probes, score
  structure checks. Kit stays `1`; pack stays `anime@1.0.0`; legacy contracts untouched.

---

## C8. Phase 3 episode assembly & MuxGuard amendments (2026-12-24, append-only; kit stays v1, pack stays `anime@1.0.0`)

**Scope:** additive contracts from the Phase 3 slice (series bible, episode compiler/report,
episode layout checks, MuxGuard). Existing film projects, engine APIs and published legacy
artifacts are unchanged. New manifests gain only the optional `episode` descriptor; new
render reports gain only the optional `mux_audio_guard` field.

### C8.1 MuxGuard (`lumen/render/engine.js`)

- `muxAudioPadSeconds({ total, fps, from = 0, to, audioDuration }) -> number`: pure helper.
  Returns `0` when inputs are invalid/non-positive or when `total / fps` fits inside the
  available audio window (`Math.max(0, audioDuration - from)`, capped by `to - from` when
  `to` is finite); otherwise (deficit > 1e-6 s) returns the deficit plus `0.001 s`, rounded
  to 4 decimals.
- `audioArgs(padSeconds = 0)` keeps the existing AAC args
  `['-c:a','aac','-b:a','320k','-ar','48000','-ac','2']` and appends
  `-af apad=pad_dur=<padSeconds>` before `-shortest` **only when `padSeconds > 0`**.
- `renderProject` calls `ffprobeInfo(audioPath)` when muxing with audio, computes the guard
  for the requested frame range and records `mux_audio_guard:
  { audio_duration_s, pad_seconds }` in render stats (`reports/render.json` /
  `--stats` file). Full builds whose frame span already fits audio record
  `pad_seconds: 0`; old valid artifacts remain byte-identical in behavior.
- **Edge coverage (`tests/render_mux.test.mjs`):** zero-pad fits (Afterglow final,
  Paper Lanterns), 47.2 s @ 24 fps pilot deficit, 19.8 s @ 12 fps animatic deficit, slice
  windows, `audioArgs` order, missing/zero audio duration. Resolves ADR-024.

### C8.2 Series bible (`lumen/creative/series.js`, browser-safe pure ESM)

- `normalizeSeriesBible(raw) -> bible`: `raw` must be a plain object; `slug` required and
  matches `/^[a-z0-9][a-z0-9_-]*$/`; `title?` string (defaults to slug); `cast?` object of
  objects; `format?`, `style?`, `audio?`, `delivery?` objects. Aggregates problems in
  `CreativeError`; returns a shallow copy with normalized `title`.
- `applySeriesBible(rawKit, rawBible) -> rawKit`: does not mutate inputs. Episode values
  win: `cast` merges per character (shallow per-entry merge), `style`/`audio`/`delivery`
  deep-merge, `format` shallow-merges (`{...bible.format, ...kit.format}`), and when both
  sides have object `audio.score`, merges `{...bScore, ...eScore}` plus per-key
  `config: {...bScore.config, ...eScore.config}` when either config is an object.
  `scenes`, `slug`, `title` and `logline` come from the kit/episode. Series merge runs
  before `normalizeCreativeKit` validation.
- **Contracts:** the series bible itself is plain data; `series/<slug>/bible.mjs` is a
  convention for project modules (not a CLI command). `paper_lanterns/bible.mjs` exports
  `{slug, title, format, style, audio.score, delivery, cast}` and merged cast uses the
  normal kit cast contract (C1.2).

### C8.3 Episode compiler (`lumen/creative/episode.js`)

- `EPISODE_SEGMENT_KINDS = ['title','op','act','interlude','eyecatch','ed','preview',
  'credits']`.
- `defineEpisodeProject(raw) -> manifest`: accepts `slug` (required, same slug regex),
  optional `title`, `logline`, `outDir`, `series` (bible), `targetDuration` (positive
  seconds), `format`, `cast`, `style`, `audio`, `delivery`, `checks`, `titleCard`,
  `endCard`, and required ordered `segments: [{id, title?, kind?, duration?, cast?,
  scenes: [...]}]`. Each segment needs a valid unique id (starts with a letter; letters/
  digits/_/-) and non-empty `scenes`. A segment `kind` defaults to `act`; allowed kinds are
  the eight above (plus `title`/`credits` for layout entries created from cards).
  Title/end cards accept `{text (non-empty string), sub? string, id?, duration? positive
  seconds (default 3)}` or `false`; card scenes compile as `setting: 'abstract'`,
  `time: 'night'`, `weather: 'none'`, one `wide` card shot. Title scene id defaults
  `title_card` (or `card.id`, e.g. `title`), end scene id defaults `end_card`.
- **Flattening order:** optional title card → segments in declared order → optional end
  card. Scene and shot ids must be unique across the flattened episode (shot id default
  `<sceneId>_s<n>`; scene id default `scene<n>`). Segment-level `cast` entries merge in
  order; top-level episode `cast` wins. Series defaults apply underneath; episode values
  win. Validation aggregates all problems into one `CreativeError`; scene-path problems
  from `normalizeCreativeKit` are prefixed with their owning segment/card.
- **Layout/descriptor:** after compiling the flattened kit to one timeline, each segment
  becomes `{id, title, kind, order, start, end, duration, declaredDuration?, scenes,
  scene_range: [firstSceneIdx, lastSceneIdx], shots, cues}`. If `declaredDuration` is set,
  `|declaredDuration - compiled duration| <= 0.002 s` or a `CreativeError` is thrown.
  Manifest gains `manifest.episode = {version: 1, series: raw.series?.slug ?? null,
  targetDuration: raw.targetDuration ?? null, totalDuration: tl.duration, segments}`.
  The returned manifest is otherwise a normal Creative Kit manifest.
- `buildEpisodeReport(tl, episode, project) -> report`: pure, deterministic report fields
  `{generatedBy: 'lumen/creative/episode.js', slug, title, series, format: {width, height,
  fps}, duration, frames, scenes, shots, cues, sfxEvents, targetDuration, segments:
  [{id, title, kind, start, end, duration, scenes, shots, cues}], chapters: [{id, title,
  label, start, end, duration}]}`. Report is written as
  `<outDir>/reports/episode.json`.
- `validateEpisodeLayout(tl, episode) -> string[]`: checks non-empty segments, descriptor
  `totalDuration` vs timeline (1e-6 s), positive segments, starts contiguous from 0,
  scene ranges contiguous from scene 0, segment boundaries equal first/last scene
  boundaries, coverage of every timeline scene, segment end equals timeline duration, and
  chapters contiguous from 0 to timeline duration. Returns problem strings (empty = pass).

### C8.4 CLI, compile output and checks

- **CLI:** `lumen episode <slug> [--json]` loads the project, requires
  `project.episode`, writes `<outDir>/reports/episode.json` and prints (or with `--json`
  emits) `buildEpisodeReport` summary/report. Non-episode projects error with
  `project "<slug>" is not an episode (no project.episode descriptor)`.
- **Compile stage:** for projects with `project.episode`, the compile stage writes the
  episode report and includes it in compile outputs/fingerprinting (alongside
  `timeline.base.json`); non-episode compile outputs are unchanged.
- **Checks (conditional on `project.episode`):** timeline section adds
  `episode segments cover the timeline contiguously` (layout problems empty; detail
  `<n> segments`) and, when `targetDuration` exists, `episode runtime is within tolerance
  of <duration> target` (`|tl.duration - target| <= max(1, target × 0.02)`). Delivery
  section adds `episode report matches timeline segments and chapters` (report exists,
  valid JSON, same slug/duration/frames plus deep-equal segments and chapters; missing
  report is a skip without `--strict`, failure in strict). Full episode builds therefore
  run **49 checks** (46 existing + 3 episode); non-episode builds stay at 46. Missing
  expected outputs use the normal skip/strict-fail semantics.
- **Artifact behavior:** episode builds produce the same deliverables as normal builds
  (MP4, master/premaster, poster PNG/JPG, SRT, studio bundle, stills, reports). No
  episode-specific branches exist in audio, render, studio or checks beyond the optional
  descriptor checks above. `lumen projects` shows every discovered `projects/<slug>/`
  directory and its built flag; source pilot commits are local `main` only.

### C8.5 C6 amendment log entry

- **2026-12-24 — Phase 3 episode assembly + research amendments (C8)** added: MuxGuard
  `muxAudioPadSeconds`/`audioArgs` + `mux_audio_guard` render stat; series bible
  `normalizeSeriesBible`/`applySeriesBible`; episode compiler
  `defineEpisodeProject`/`buildEpisodeReport`/`validateEpisodeLayout` and manifest
  `episode` descriptor; `lumen episode`; compile-stage episode report; 3 conditional
  episode checks (49 strict on full episode builds); `docs/RESEARCH_CRAFT.md` §9 and
  `docs/FRAME_RUBRIC.md` research decision (manual rubric, no Three.js dependency).
  Kit stays version `1`; pack stays `anime@1.0.0`; legacy contracts untouched; 11 core
  test files / 54 tests; `experiments/run_all.sh` 17 experiments.

### C8.6 C6 amendment log entry (2026-12-24) — pack modularization, palette key set, audit

- **Pack layout (internal, C2 unchanged):** `anime@1.0.0` modules now live under
  `lumen/packs/anime/backdrops/`, `rig/`, `shots/` and `symbols/` (53 `.js` files total,
  flat `index.js`/`palette.js`/`timing.js`). Top-level `backdrops.js`, `rig.js`,
  `shots.js`, `symbols.js` are 2-line compatibility facades that preserve every previous
  named export and the `shots.js` default export. Public factory contract C2
  (`{id, version?, defs(), shots, overlays?}`, `symbolPalette`) and pack version remain
  unchanged.
- **Static modularity/purity policy:** enforced only on `lumen/packs/anime/**/*.js` by
  `tools/audit.js` (`npm run audit`, `--json`, `--max-lines=N`): module ceiling 220 lines,
  no classes or top-level `let`/`var`, no clock/random/console/Node/browser globals or
  dynamic execution, no raster/external assets, relative imports only, every
  imported/re-exported name must exist, no unused imports, no import cycles. Non-pack
  files over 400 lines are reported as advisory only and fail nothing.
- **Palette additions (additive):** every time-of-day palette (`dawn`/`day`/`dusk`/`night`)
  carries the full key set (existing keys retained; new `skyDeep`, `cloudHi`, `haze`,
  `sea`, `seaDeep`, `seaFoam`, `stone`, `stoneShade`, `wood`, `woodShade`, `neon`, `silk`);
  `PALETTE_KEYS` exported. `animeDefs()` keeps the `an-` namespace and adds `an-water-*`,
  `an-haze-*`, `an-ink-*`, `an-glow-warm`, `an-glow-cool` and re-tuned `an-sky-*` stops.
  Outputs are pixel/byte-identically preserved from the pre-split working tree (golden
  SVG snapshot 581 checks / 0 mismatches).
- **Tests/evidence:** `tests/modularity.test.mjs` (3 tests) → 12 test files / 57 tests;
  `out/experiments/modularity_audit.json`; `experiments/run_all.sh` now 18 experiments.
