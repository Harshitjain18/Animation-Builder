#!/usr/bin/env node
// Modularity and purity audit for the built-in anime pack (pure Node stdlib).
// Enforces small pure ESM modules: line ceiling, no classes/top-level mutable state,
// no clock/random/console/Node or browser globals, asset-free source, valid imports,
// no unused imports and no import cycles. Prints advisory large non-pack files too.
//
//   node tools/audit.js            human summary
//   node tools/audit.js --json     machine-readable report
//   node tools/audit.js --max-lines=220
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK = 'lumen/packs/anime';
const DEFAULT_MAX_LINES = 220;
const REPO_THRESHOLD = 400;

const lineCount = (src) => src.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n').length;
const toPosix = (p) => p.split(path.sep).join('/');
const dirnamePosix = (p) => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
const normalizePosix = (p) => {
  const out = [];
  for (const seg of p.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return out.join('/');
};
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

function parseExports(code) {
  const names = new Set();
  for (const m of code.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of code.matchAll(/^export\s*\{([^}]+)\}(?:\s*from\s*['"][^'"]+['"])?/gm)) {
    for (const part of m[1].split(',')) {
      const [orig, alias] = part.trim().split(/\s+as\s+/);
      if (orig) names.add((alias || orig).trim());
    }
  }
  if (/^export\s+default\b/m.test(code)) names.add('default');
  return names;
}

function parseModules(code) {
  const imports = [];
  for (const m of code.matchAll(/^import\s*(?:\{([^}]+)\}|([A-Za-z_$][\w$]*))\s*from\s*['"]([^'"]+)['"];?/gm)) {
    if (m[1]) {
      for (const part of m[1].split(',')) {
        const [orig, local] = part.trim().split(/\s+as\s+/);
        if (orig) imports.push({ spec: m[3], imported: orig.trim(), local: (local || orig).trim() });
      }
    } else if (m[2]) imports.push({ spec: m[3], imported: 'default', local: m[2] });
  }
  const reexports = [];
  for (const m of code.matchAll(/^export\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?/gm)) {
    for (const part of m[1].split(',')) {
      const [orig, alias] = part.trim().split(/\s+as\s+/);
      if (orig) reexports.push({ spec: m[2], imported: orig.trim(), exported: (alias || orig).trim() });
    }
  }
  const dynamic = /(?:^|[^\w$])import\s*\(/.test(code) || /\brequire\s*\(/.test(code);
  return { imports, reexports, dynamic };
}

function resolveTarget(fromFile, spec, keys, readFile) {
  if (!spec.startsWith('.')) return { external: true, target: null };
  const base = normalizePosix(dirnamePosix(fromFile) + '/' + spec);
  for (const cand of [base, base + '.js', base + '/index.js']) {
    if (keys.has(cand)) return { target: cand, src: null };
    if (readFile) {
      const src = readFile(cand);
      if (src != null) return { target: cand, src };
    }
  }
  return { missing: base };
}

const PURITY_RULES = [
  ['class declarations forbidden', /^\s*(?:export\s+)?class\s+[A-Za-z_$]/m],
  ['top-level let/var forbidden', /^(?:export\s+)?(?:let|var)\s+[A-Za-z_$]/m],
  ['nondeterministic clock/random', /\b(?:Math\.random\s*\(|Date(?:\.now)?\b|performance\.now\s*\()/],
  ['console output forbidden', /\bconsole\./],
  ['Node globals forbidden', /\b(?:process\.|Buffer\b|__dirname\b|__filename\b|globalThis\b)/],
  ['dynamic execution forbidden', /\b(?:eval\s*\(|new\s+Function\b)/],
  ['timers/network forbidden', /\b(?:setTimeout|setInterval|setImmediate|queueMicrotask|fetch)\s*\(/],
  ['browser state forbidden', /\b(?:window|document|localStorage|sessionStorage|navigator)\s*\./],
  ['asset/raster reference forbidden', /<image\b|<foreignObject\b|data:image|https?:\/\//],
];

/**
 * Audit an in-memory module map keyed by repo-relative path.
 * Returns { ok, files, lines, maxFile, violations, modules }.
 */
export function auditSources(sources, { maxLines = DEFAULT_MAX_LINES, readFile = null } = {}) {
  const keys = new Set(Object.keys(sources));
  const violations = [];
  const modules = [];
  const edgeMap = new Map();
  const add = (file, rule, message) => violations.push({ file, rule, message });

  for (const [file, raw] of Object.entries(sources)) {
    const lines = lineCount(raw);
    const code = stripComments(raw).replace(/\r\n/g, '\n');
    if (lines > maxLines) add(file, 'size', `${lines} lines exceeds ceiling ${maxLines}`);
    for (const [message, re] of PURITY_RULES) {
      if (re.test(code)) add(file, 'purity', message);
    }
    const { imports, reexports, dynamic } = parseModules(code);
    if (dynamic) add(file, 'imports', 'dynamic import()/require() forbidden');
    const edgeTargets = [];
    for (const item of imports) {
      if (item.spec.startsWith('node:') || !item.spec.startsWith('.')) {
        add(file, 'imports', `non-relative/Node import "${item.spec}"`);
        continue;
      }
      const resolved = resolveTarget(file, item.spec, keys, readFile);
      if (resolved.missing) { add(file, 'imports', `missing module "${item.spec}"`); continue; }
      const targetSrc = resolved.src ?? sources[resolved.target];
      const exportsOfTarget = parseExports(stripComments(targetSrc));
      if (!exportsOfTarget.has(item.imported)) add(file, 'imports', `"${item.imported}" not exported by ${item.spec}`);
      if (resolved.target) edgeTargets.push(resolved.target);
    }
    for (const item of reexports) {
      if (!item.spec.startsWith('.')) { add(file, 'imports', `non-relative re-export "${item.spec}"`); continue; }
      const resolved = resolveTarget(file, item.spec, keys, readFile);
      if (resolved.missing) { add(file, 'imports', `missing re-export target "${item.spec}"`); continue; }
      const targetSrc = resolved.src ?? sources[resolved.target];
      if (!parseExports(stripComments(targetSrc)).has(item.imported)) add(file, 'imports', `re-export "${item.imported}" missing in ${item.spec}`);
      if (resolved.target) edgeTargets.push(resolved.target);
    }
    const body = code.replace(/^import\s[^\n]*\n?/gm, '').replace(/^export\s*\{[^}]*\}\s*from\s*['"][^'"]+['"];?\n?/gm, '');
    for (const item of imports) {
      if (!new RegExp('\\b' + item.local.replace(/\$/g, '\\$') + '\\b').test(body)) {
        add(file, 'imports', `unused import "${item.local}"`);
      }
    }
    edgeMap.set(file, [...new Set(edgeTargets)]);
    modules.push({ file, lines, exports: [...parseExports(code)].sort(), imports: [...new Set(imports.map((i) => i.spec))] });
  }

  // cycle detection (DFS) within the audited module map
  const state = new Map();
  const stack = [];
  const visit = (file) => {
    if (state.get(file) === 2) return;
    if (state.get(file) === 1) {
      const start = stack.indexOf(file);
      add(file, 'cycles', 'import cycle: ' + [...stack.slice(start), file].join(' -> '));
      return;
    }
    state.set(file, 1);
    stack.push(file);
    for (const next of edgeMap.get(file) || []) visit(next);
    stack.pop();
    state.set(file, 2);
  };
  for (const file of Object.keys(sources).sort()) visit(file);

  modules.sort((a, b) => a.file.localeCompare(b.file));
  const maxFile = modules.reduce((m, x) => (!m || x.lines > m.lines ? x : m), null);
  return {
    ok: violations.length === 0,
    files: modules.length,
    lines: modules.reduce((n, m) => n + m.lines, 0),
    maxFile,
    violations,
    modules,
  };
}

function walkFiles(dir, filter, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name === 'node_modules' || e.name === '__pycache__' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, filter, acc);
    else if (filter(p)) acc.push(p);
  }
  return acc;
}

/** Audit the anime pack on disk. */
export function auditAnimePack({ maxLines = DEFAULT_MAX_LINES } = {}) {
  const packAbs = path.join(ROOT, PACK);
  const sources = {};
  for (const p of walkFiles(packAbs, (x) => x.endsWith('.js'))) {
    sources[toPosix(path.relative(ROOT, p))] = fs.readFileSync(p, 'utf8');
  }
  const readFile = (rel) => {
    const abs = path.join(ROOT, rel);
    return fs.existsSync(abs) && fs.statSync(abs).isFile() ? fs.readFileSync(abs, 'utf8') : null;
  };
  const result = auditSources(sources, { maxLines, readFile });
  return { ...result, scope: PACK + '/**/*.js', maxLines };
}

/** Advisory inventory of large non-pack source files (not enforced). */
export function scanRepoLarge(threshold = REPO_THRESHOLD) {
  const dirs = ['lumen', 'projects', 'tools', 'experiments', 'bin'];
  const out = [];
  for (const dir of dirs) {
    for (const p of walkFiles(path.join(ROOT, dir), (x) => /\.(?:js|mjs|py)$/.test(x))) {
      const rel = toPosix(path.relative(ROOT, p));
      if (rel.startsWith(PACK + '/')) continue;
      const lines = lineCount(fs.readFileSync(p, 'utf8'));
      if (lines > threshold) out.push({ file: rel, lines });
    }
  }
  return out.sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));
}

export function buildReport({ maxLines = DEFAULT_MAX_LINES } = {}) {
  const pack = auditAnimePack({ maxLines });
  const largeFiles = scanRepoLarge();
  return {
    generatedBy: 'tools/audit.js',
    scope: pack.scope,
    thresholds: { maxPackLines: maxLines, repoAdvisoryLines: REPO_THRESHOLD },
    pack: {
      files: pack.files,
      lines: pack.lines,
      maxFile: pack.maxFile,
      checks: {
        size: pack.violations.filter((v) => v.rule === 'size').length,
        purity: pack.violations.filter((v) => v.rule === 'purity').length,
        imports: pack.violations.filter((v) => v.rule === 'imports').length,
        cycles: pack.violations.filter((v) => v.rule === 'cycles').length,
      },
      violations: pack.violations,
    },
    repoAdvisory: {
      threshold: REPO_THRESHOLD,
      largeFiles,
      note: 'Enforced scope is lumen/packs/anime only. Non-pack files above the advisory threshold are evaluated separately; reference/frozen project art and one-off experiment scripts are intentionally left intact; lumen/creative/kit.js and lumen/cli.js are the next split candidates if they grow further.',
    },
    ok: pack.ok,
  };
}

export function formatReport(report) {
  const p = report.pack;
  const lines = [];
  lines.push(`pack audit: ${report.ok ? 'PASS' : 'FAIL'} — ${p.files} files, ${p.lines} lines, max ${p.maxFile.lines} (${p.maxFile.file}), ceiling ${report.thresholds.maxPackLines}`);
  lines.push(`checks: size=${p.checks.size} purity=${p.checks.purity} imports=${p.checks.imports} cycles=${p.checks.cycles}`);
  for (const v of p.violations) lines.push(`  ✗ ${v.file}: [${v.rule}] ${v.message}`);
  if (report.repoAdvisory.largeFiles.length) {
    lines.push(`repo advisory (>${report.repoAdvisory.threshold} lines, non-pack):`);
    for (const f of report.repoAdvisory.largeFiles) lines.push(`  · ${f.file} — ${f.lines} lines`);
  }
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  const maxArg = argv.find((a) => a.startsWith('--max-lines='));
  const maxLines = maxArg ? Number(maxArg.split('=')[1]) : DEFAULT_MAX_LINES;
  const report = buildReport({ maxLines });
  if (argv.includes('--json')) process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  else console.log(formatReport(report));
  process.exit(report.ok ? 0 : 1);
}
