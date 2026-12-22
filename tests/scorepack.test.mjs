// Tests for the built-in adaptive anime score preset and `preset:` resolution.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runPy(code) {
  const r = spawnSync('python3', ['-c', code], { cwd: ROOT, encoding: 'utf8', timeout: 90000 });
  assert.equal(r.status, 0, `python failed:\nSTDOUT: ${r.stdout}\nSTDERR: ${r.stderr}`);
  const line = r.stdout.trim().split('\n').filter(Boolean).at(-1);
  return JSON.parse(line);
}

test('preset:anime resolves, adapts to scenes, is deterministic and finite', () => {
  const res = runPy(`
import json
import numpy as np
from lumen.audio.scorepack import resolve_score_pack, call_score_pack

fn, cfg = resolve_score_pack({'pack': 'preset:anime', 'config': {'tempo': 88, 'key': 'C', 'intensity': 0.9}}, '/nonexistent')
assert callable(fn)
tl = {'duration': 2.0, 'scenes': [{'start': 0.0, 'end': 1.0}, {'start': 1.0, 'end': 2.0}]}
tr = call_score_pack(fn, tl, cfg)
tr2 = call_score_pack(fn, tl, cfg)
tr3 = call_score_pack(fn, 1.5, {})
tr4 = call_score_pack(fn, {'duration': 1.2, 'scenes': []}, {})
out = {
  'cfg': cfg,
  'shape': list(tr.buf.shape),
  'dtype': str(tr.buf.dtype),
  'finite': bool(np.isfinite(tr.buf).all()),
  'non_silent': bool(np.max(np.abs(tr.buf)) > 0.01),
  'deterministic': bool(np.array_equal(tr.buf, tr2.buf)),
  'numeric_shape': list(tr3.buf.shape),
  'numeric_finite': bool(np.isfinite(tr3.buf).all()),
  'fallback_shape': list(tr4.buf.shape),
  'fallback_finite': bool(np.isfinite(tr4.buf).all()),
}
print(json.dumps(out))
`);
  assert.deepEqual(res.cfg, { tempo: 88, key: 'C', intensity: 0.9 });
  assert.deepEqual(res.shape, [2, 96000]);
  assert.equal(res.dtype, 'float64');
  assert.equal(res.finite, true);
  assert.equal(res.non_silent, true);
  assert.equal(res.deterministic, true);
  assert.deepEqual(res.numeric_shape, [2, 72000]);
  assert.equal(res.numeric_finite, true);
  assert.deepEqual(res.fallback_shape, [2, 57600]);
  assert.equal(res.fallback_finite, true);
});

test('preset:anime and scorepack report clear errors for bad inputs', () => {
  const res = runPy(`
import json
from lumen.audio.scorepack import resolve_score_pack, call_score_pack

fn, cfg = resolve_score_pack({'pack': 'preset:anime', 'config': {}}, '/nonexistent')
errs = {}
for name, sc in [('unknown', {'pack': 'preset:nope'}), ('missing', {'pack': 'missing_score.py'})]:
    try:
        resolve_score_pack(sc, '/tmp')
        errs[name] = None
    except Exception as e:
        errs[name] = type(e).__name__ + ': ' + str(e)
for name, bad in [('tempo', {'tempo': 200}), ('key', {'key': 'H'}), ('intensity', {'intensity': 'loud'})]:
    try:
        fn({'duration': 0.4, 'scenes': []}, bad)
        errs[name] = None
    except Exception as e:
        errs[name] = type(e).__name__ + ': ' + str(e)
# numeric intensity is clamped, not rejected
tr = call_score_pack(fn, {'duration': 0.4, 'scenes': []}, {'intensity': 9})
errs['clamped_finite'] = bool(__import__('numpy').isfinite(tr.buf).all())
# project-local pack and no-score branches still resolve
sig_fn, _ = resolve_score_pack({'pack': 'score.py'}, 'projects/signal')
none_fn, opts = resolve_score_pack(None, '/tmp')
errs['signal_pack_callable'] = callable(sig_fn)
errs['none_pack'] = none_fn is None and opts == {}
# path traversal-ish unknown preset is rejected before touching the filesystem
try:
    resolve_score_pack({'pack': 'preset:../anime'}, '/tmp')
    errs['traversal'] = None
except Exception as e:
    errs['traversal'] = type(e).__name__ + ': ' + str(e)
print(json.dumps(errs))
`);
  assert.match(res.unknown || '', /ValueError: unknown score preset "nope" \(built-in: anime\)/);
  assert.match(res.missing || '', /FileNotFoundError: score pack not found/);
  assert.match(res.tempo || '', /ValueError: anime score preset: tempo must be 48\.\.140 bpm/);
  assert.match(res.key || '', /ValueError: anime score preset: unknown key 'H'/);
  assert.match(res.intensity || '', /ValueError: anime score preset: intensity must be a number/);
  assert.equal(res.clamped_finite, true);
  assert.equal(res.signal_pack_callable, true);
  assert.equal(res.none_pack, true);
  assert.match(res.traversal || '', /ValueError: unknown score preset/);
});
