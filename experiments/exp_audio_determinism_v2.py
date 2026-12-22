#!/usr/bin/env python3
"""Experiment: is the Lumen v2 audio pipeline deterministic across fresh and cached stems?

Rebuilds the Signal soundtrack three times in scratch copies of its built voice stems:
  A. fresh stems, no cache (--no --use-cache; stems are written as float64 cache_*.npy)
  B. from the float64 stem cache (--use-cache)
  C. from the float64 stem cache again (--use-cache)
and compares SHA-256 of every WAV/JSON/NPY artifact under audio/, plus sample-level LSB
differences for the 24-bit premaster, master and voice stem. JSON files are compared
semantically after stripping timing fields (build_seconds, gen_s, timestamp).
Output: out/experiments/audio_determinism_v2.json
usage: python3 experiments/exp_audio_determinism_v2.py
"""
import hashlib
import json
import os
import shutil
import subprocess
import time
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PROJECT = 'signal'
SRC = os.path.join(ROOT, 'out', PROJECT)
OUT = os.path.join(ROOT, 'out', 'experiments')
TMP = os.path.join(OUT, '_audio_v2_runs')


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def snapshot(run_dir):
    audio = os.path.join(run_dir, 'audio')
    files = []
    for base, _dirs, names in os.walk(audio):
        for n in names:
            files.append(os.path.relpath(os.path.join(base, n), audio))
    return {rel: sha(os.path.join(audio, rel)) for rel in sorted(files)}


def prepare(run_dir):
    os.makedirs(os.path.join(run_dir, 'audio'), exist_ok=True)
    shutil.copy2(os.path.join(SRC, 'timeline.base.json'), os.path.join(run_dir, 'timeline.base.json'))
    for n in ('voice_manifest.json', 'voice_meta.json', 'voice_cache.json'):
        p = os.path.join(SRC, 'audio', n)
        if os.path.exists(p):
            shutil.copy2(p, os.path.join(run_dir, 'audio', n))
    shutil.copytree(os.path.join(SRC, 'audio', 'voice'), os.path.join(run_dir, 'audio', 'voice'))


def run_build(run_dir, use_cache):
    cmd = ['node', os.path.join(ROOT, 'bin', 'lumen'), 'audio', PROJECT, '--out', run_dir]
    if use_cache:
        cmd.append('--use-cache')
    t0 = time.time()
    p = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    secs = round(time.time() - t0, 2)
    if p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd)} failed:\n{p.stdout[-2500:]}")
    return secs, p.stdout


def rd_wav(path):
    with wave.open(path, 'rb') as w:
        nch, sw, raw = w.getnchannels(), w.getsampwidth(), w.readframes(w.getnframes())
        rate = w.getframerate()
    if sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        iv = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        iv = np.where(iv >= 1 << 23, iv - (1 << 24), iv)
    elif sw == 2:
        iv = np.frombuffer(raw, dtype='<i2').astype(np.int32)
    else:
        raise ValueError(f'unexpected sample width {sw} in {path}')
    return iv, {'channels': nch, 'sample_width_bytes': sw, 'sample_rate': rate, 'frames': len(iv)}


def lsb_diff(a, b):
    if a.shape != b.shape:
        return {'same_shape': False, 'shape_a': list(a.shape), 'shape_b': list(b.shape)}
    d = np.abs(a.astype(np.int64) - b.astype(np.int64))
    vals, counts = np.unique(d, return_counts=True)
    return {
        'samples_total': int(d.size),
        'samples_differing': int((d > 0).sum()),
        'fraction_differing': round(float((d > 0).mean()), 5),
        'max_abs_lsb': int(d.max()),
        'rms_lsb': round(float(np.sqrt(np.mean(d.astype(np.float64) ** 2))), 4),
        'lsb_histogram_nonzero': {str(int(v)): int(c) for v, c in zip(vals, counts) if v > 0},
    }


def strip_timing(obj):
    if isinstance(obj, dict):
        return {k: strip_timing(v) for k, v in obj.items() if k not in ('build_seconds', 'gen_s', 'timestamp')}
    if isinstance(obj, list):
        return [strip_timing(v) for v in obj]
    return obj


def compare(a, b, dir_a, dir_b):
    rows = []
    for name in sorted(set(a) | set(b)):
        same_bytes = a.get(name) == b.get(name)
        row = {
            'file': name,
            'identical_bytes': same_bytes,
            'sha256_a': (a.get(name) or '')[:16],
            'sha256_b': (b.get(name) or '')[:16],
        }
        if not same_bytes and name.endswith('.json'):
            pa, pb = os.path.join(dir_a, 'audio', name), os.path.join(dir_b, 'audio', name)
            if os.path.exists(pa) and os.path.exists(pb):
                row['json_semantically_equal_ignoring_timing'] = (
                    strip_timing(json.load(open(pa))) == strip_timing(json.load(open(pb)))
                )
        rows.append(row)
    return rows


def summarize(rows, names):
    return {
        'identical_files': sum(1 for r in rows if r['identical_bytes']),
        'compared_files': len(rows),
        'wavs_identical': sum(1 for r in rows if r['file'].endswith('.wav') and r['identical_bytes']),
        'wavs_total': sum(1 for r in rows if r['file'].endswith('.wav')),
        'npy_identical': sum(1 for r in rows if r['file'].endswith('.npy') and r['identical_bytes']),
        'npy_total': sum(1 for r in rows if r['file'].endswith('.npy')),
        'non_identical_files': [r['file'] for r in rows if not r['identical_bytes']],
        'non_identical_json_semantically_equal': {
            r['file']: r.get('json_semantically_equal_ignoring_timing')
            for r in rows if not r['identical_bytes'] and r['file'].endswith('.json')
        },
        'compared': names,
    }


def main():
    shutil.rmtree(TMP, ignore_errors=True)
    dirs = {k: os.path.join(TMP, k) for k in ('A', 'B', 'C')}
    for d in dirs.values():
        prepare(d)
    timings = {}
    logs = {}
    timings['fresh_no_cache'], logs['A'] = run_build(dirs['A'], use_cache=False)
    snapA = snapshot(dirs['A'])
    timings['cached_1'], logs['B'] = run_build(dirs['B'], use_cache=True)
    snapB = snapshot(dirs['B'])
    timings['cached_2'], logs['C'] = run_build(dirs['C'], use_cache=True)
    snapC = snapshot(dirs['C'])

    rows_ab = compare(snapA, snapB, dirs['A'], dirs['B'])
    rows_bc = compare(snapB, snapC, dirs['B'], dirs['C'])
    wavs = {}
    for name in ('premaster.wav', f'{PROJECT}_master.wav', 'stems/voice.wav'):
        a, info_a = rd_wav(os.path.join(dirs['A'], 'audio', name))
        b, _ = rd_wav(os.path.join(dirs['B'], 'audio', name))
        c, _ = rd_wav(os.path.join(dirs['C'], 'audio', name))
        wavs[name] = {
            'info': info_a,
            'fresh_vs_cached': lsb_diff(a, b),
            'cached_1_vs_cached_2': lsb_diff(b, c),
        }
    published_master = os.path.join(SRC, 'audio', f'{PROJECT}_master.wav')
    published_sha = sha(published_master) if os.path.exists(published_master) else None
    npy_dtypes = {}
    stems = os.path.join(dirs['B'], 'audio', 'stems')
    for n in sorted(os.listdir(stems)):
        if n.startswith('cache_') and n.endswith('.npy'):
            arr = np.load(os.path.join(stems, n))
            npy_dtypes[n] = {'dtype': str(arr.dtype), 'shape': list(arr.shape)}

    result = {
        'generatedBy': 'experiments/exp_audio_determinism_v2.py',
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'note': 'Lumen v2 soundtrack builder on Signal (30.5 s). Voices copied from out/signal/audio (built by '
                'the v2 voice stage); A = fresh stems, no stem cache; B = --use-cache; C = --use-cache again. '
                'Stem caches are float64 .npy files. JSON equality ignores timing fields (build_seconds, gen_s, '
                'timestamp). Inputs and voice stems are byte-identical across runs by construction.',
        'project': PROJECT,
        'timeline': os.path.join(SRC, 'timeline.base.json'),
        'run_dir': TMP,
        'timings_seconds': timings,
        'log_tail': {k: v.strip().split('\n')[-4:] for k, v in logs.items()},
        'fresh_vs_cached': summarize(rows_ab, None),
        'cached_1_vs_cached_2': summarize(rows_bc, None),
        'sample_level_diffs': wavs,
        'stem_cache_dtypes': npy_dtypes,
        'master_sha256_fresh': snapA.get(f'{PROJECT}_master.wav', ''),
        'master_sha256_cached': snapB.get(f'{PROJECT}_master.wav', ''),
        'published_master_sha256': published_sha,
        'fresh_matches_published_master': published_sha == snapA.get(f'{PROJECT}_master.wav', ''),
        'rows_fresh_vs_cached': rows_ab,
        'rows_cached_1_vs_cached_2': rows_bc,
    }
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'audio_determinism_v2.json'), 'w') as fh:
        json.dump(result, fh, indent=1)
    shutil.rmtree(TMP, ignore_errors=True)
    print('timings', timings)
    print('fresh vs cached: identical bytes', result['fresh_vs_cached']['identical_files'], '/',
          result['fresh_vs_cached']['compared_files'], 'wavs', result['fresh_vs_cached']['wavs_identical'], '/',
          result['fresh_vs_cached']['wavs_total'], 'non-identical', result['fresh_vs_cached']['non_identical_files'],
          result['fresh_vs_cached']['non_identical_json_semantically_equal'])
    print('cached1 vs cached2: identical bytes', result['cached_1_vs_cached_2']['identical_files'], '/',
          result['cached_1_vs_cached_2']['compared_files'], 'non-identical',
          result['cached_1_vs_cached_2']['non_identical_files'])
    for n, d in wavs.items():
        print(' ', n, 'fresh-vs-cached differing samples', d['fresh_vs_cached'].get('samples_differing'),
              'max lsb', d['fresh_vs_cached'].get('max_abs_lsb'),
              '| cached-vs-cached differing', d['cached_1_vs_cached_2'].get('samples_differing'))
    print('master fresh', result['master_sha256_fresh'][:16], 'published match', result['fresh_matches_published_master'])


if __name__ == '__main__':
    main()
