import test from 'node:test';
import assert from 'node:assert/strict';
import { auditAnimePack, auditSources, buildReport } from '../tools/audit.js';

test('anime pack passes modularity, purity, import and cycle audit', () => {
  const report = auditAnimePack();
  assert.equal(report.ok, true, JSON.stringify(report.violations));
  assert.ok(report.files >= 50, `expected split pack modules, got ${report.files}`);
  assert.ok(report.maxFile.lines <= 220, `largest ${report.maxFile.file} is ${report.maxFile.lines} lines`);
  assert.deepEqual(report.violations, []);
});

test('audit flags oversized, impure, bad-import and cyclic modules', () => {
  const sources = {
    'lumen/packs/anime/x/a.js': [
      "import fs from 'node:fs';",
      "import { y, z, nope } from './b.js';",
      'class Bad {}',
      'let count = 0;',
      'export function a() { return Math.random() + console.log(Date.now(), count); }',
    ].join('\n') + '\n',
    'lumen/packs/anime/x/b.js': "import { a } from './a.js';\nexport function y() { return a; }\nexport const z = 1;\n",
  };
  const report = auditSources(sources, { maxLines: 4 });
  assert.equal(report.ok, false);
  const rules = new Set(report.violations.map((v) => v.rule));
  for (const rule of ['size', 'purity', 'imports', 'cycles']) assert.ok(rules.has(rule), `missing ${rule} violation`);
  const messages = report.violations.map((v) => v.message).join('\n');
  assert.match(messages, /unused import "z"/);
  assert.match(messages, /"nope" not exported by \.\/b\.js/);
  assert.match(messages, /non-relative\/Node import "node:fs"/);
  assert.match(messages, /class declarations forbidden/);
  assert.match(messages, /nondeterministic clock\/random/);
  assert.match(messages, /import cycle:/);
});

test('buildReport exposes a stable deterministic evidence shape', () => {
  const a = buildReport();
  const b = buildReport();
  assert.deepEqual(a, b);
  assert.equal(a.generatedBy, 'tools/audit.js');
  assert.equal(a.thresholds.maxPackLines, 220);
  assert.equal(typeof a.pack.files, 'number');
  assert.equal(typeof a.pack.lines, 'number');
  assert.ok(Array.isArray(a.repoAdvisory.largeFiles));
  assert.equal(a.ok, true);
});
