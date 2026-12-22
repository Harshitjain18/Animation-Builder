// Content fingerprints + build manifest for stage-level incremental builds.
//
// A fingerprint is a SHA-256 over a declarative spec:
//   { strings: [...], json: [...], files: [...], trees: [...] }
// File entries may be strings or { path, content?: bool }. Files <= 8 MB are hashed by
// content; larger files (e.g. ONNX voice models) use a size+mtime stamp unless
// content: true is passed. Trees walk files in sorted order, skipping VCS / dependency /
// bytecode directories.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv', '.pytest_cache', '.mypy_cache']);
const SKIP_EXT = new Set(['.pyc', '.pyo']);
const FULL_HASH_LIMIT = 8 * 1024 * 1024;
const OUTPUT_HASH_LIMIT = 4 * 1024 * 1024;

export function sha256(data, len) {
  const h = crypto.createHash('sha256');
  h.update(data);
  return len ? h.digest('hex').slice(0, len) : h.digest('hex');
}

export function sha256File(file, len) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.allocUnsafe(1 << 20);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  const d = h.digest('hex');
  return len ? d.slice(0, len) : d;
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

function resolveMaybe(root, p) {
  return path.isAbsolute(p) ? p : path.resolve(root, p);
}

function digestFile(file, opts = {}) {
  if (!fs.existsSync(file)) return 'missing';
  const st = fs.statSync(file);
  if (!st.isFile()) return 'not-a-file';
  const full = opts.content === true || (opts.content !== false && st.size <= FULL_HASH_LIMIT);
  if (full) return 'sha256:' + sha256File(file);
  return `stamp:${st.size}:${Math.round(st.mtimeMs)}`;
}

function walkTree(dir, relBase = '') {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const ent of entries) {
    const abs = path.join(dir, ent.name);
    const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      out.push(...walkTree(abs, rel));
    } else if (ent.isFile()) {
      if (SKIP_EXT.has(path.extname(ent.name))) continue;
      out.push({ rel, file: abs });
    } else if (ent.isSymbolicLink()) {
      let target = '';
      try { target = fs.readlinkSync(abs); } catch { /* ignore */ }
      out.push({ rel, link: target });
    }
  }
  return out;
}

export function hashTree(dir, opts = {}) {
  const entries = walkTree(dir);
  const parts = [];
  for (const e of entries) {
    if (e.link !== undefined) parts.push(`${e.rel}\0link:${e.link}`);
    else parts.push(`${e.rel}\0${digestFile(e.file, opts)}`);
  }
  return sha256(parts.join('\n'));
}

export function fingerprintOf(spec = {}, root = REPO_ROOT) {
  spec = spec || {};
  const parts = [];
  const strings = spec.strings === undefined ? [] : Array.isArray(spec.strings) ? spec.strings : [spec.strings];
  for (const s of strings) parts.push(['s', String(s)]);
  const jsons = spec.json === undefined ? [] : Array.isArray(spec.json) ? spec.json : [spec.json];
  for (const j of jsons) parts.push(['j', stableStringify(j)]);
  for (const f of spec.files || []) {
    const item = typeof f === 'string' ? { path: f } : f;
    const abs = resolveMaybe(root, item.path);
    const label = item.label || (path.isAbsolute(item.path) ? item.path : item.path.split(path.sep).join('/'));
    parts.push(['f', label, digestFile(abs, item)]);
  }
  for (const t of spec.trees || []) {
    const item = typeof t === 'string' ? { path: t } : t;
    const abs = resolveMaybe(root, item.path);
    const label = item.label || item.path;
    if (!fs.existsSync(abs)) parts.push(['t', label, 'missing']);
    else if (fs.statSync(abs).isFile()) parts.push(['t', label, digestFile(abs, item)]);
    else parts.push(['t', label, hashTree(abs, item)]);
  }
  return sha256(stableStringify(parts));
}

// ------------------------------------------------------------------ build manifest
export const BUILD_MANIFEST_VERSION = 1;

export function loadBuildManifest(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (m && m.version === BUILD_MANIFEST_VERSION && m.stages) return m;
  } catch { /* fresh */ }
  return { version: BUILD_MANIFEST_VERSION, stages: {} };
}

export function saveBuildManifest(file, manifest) {
  manifest.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(manifest, null, 1));
}

function outputEntry(absPath, outDir) {
  const st = fs.existsSync(absPath) ? fs.statSync(absPath) : null;
  const rel = path.relative(outDir, absPath);
  const displayed = rel.startsWith('..') ? absPath : rel.split(path.sep).join('/');
  const entry = { path: displayed, bytes: st ? st.size : -1, exists: !!st };
  if (st && st.isFile() && st.size <= OUTPUT_HASH_LIMIT) entry.sha256 = sha256File(absPath, 16);
  return entry;
}

export function recordOutputs(outDir, absPaths) {
  return absPaths.map((p) => outputEntry(path.resolve(p), outDir));
}

export function outputsValid(outDir, record) {
  if (!record || !Array.isArray(record.outputs) || record.outputs.length === 0) return false;
  for (const o of record.outputs) {
    if (!o.exists) return false;
    const abs = path.isAbsolute(o.path) ? o.path : path.resolve(outDir, o.path);
    if (!fs.existsSync(abs)) return false;
    const st = fs.statSync(abs);
    if (st.size !== o.bytes) return false;
  }
  return true;
}

export function stageFresh(manifest, stage, fingerprint, outDir) {
  const rec = manifest.stages && manifest.stages[stage];
  if (!rec) return false;
  if (rec.fingerprint !== fingerprint) return false;
  return outputsValid(outDir, rec);
}

export function recordStage(manifest, stage, fingerprint, outDir, absPaths, extra = {}) {
  const outputs = recordOutputs(outDir, absPaths);
  const bad = outputs.filter((o) => !o.exists);
  if (bad.length) throw new Error(`stage "${stage}" did not produce expected outputs: ${bad.map((b) => b.path).join(', ')}`);
  manifest.stages[stage] = {
    fingerprint,
    at: new Date().toISOString(),
    outputs,
    ...extra,
  };
  return manifest.stages[stage];
}
