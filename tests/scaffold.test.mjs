// Tests for the creative project scaffold (`lumen new`) and environment doctor (`lumen doctor`).
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { scaffoldProject, doctorReport, SLUG_RE } from '../lumen/creative/scaffold.js';
import { loadProject } from '../lumen/core/project.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('scaffoldProject writes a working creative project into a fresh directory', async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-scaffold-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dest = path.join(base, 'first_light');
  const res = scaffoldProject(dest, { slug: 'first_light', title: 'Hina\'s First Light' });
  assert.equal(res.slug, 'first_light');
  assert.equal(res.title, "Hina's First Light");
  assert.deepEqual(res.files, ['creative.mjs', 'project.mjs', 'README.md']);
  for (const f of res.files) {
    const text = fs.readFileSync(path.join(dest, f), 'utf8');
    assert.ok(!text.includes('__SLUG__') && !text.includes('__TITLE__'), `${f}: placeholders filled`);
    assert.ok(text.length > 50);
  }
  const readme = fs.readFileSync(path.join(dest, 'README.md'), 'utf8');
  assert.ok(readme.includes('# Hina\'s First Light'));
  assert.ok(readme.includes('lumen build first_light'));

  // project.mjs imports ../../lumen/creative/project.js, so it only resolves from projects/<slug>.
  // Validate the template by importing the generated creative.mjs and compiling it directly.
  const creative = (await import(pathToFileURL(path.join(dest, 'creative.mjs')).href)).default;
  assert.equal(creative.slug, 'first_light');
  assert.equal(creative.title, "Hina's First Light");
  const { normalizeCreativeKit } = await import('../lumen/creative/kit.js');
  const kit = normalizeCreativeKit(creative);
  assert.equal(kit.baseDuration, 13.6);
  assert.equal(kit.scenes.length, 2);
  assert.equal(kit.scenes.reduce((n, s) => n + s.shots.length, 0), 4);
  assert.equal(kit.checks.expect.cues, 3);

  // default title comes from the slug
  const dest2 = path.join(base, 'silent_harbor');
  const res2 = scaffoldProject(dest2, { slug: 'silent_harbor' });
  assert.equal(res2.title, 'Silent Harbor');
  const creative2 = (await import(pathToFileURL(path.join(dest2, 'creative.mjs')).href)).default;
  assert.equal(creative2.title, 'Silent Harbor');
});

test('scaffoldProject refuses invalid slugs and existing directories', (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-scaffold-bad-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const slug of ['', 'Bad', 'has space', '../escape', 'a/b']) {
    assert.throws(() => scaffoldProject(path.join(base, 'x'), { slug }), /invalid slug/);
  }
  assert.equal(SLUG_RE.test('ok-slug_2'), true);
  assert.equal(SLUG_RE.test('-nope'), false);
  const dir = path.join(base, 'taken');
  fs.mkdirSync(dir);
  assert.throws(() => scaffoldProject(dir, { slug: 'taken' }), /already exists/);
});

test('doctorReport has a stable shape and flags missing required/optional tools', () => {
  const report = doctorReport({ root: ROOT });
  assert.equal(typeof report.ok, 'boolean');
  assert.ok(Array.isArray(report.checks) && report.checks.length >= 9);
  const names = report.checks.map((c) => c.name);
  for (const needle of ['node', 'python', 'ffmpeg', 'ffprobe', 'chrome', 'piper', 'kokoro', 'fonts', 'disk']) {
    assert.ok(names.some((n) => n.includes(needle)), `doctor reports ${needle}`);
  }
  for (const c of report.checks) {
    assert.equal(typeof c.name, 'string');
    assert.equal(typeof c.ok, 'boolean');
    assert.equal(typeof c.required, 'boolean');
    assert.equal(typeof c.detail, 'string');
  }
  const required = report.checks.filter((c) => c.required);
  assert.deepEqual(required.map((c) => c.name), ['node', 'python (numpy + scipy)', 'ffmpeg', 'ffprobe', 'chrome']);
  assert.equal(report.ok, required.every((c) => c.ok));

  const broken = doctorReport({
    root: ROOT,
    env: { LUMEN_PYTHON: '/nonexistent/python', LUMEN_CHROME: '/nonexistent/chrome', LUMEN_TOOLS_DIR: path.join(os.tmpdir(), 'lumen-no-tools') },
  });
  assert.equal(broken.ok, false);
  const byName = Object.fromEntries(broken.checks.map((c) => [c.name, c]));
  assert.equal(byName['python (numpy + scipy)'].ok, false);
  assert.equal(byName.chrome.ok, false);
  assert.equal(byName['piper TTS (optional)'].ok, false);
  assert.equal(byName['kokoro + ASR QA (optional)'].ok, false);
  assert.equal(byName.node.ok, true);
});

test('demo project afterglow is discoverable through the normal project loader', async () => {
  const state = await loadProject('afterglow', {
    outDir: path.join(os.tmpdir(), 'lumen-test-afterglow-loader'),
    attachVoiceManifest: false,
  });
  assert.equal(state.project.slug, 'afterglow');
  assert.equal(state.project.creative.source, 'creative-kit');
  assert.equal(state.tl.scenes.length, 3);
});
