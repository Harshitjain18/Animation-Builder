// Node-only creative project scaffold + environment doctor.
// Kept out of lumen/creative/project.js so the compiler stays browser-safe.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.join(HERE, 'scaffold');
const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;

function escapeSingle(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function titleCase(s) {
  return String(s).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function fillTemplate(text, vars) {
  let out = text;
  for (const [k, v] of Object.entries(vars)) out = out.split(`__${k}__`).join(v);
  return out;
}

/**
 * Create projects/<slug> from the built-in creative template.
 * Refuses to overwrite an existing directory. Returns { dir, files, slug, title }.
 */
export function scaffoldProject(destDir, opts = {}) {
  const slug = String(opts.slug || '').trim();
  if (!SLUG_RE.test(slug)) throw new Error(`invalid slug "${slug}" (lowercase letters/digits/_- only)`);
  const title = String(opts.title || '').trim() || titleCase(slug);
  if (fs.existsSync(destDir)) throw new Error(`project directory already exists: ${destDir}`);
  const vars = { SLUG: slug, TITLE: escapeSingle(title) };
  const files = [
    { name: 'creative.mjs', src: 'creative.mjs', vars },
    { name: 'project.mjs', src: 'project.mjs', vars: { SLUG: slug, TITLE: escapeSingle(title) } },
    { name: 'README.md', src: 'README.md', vars: { SLUG: slug, TITLE: title } },
  ];
  fs.mkdirSync(destDir, { recursive: true });
  for (const f of files) {
    const raw = fs.readFileSync(path.join(TEMPLATE_DIR, f.src), 'utf8');
    fs.writeFileSync(path.join(destDir, f.name), fillTemplate(raw, f.vars));
  }
  return { dir: destDir, slug, title, files: files.map((f) => f.name) };
}

/**
 * Create projects/<slug> from an already-built Creative Kit object (e.g. parsed from
 * Fountain). Writes the kit verbatim to creative.mjs plus the standard project.mjs and
 * README.md templates. Refuses invalid slugs and existing directories.
 * Returns { dir, slug, title, files }.
 */
export function scaffoldFromKit(destDir, kit) {
  if (!kit || typeof kit !== 'object') throw new Error('scaffoldFromKit: kit object required');
  const slug = String(kit.slug || '').trim();
  if (!SLUG_RE.test(slug)) throw new Error(`invalid slug "${slug}" (lowercase letters/digits/_- only)`);
  const title = String(kit.title || '').trim() || titleCase(slug);
  if (fs.existsSync(destDir)) throw new Error(`project directory already exists: ${destDir}`);

  const clean = { ...kit, slug, title };
  delete clean.warnings;
  const header = `// Creative Kit imported by Lumen (slug: ${slug}).\n` +
    `// Generated from Fountain; edit freely — everything is plain Creative Kit data.\n` +
    `//   lumen animatic ${slug}              low-res timing preview\n` +
    `//   lumen stills ${slug} --nosubs       quick look frames\n` +
    `//   lumen build ${slug} --strict-check  full build -> out/${slug}\n` +
    `// See contract.md for every field.\n\n`;

  const files = [
    { name: 'creative.mjs', content: `${header}export default ${JSON.stringify(clean, null, 2)};\n` },
  ];
  const vars = { SLUG: slug, TITLE: escapeSingle(title) };
  for (const [name, src, fvars] of [
    ['project.mjs', 'project.mjs', vars],
    ['README.md', 'README.md', { SLUG: slug, TITLE: title }],
  ]) {
    files.push({ name, content: fillTemplate(fs.readFileSync(path.join(TEMPLATE_DIR, src), 'utf8'), fvars) });
  }
  fs.mkdirSync(destDir, { recursive: true });
  for (const f of files) fs.writeFileSync(path.join(destDir, f.name), f.content);
  return { dir: destDir, slug, title, files: files.map((f) => f.name) };
}

// ---------------------------------------------------------------- doctor
function firstLine(cmd, args, timeout = 10000) {
  try {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout });
    if (r.error) return '';
    return String(r.stdout || r.stderr || '').split('\n').map((s) => s.trim()).filter(Boolean)[0] || '';
  } catch {
    return '';
  }
}

function pyProbe(python, code, timeout = 20000) {
  try {
    const r = spawnSync(python, ['-c', code], { encoding: 'utf8', timeout });
    if (r.error || r.status !== 0) return { ok: false, detail: (r.stderr || r.error?.message || '').split('\n')[0] || 'unavailable' };
    return { ok: true, detail: String(r.stdout || '').trim().replace(/\n/g, ', ') };
  } catch (e) {
    return { ok: false, detail: e.message };
  }
}

/**
 * Inspect the local toolchain. Required checks gate builds; optional checks report TTS,
 * fonts and disk so a creator knows what is available before choosing voices/settings.
 * Returns { ok, checks: [{ name, ok, required, detail }] }.
 */
export function doctorReport(opts = {}) {
  const root = opts.root || path.resolve(HERE, '..', '..');
  const env = opts.env || process.env;
  const checks = [];
  const add = (name, ok, required, detail) => checks.push({ name, ok: !!ok, required: !!required, detail: String(detail || '') });

  const nodeMajor = parseInt(process.versions.node.split('.')[0], 10);
  add('node', nodeMajor >= 20, true, `v${process.versions.node}`);

  const python = env.LUMEN_PYTHON || 'python3';
  const py = pyProbe(python, "import sys, numpy, scipy; print('python', sys.version.split()[0]); print('numpy', numpy.__version__); print('scipy', scipy.__version__)");
  add('python (numpy + scipy)', py.ok, true, `${python}: ${py.detail}`);

  const ffmpeg = firstLine('ffmpeg', ['-version']);
  add('ffmpeg', !!ffmpeg, true, ffmpeg || 'not found on PATH');
  const ffprobe = firstLine('ffprobe', ['-version']);
  add('ffprobe', !!ffprobe, true, ffprobe || 'not found on PATH');
  let hasRubberband = false;
  try {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8', timeout: 10000 });
    hasRubberband = /\brubberband\b/.test(String(r.stdout || ''));
  } catch { /* optional */ }
  add('ffmpeg rubberband filter (optional)', hasRubberband, false,
    hasRubberband ? 'pitch/tempo character chains available' : 'missing — voice pitch/tempo chains need the rubberband filter');

  const chromePath = env.LUMEN_CHROME || '/usr/bin/google-chrome';
  const chromeOk = fs.existsSync(chromePath);
  const chromeVer = chromeOk ? firstLine(chromePath, ['--version']) : '';
  add('chrome', chromeOk, true, chromeVer || `${chromePath} not found (set LUMEN_CHROME)`);
  // Version alone does not prove Chrome can start headless in this sandbox.
  let chromeLaunch = '';
  if (chromeOk) chromeLaunch = firstLine(chromePath, ['--headless', '--no-sandbox', '--disable-gpu', '--dump-dom', 'about:blank'], 20000);
  add('chrome headless launch (optional)', /<html/i.test(chromeLaunch), false,
    /<html/i.test(chromeLaunch) ? 'headless page probe ok' : 'could not launch headless Chrome (render worker may fail)');

  const toolsDir = env.LUMEN_TOOLS_DIR || path.join(root, '.tools');
  const py314 = path.join(toolsDir, 'py314', 'bin', 'python');
  const piper = fs.existsSync(py314)
    ? pyProbe(py314, "import piper_tts; print('piper-tts', getattr(piper_tts, '__version__', 'installed'))")
    : { ok: false, detail: 'venv not found' };
  const voicesDir = path.join(toolsDir, 'voices');
  let piperVoices = [];
  try { piperVoices = fs.readdirSync(path.join(voicesDir, 'piper')).filter((f) => f.endsWith('.onnx')); } catch { /* optional */ }
  add('piper TTS (optional)', piper.ok, false, `${piper.detail}; ${piperVoices.length} voice(s): ${piperVoices.map((f) => f.replace(/\.onnx$/, '')).join(', ') || 'none'}`);

  const py310 = path.join(toolsDir, 'py310', 'bin', 'python');
  const neural = fs.existsSync(py310)
    ? pyProbe(py310, "import kokoro_onnx, faster_whisper; print('kokoro-onnx + faster-whisper ready')")
    : { ok: false, detail: 'venv not found' };
  const kokoroModel = fs.existsSync(path.join(voicesDir, 'kokoro', 'kokoro-v1.0.onnx')) && fs.existsSync(path.join(voicesDir, 'kokoro', 'voices-v1.0.bin'));
  add('kokoro + ASR QA (optional)', neural.ok && kokoroModel, false, `${neural.detail}${kokoroModel ? '; kokoro model files present' : '; model files missing'}`);

  let families = '';
  try {
    const r = spawnSync('fc-list', [':', 'family'], { encoding: 'utf8', timeout: 10000 });
    families = String(r.stdout || '').toLowerCase();
  } catch { /* optional */ }
  const hasLato = families.includes('lato');
  const hasC059 = families.includes('c059');
  add('fonts Lato + C059 (optional)', hasLato && hasC059, false, `Lato ${hasLato ? 'ok' : 'missing'}, C059 ${hasC059 ? 'ok' : 'missing'} (C059 only needed for legacy the_last_light parity)`);

  let disk = '';
  try {
    const st = fs.statfsSync(root);
    disk = `${(Number(st.bavail) * Number(st.bsize) / 1e9).toFixed(1)} GB free at ${root}`;
  } catch { disk = 'unknown'; }
  add('disk', true, false, disk);

  return { ok: checks.filter((c) => c.required).every((c) => c.ok), checks };
}

export { SLUG_RE };
