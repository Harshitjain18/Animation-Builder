#!/usr/bin/env node
// Codebase graph generator — keeps docs/CODEBASE_GRAPH.md in sync with the source tree.
//
//   node tools/graph.js            regenerate docs/CODEBASE_GRAPH.md
//   node tools/graph.js --check    exit 1 if the committed graph is stale
//   node tools/graph.js --stdout   print the markdown instead of writing
//
// Deterministic: no timestamps, sorted paths, sizes in bytes. Pure Node stdlib.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'CODEBASE_GRAPH.md');
const SELF = 'tools/graph.js';

const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

function walk(dir, filter, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name === 'node_modules' || e.name === '__pycache__' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, filter, acc);
    else if (filter(p)) acc.push(p);
  }
  return acc;
}

function parseJs(file) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n').length;
  const exports = [];
  const imports = [];
  for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) exports.push(m[1]);
  for (const m of src.matchAll(/^export\s*\{([^}]+)\}/gm)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) exports.push(name);
    }
  }
  if (/^export\s+default\b/m.test(src)) exports.push('default');
  for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/g)) imports.push(m[1]);
  for (const m of src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) imports.push(m[1]);
  return { lines, exports: [...new Set(exports)], imports: [...new Set(imports)], src };
}

function parsePy(file) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n').length;
  const exports = [];
  const imports = [];
  for (const m of src.matchAll(/^(?:def|class)\s+([A-Za-z_]\w*)/gm)) exports.push(m[1]);
  for (const m of src.matchAll(/^\s*from\s+([.\w]+)\s+import\b/gm)) imports.push(m[1]);
  for (const m of src.matchAll(/^\s*import\s+([\w., ]+)$/gm)) {
    for (const part of m[1].split(',')) imports.push(part.trim().split(/\s+as\s+/)[0]);
  }
  return { lines, exports: [...new Set(exports)], imports: [...new Set(imports)], src };
}

function resolveJs(fromFile, spec) {
  if (!spec.startsWith('.')) return { external: spec };
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, base + '.js', path.join(base, 'index.js')];
  for (const c of candidates) if (fs.existsSync(c) && fs.statSync(c).isFile()) return { target: rel(c) };
  return { missing: rel(base) };
}

// ---------------------------------------------------------------- static knowledge
const FLOW = `\`\`\`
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
  packs/anime (shots/ rig/ backdrops/     · TTS providers: flite / piper / kokoro  (lumen/audio/tts)
   symbols/ palette timing)               · score pack: preset:anime (presets/anime.py) or project score.py
        │                                 · SFX registry (sfxevents.py) + ambience (ambience.py)
        ▼                                 · ducking + loudnorm (mixer.py, master.py)
  renderFrame (core/compose.js + core/svg.js)  = pure SVG string per (t, timeline, registry, style)
        │
        ├─ lumen/render/stills.js   -> poster.png + stills/*.jpg   (Chrome via playwright-core)
        ├─ lumen/render/engine.js   -> worker.js pool -> JPEG frames -> ffmpeg -> <slug>.mp4
        ├─ lumen/studio/build.js    -> studio/ (bundle + index.html + audio)  via esbuild
        └─ lumen/checks.js          -> section checks (timeline/svg/voice/audio/delivery/build)
\`\`\``;

const CHANGE_MAP = [
  ['Creator vocabulary / validation / defaults', '`lumen/creative/kit.js`', 'C1 contract; add enum + normalizer + test'],
  ['Manifest compiler / pack binding', '`lumen/creative/project.js`', 'C1.7; usually untouched'],
  ['Anime shot staging, camera, timing tokens, smears', '`lumen/packs/anime/shots/` (+ `shots.js` facade)', 'C2; pure function of ctx (camera/staging/layers/index)'],
  ['Timing-token phase interpreter (hold/anticipation/impact/smear)', '`lumen/packs/anime/timing.js`', 'C2; pure, deterministic'],
  ['Character rig, poses, gestures, gaze/eyes, Rhubarb mouths, hair/outfit', '`lumen/packs/anime/rig/` (+ `rig.js` facade)', 'C2; pure SVG (acting/eyes/mouth/hair/character/arms/back/outfits/*)'],
  ['Backdrops, weather, new settings', '`lumen/packs/anime/backdrops/` (+ `backdrops.js` facade)', 'C2; one module per setting, sky/skyline/shared/weather/shrine/*; add to SETTINGS + scaffold aliases'],
  ['Insert symbols / props', '`lumen/packs/anime/symbols/` (+ `symbols.js` facade)', 'C2; one module per symbol + index dispatch; add to SYMBOLS + SYMBOL_NAMES'],
  ['Palettes + SVG defs (gradients, filters)', '`lumen/packs/anime/palette.js`', 'defs are namespaced `an-`'],
  ['Adaptive score preset', '`lumen/audio/presets/anime.py`', 'C3; register in presets/__init__.py'],
  ['TTS provider (new voice engine)', '`lumen/audio/tts/<name>.py` + `tts/__init__.py`', 'subprocess/local model boundary'],
  ['SFX / ambience sounds', '`lumen/audio/dsp/sfx.py`, `ambience.py`', 'registry in sfxevents.py'],
  ['Mix / ducking / loudness master', '`lumen/audio/mixer.py`, `master.py`, `build.py`', 'audioReport is the evidence'],
  ['Pure SVG helpers (ease, paths, gradients)', '`lumen/core/svg.js`', 'film-agnostic; keep deterministic'],
  ['Frame composer / subtitles', '`lumen/core/compose.js`', 'engine v2 contract'],
  ['Screenplay compiler', '`lumen/core/timeline.js`', 'absolute times, cues, sfx, chapters'],
  ['Render scheduling / sinks', '`lumen/render/engine.js`, `worker.js`, `runtime.js`', 'file vs streaming sink'],
  ['Studio bundle/server', '`lumen/studio/build.js`, `server.js`, `src/studio/main.js`', 'window.__LUMEN__ viewer'],
  ['Checks', '`lumen/checks.js`', 'project-driven; no film names'],
  ['CLI commands / stages / fingerprints', '`lumen/cli.js`', 'C4 contract'],
  ['Scaffold + doctor', '`lumen/creative/scaffold.js`, `scaffold/*`', '`lumen new`, `lumen doctor`'],
  ['Fountain importer + animatic helpers', '`lumen/creative/fountain.js`, `scaffold.js` (`scaffoldFromKit`)', 'kit-level helpers; `lumen import` / `lumen animatic` live in `cli.js`'],
  ['Legacy Lumen v1 film (frozen, hashes protected)', '`film/`, `src/`', 'do not edit; published output checked'],
  ['Reference projects', '`projects/the_last_light`, `projects/signal`, `projects/afterglow`, `projects/paper_lanterns`', 'out/ is gitignored except experiments JSON'],
  ['Evidence experiments', '`experiments/exp_*.{mjs,py}` -> `out/experiments/*.json`', 'tracked JSON, wired in run_all.sh'],
  ['Modularity/purity audit (pack <=220 lines, imports, cycles, determinism)', '`tools/audit.js`, `tests/modularity.test.mjs`', 'enforced on `lumen/packs/anime/**/*.js`; `npm run audit`; evidence `modularity_audit.json`'],
  ['Core tests', '`tests/*.test.mjs`', '`npm run test:core` (node:test, 12 files / 57 tests)'],
  ['Legacy smoke suite', '`tools/test.js`', '`node tools/test.js --strict` (36 checks)'],
  ['Codebase graph', '`tools/graph.js` -> `docs/CODEBASE_GRAPH.md`', 'regenerate with `node tools/graph.js`'],
];

const AREAS = [
  ['Engine core', ['lumen/core']],
  ['Render engine', ['lumen/render']],
  ['Checks & CLI', ['lumen/checks.js', 'lumen/cli.js']],
  ['Creative layer', ['lumen/creative']],
  ['Built-in anime pack', ['lumen/packs/anime']],
  ['Studio server/build', ['lumen/studio']],
  ['Audio pipeline (Python)', ['lumen/audio']],
  ['Projects', ['projects']],
  ['Tools entry points', ['tools', 'bin']],
  ['Legacy v1 (frozen)', ['film', 'src', 'studio']],
  ['Tests', ['tests']],
  ['Experiments', ['experiments']],
];

const EVIDENCE = [
  ['creative_layer.json', 'Creative Kit, 1,200-matrix anime pack (10×4×6×5), 175 looks, score preset, scaffold/doctor, Afterglow artifacts, cached rebuild, core tests (47)'],
  ['legacy_parity.json', 'v2 rebuild parity for The Last Light vs published artifacts'],
  ['render_v2_bench.json', 'render v2 scheduler, sinks, worker scaling, 1080p slice'],
  ['render_bench.json', 'v1 render baseline'],
  ['worker_scaling.json', 'v1 worker scaling baseline'],
  ['audio_determinism_v2.json', 'Signal audio fresh vs cached byte identity'],
  ['audio_determinism.json', 'v1 audio determinism baseline'],
  ['voice_bakeoff.json', '12-voice WER/RTF/RSS/F0/determinism bake-off'],
  ['tts_voices.json', 'installed voice inventory'],
  ['ducking.json', 'dialogue ducking measurements'],
  ['av_sync.json', 'audio/video sync measurements'],
  ['svg_profile.json', 'SVG size/composition profile'],
  ['font_dependency.json', 'system font resolution/dependency'],
  ['determinism.json', 'v1 frame determinism baseline'],
  ['phase2_craft.json', 'Phase 2 craft: timing tokens, acting/visemes, 1,200 backdrops, staging/outfits, Fountain, animatic, score checks, Paper Lanterns 1080p pilot, `-shortest` edge'],
  ['phase3_episode.json', 'Phase 3: episode compiler/report/layout, MuxGuard, strict checks, cached rebuild, legacy guard, Paper Lanterns Episode One pilot'],
  ['threejs_eval.json', 'Three.js viability + procedural craft/skills survey (read-only snapshot + software WebGL2 probe)'],
  ['modularity_audit.json', 'Anime pack modularity/purity/import/cycle audit (53 modules; advisory large non-pack files)'],
];

function groupOf(p) {
  for (const [name, prefixes] of AREAS) {
    if (prefixes.some((pre) => p === pre || p.startsWith(pre + '/'))) return name;
  }
  return 'Other';
}

function build() {
  const jsFiles = [
    ...walk(path.join(ROOT, 'lumen'), (p) => p.endsWith('.js')),
    ...walk(path.join(ROOT, 'projects'), (p) => p.endsWith('.js') || p.endsWith('.mjs')),
    ...walk(path.join(ROOT, 'tools'), (p) => p.endsWith('.js')),
    ...walk(path.join(ROOT, 'tests'), (p) => p.endsWith('.mjs')),
    ...walk(path.join(ROOT, 'experiments'), (p) => p.endsWith('.mjs')),
    ...walk(path.join(ROOT, 'film'), (p) => p.endsWith('.js')),
    ...walk(path.join(ROOT, 'src'), (p) => p.endsWith('.js')),
    ...walk(path.join(ROOT, 'studio'), (p) => p.endsWith('.js')),
  ].map(rel).sort();
  const pyFiles = [
    ...walk(path.join(ROOT, 'lumen'), (p) => p.endsWith('.py')),
    ...walk(path.join(ROOT, 'projects'), (p) => p.endsWith('.py')),
    ...walk(path.join(ROOT, 'experiments'), (p) => p.endsWith('.py')),
    ...walk(path.join(ROOT, 'src'), (p) => p.endsWith('.py')),
  ].map(rel).sort();

  const mods = new Map();
  for (const f of jsFiles) mods.set(f, { ...parseJs(path.join(ROOT, f)), lang: 'js' });
  for (const f of pyFiles) mods.set(f, { ...parsePy(path.join(ROOT, f)), lang: 'py' });
  for (const [f, m] of mods) {
    if (m.lang !== 'js') continue;
    m.edges = m.imports.map((spec) => ({ spec, ...resolveJs(path.join(ROOT, f), spec) }));
  }

  const out = [];
  const push = (s = '') => out.push(s);
  push('# Lumen — Codebase Graph');
  push();
  push('**Generated** by `tools/graph.js` — do not edit by hand. Regenerate with `node tools/graph.js`');
  push('(`node tools/graph.js --check` fails if stale). This is the fast orientation map: read this');
  push('before opening source files; it lists every module, its exports, its import edges, the');
  push('runtime data flow, where each kind of change belongs, and where evidence lives.');
  push();
  push('**Companions:** `contract.md` (interface promises C0–C6), `pipeline.md` (stages P0–P6),');
  push('`plan.md` (active slice + debt), `report.md` (ADRs), `docs/CODEBASE_MAP.md` (one-page reading order).');
  push();

  push('## 1. Runtime flow');
  push();
  push(FLOW);
  push();
  push('**Key invariants**');
  push('- `lumen/core`, `lumen/render`, `lumen/audio` (pipeline) and `lumen/studio` never import a project or pack by name.');
  push('- Visual packs and the kit are pure ESM (no Node APIs, no clock/random, no external assets) so the same code runs in Node and Chrome.');
  push('- Python pipeline is invoked by CLI via `lumen/audio/build.py` / `voice.py`; it reads the compiled timeline JSON, never project JS.');
  push('- Build stages (`compile, voice, audio, studio, srt, stills, render`) are content-fingerprinted in `out/<slug>/build_manifest.json`; compile trees include `lumen/packs` and `lumen/creative`.');
  push();

  push('## 2. Change map — where to edit for X');
  push();
  push('| I want to change… | Edit | Notes |');
  push('|---|---|---|');
  for (const [what, where, note] of CHANGE_MAP) push(`| ${what} | ${where} | ${note} |`);
  push();

  // stats per area
  push('## 3. Module index (exports + edges)');
  push();
  push('Each row lists top-level exports (JS) or top-level `def`/`class` names (Python). Relative');
  push('imports are resolved to repo paths; external packages are shown as `pkg:<name>`.');
  const byArea = new Map();
  for (const [f, m] of mods) {
    const area = groupOf(f);
    if (!byArea.has(area)) byArea.set(area, []);
    byArea.get(area).push([f, m]);
  }
  for (const [area] of AREAS) {
    const list = byArea.get(area) || [];
    if (!list.length) continue;
    const totalLines = list.reduce((n, [, m]) => n + m.lines, 0);
    push(`### ${area} — ${list.length} files, ${totalLines} lines`);
    push();
    push('| File | Lines | Exports (or defs) | Imports (relative → repo path) |');
    push('|---|---:|---|---|');
    for (const [f, m] of list) {
      const ex = m.exports.length ? m.exports.map((e) => '`' + e + '`').join(', ') : '—';
      let im = '—';
      if (m.lang === 'js') {
        const parts = [];
        for (const e of m.edges) {
          if (e.external) parts.push('`pkg:' + e.external + '`');
          else if (e.target) parts.push('`' + e.target + '`');
          else if (e.missing) parts.push('`MISSING:' + e.missing + '`');
        }
        if (parts.length) im = parts.join(', ');
      } else if (m.imports.length) {
        im = m.imports.filter((x) => !['argparse', 'json', 'os', 'sys', 'time', 'math', 're', 'random', 'subprocess', 'hashlib', 'pathlib', 'shutil', 'tempfile', 'wave', 'struct', 'io', 'contextlib', 'functools'].includes(x)).map((x) => '`' + x + '`').join(', ') || 'stdlib';
      }
      push(`| \`${f}\` | ${m.lines} | ${ex} | ${im} |`);
    }
    push();
  }

  // internal edges mermaid + list
  push('## 4. Internal import graph (JS)');
  push();
  push('```mermaid');
  push('graph LR');
  const idOf = new Map();
  const nid = (p) => {
    if (!idOf.has(p)) idOf.set(p, 'n' + idOf.size);
    return idOf.get(p);
  };
  const keyNodes = [...mods.keys()].filter((f) => !f.startsWith('film/') && !f.startsWith('src/') && !f.startsWith('studio/'));
  const edgeSet = new Set();
  for (const [f, m] of mods) {
    if (m.lang !== 'js' || !keyNodes.includes(f)) continue;
    for (const e of m.edges || []) {
      if (!e.target || !keyNodes.includes(e.target)) continue;
      const key = f + '->' + e.target;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      push(`  ${nid(f)}["${f.replace('lumen/', '').replace('projects/', 'p/').replace('experiments/', 'exp/')}"] --> ${nid(e.target)}["${e.target.replace('lumen/', '').replace('projects/', 'p/').replace('experiments/', 'exp/')}"]`);
    }
  }
  push('```');
  push();
  push('Edges are also listed in the tables above; the Mermaid view is for a quick visual');
  push('of fan-in/fan-out (CLI → everything, projects → kit/pack, pack → core/svg only).');
  push();

  // python edges (raw)
  push('## 5. Python pipeline import notes');
  push();
  push('Python modules share a directory on `sys.path` (set up in `lumen/audio/__init__.py`) and');
  push('use both `from synth import …` and package-relative `from .x import …`. The DAG is:');
  push();
  push('```');
  push('voice.py ──► tts/{common,flite,piper,kokoro}.py  (providers; cache in out/<slug>/voices)');
  push('build.py ──► mixer.py (voice stem, ducking, mix)');
  push('         ├─► scorepack.py ──► presets/anime.py  | project score.py');
  push('         ├─► sfxevents.py ──► dsp/sfx.py');
  push('         ├─► ambience.py  ──► dsp/sfx.py');
  push('         ├─► dsp/synth.py, dsp/instruments.py');
  push('         └─► master.py (2-pass loudnorm, ebur128, loudness curve, waveform JSON)');
  push('```');
  push();
  for (const [f, m] of mods) {
    if (m.lang !== 'py' || !f.startsWith('lumen/')) continue;
    const local = m.imports.filter((x) => !x.startsWith('numpy') && !x.startsWith('scipy') && !/^(argparse|json|os|sys|time|math|re|random|subprocess|hashlib|pathlib|shutil|tempfile|wave|struct|io|contextlib|functools)$/.test(x));
    if (local.length) push(`- \`${f}\` (${m.lines} lines) — ${m.exports.slice(0, 10).map((x) => '`' + x + '`').join(', ') || 'constants'} → ${local.map((x) => '`' + x + '`').join(', ')}`);
  }
  push();

  // file tree summary
  push('## 6. Directory tree (source + tests + experiments)');
  push();
  push('```');
  const dirs = new Map();
  for (const f of [...mods.keys()].sort()) {
    const parts = f.split('/');
    const dir = parts.slice(0, -1).join('/') || '.';
    if (!dirs.has(dir)) dirs.set(dir, []);
    dirs.get(dir).push(parts.at(-1));
  }
  for (const [d, files] of dirs) push(`${d}/\n  ${files.join('  ')}`);
  push('```');
  push();

  // evidence
  push('## 7. Evidence & outputs map');
  push();
  push('Tracked evidence is in `out/experiments/*.json` (all other `out/` is gitignored and rebuildable).');
  push('Build outputs live in `out/<slug>/` (see `pipeline.md` P6 for the layout).');
  push();
  push('| Evidence JSON | Measures | Present |');
  push('|---|---|---|');
  for (const [file, what] of EVIDENCE) {
    const p = path.join(ROOT, 'out', 'experiments', file);
    push(`| \`out/experiments/${file}\` | ${what} | ${fs.existsSync(p) ? 'yes (' + fs.statSync(p).size + ' B)' : 'not yet'} |`);
  }
  push();
  push('Published legacy artifacts whose SHA-256 must never change:');
  push('`out/the_last_light.mp4`, `out/audio/the_last_light_master.wav`, `out/audio/premaster.wav`,');
  push('`out/signal/signal.mp4`, `out/signal/audio/signal_master.wav` (hashes in `plan.md` / `report.md` ADR-015).');
  push();

  // verification commands
  push('## 8. Standard verification commands');
  push();
  push('```bash');
  push('node tools/graph.js                      # refresh this file');
  push('npm run test:core                        # node:test core suite');
  push('node bin/lumen check afterglow --strict        # creative demo, 46 checks');
  push('node bin/lumen check paper_lanterns --strict   # 1080p craft pilot, 46 checks');
  push('node bin/lumen check signal --strict           # legacy v2 project, 46 checks');
  push('node tools/test.js --strict                    # legacy smoke suite (36 checks, published out/)');
  push('node bin/lumen check the_last_light            # legacy published film (41 pass / 3 skip)');
  push('node experiments/exp_phase2_craft.mjs          # Phase 2 craft evidence');
  push('node experiments/exp_creative_layer.mjs        # Phase 1 evidence (cached build)');
  push('node experiments/exp_modularity_audit.mjs       # modularity/purity audit evidence');
  push('npm run audit                                  # static pack audit (ceiling 220 lines)');
  push('```');
  push();
  push('Current source inventory: **' + mods.size + ' files** (' + jsFiles.length + ' JS, ' + pyFiles.length + ' Python), **' + [...mods.values()].reduce((n, m) => n + m.lines, 0) + ' lines**.');
  push();
  return out.join('\n');
}

const markdown = build();
const argv = process.argv.slice(2);
if (argv.includes('--stdout')) {
  process.stdout.write(markdown);
} else if (argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (current !== markdown) { console.error(`${rel(OUT)} is stale — run: node ${SELF}`); process.exit(1); }
  console.log(`${rel(OUT)} is up to date`);
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, markdown);
  console.log(`wrote ${rel(OUT)} (${Buffer.byteLength(markdown)} bytes)`);
}
