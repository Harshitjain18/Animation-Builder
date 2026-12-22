#!/usr/bin/env python3
"""Experiment: is the audio pipeline reproducible?

Rebuilds ALL voices (Flite + DSP) and the full soundtrack three times:
  A. fresh, no stem cache (float64 stems straight from synthesis)
  B. from stem cache (cache_*.npy are stored as float32, then cast back to float64)
  C. from stem cache a second time
and compares SHA-256 of every WAV/JSON artifact, plus sample-level LSB differences
for the 24-bit premaster and master WAVs. Output: out/experiments/audio_determinism.json
usage: python3 experiments/exp_audio_determinism.py
"""
import glob
import hashlib
import json
import os
import shutil
import subprocess
import time
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
AUDIO = os.path.join(ROOT, 'out', 'audio')
OUT = os.path.join(ROOT, 'out', 'experiments')
TMP = os.path.join(OUT, '_audio_runs')


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def snapshot():
    files = sorted(
        glob.glob(os.path.join(AUDIO, 'voice', '*.wav'))
        + glob.glob(os.path.join(AUDIO, 'stems', '*.wav'))
        + [os.path.join(AUDIO, n) for n in (
            'voice_manifest.json', 'the_last_light_master.wav', 'premaster.wav',
            'audio_report.json', 'waveform.json', 'loudness_curve.json', 'sfx_schedule.json')]
    )
    return {os.path.relpath(p, AUDIO): sha(p) for p in files if os.path.exists(p)}


def run(cmd):
    t0 = time.time()
    p = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd)} failed:\n{p.stdout[-2000:]}")
    return round(time.time() - t0, 1)


def rd_wav(name):
    p = os.path.join(AUDIO, name)
    with wave.open(p, 'rb') as w:
        ch, sw, raw = w.getnchannels(), w.getsampwidth(), w.readframes(w.getnframes())
    if sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        iv = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        iv = np.where(iv >= 1 << 23, iv - (1 << 24), iv)
    elif sw == 2:
        iv = np.frombuffer(raw, dtype='<i2').astype(np.int32)
    else:
        raise ValueError(sw)
    return iv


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


def compare(a, b):
    rows = []
    for name in sorted(set(a) | set(b)):
        rows.append({
            'file': name,
            'identical': a.get(name) == b.get(name),
            'sha256_a': (a.get(name) or '')[:16],
            'sha256_b': (b.get(name) or '')[:16],
        })
    return rows


def strip_timing(obj):
    """Remove wall-clock timing fields before comparing JSON payloads."""
    if isinstance(obj, dict):
        return {k: strip_timing(v) for k, v in obj.items() if k not in ('build_seconds', 'gen_s', 'timestamp')}
    if isinstance(obj, list):
        return [strip_timing(v) for v in obj]
    return obj


def json_semantically_equal(name_a, name_b):
    if name_a not in ('audio_report.json', 'sfx_schedule.json'):
        return None
    try:
        a = json.load(open(os.path.join(TMP, 'A', name_a)))
        b = json.load(open(os.path.join(TMP, 'B', name_a)))
        return strip_timing(a) == strip_timing(b)
    except Exception:
        return None


def main():
    shutil.rmtree(TMP, ignore_errors=True)
    initial = snapshot()
    timings = {}

    timings['voices'] = run(['python3', 'src/audio/build_voice.py', 'out/timeline.base.json', 'out'])
    timings['fresh_no_cache'] = run(['python3', 'src/audio/build_audio.py'])
    snapA = snapshot()
    os.makedirs(os.path.join(TMP, 'A'))
    for n in ('the_last_light_master.wav', 'premaster.wav'):
        shutil.copy2(os.path.join(AUDIO, n), os.path.join(TMP, 'A', n))
    for n in ('audio_report.json', 'sfx_schedule.json'):
        shutil.copy2(os.path.join(AUDIO, n), os.path.join(TMP, 'A', n))
    wavA = {n: rd_wav(n) for n in ('the_last_light_master.wav', 'premaster.wav', 'stems/voice.wav')}

    timings['cached_1'] = run(['python3', 'src/audio/build_audio.py', '--use-cache'])
    snapB = snapshot()
    os.makedirs(os.path.join(TMP, 'B'))
    for n in ('audio_report.json', 'sfx_schedule.json'):
        shutil.copy2(os.path.join(AUDIO, n), os.path.join(TMP, 'B', n))
    wavB = {n: rd_wav(n) for n in ('the_last_light_master.wav', 'premaster.wav', 'stems/voice.wav')}

    timings['cached_2'] = run(['python3', 'src/audio/build_audio.py', '--use-cache'])
    snapC = snapshot()

    rows_ab = compare(snapA, snapB)
    rows_bc = compare(snapB, snapC)
    rows_init_a = compare({k: v for k, v in initial.items() if k.startswith('voice/')}, {k: v for k, v in snapA.items() if k.startswith('voice/')})

    sample_diffs = {n: lsb_diff(wavA[n], wavB[n]) for n in wavA}
    json_diffs_ab = [r['file'] for r in rows_ab if not r['identical']]
    timing_only = {f: json_semantically_equal(f, f) for f in json_diffs_ab if f.endswith('.json')}

    wav_names = [r['file'] for r in rows_ab if r['file'].endswith('.wav')]
    result = {
        'generatedBy': 'experiments/exp_audio_determinism.py',
        'note': 'Three rebuilds: A = fresh without stem cache (float64 stems), B = from cache (cache_*.npy stored as float32), '
                'C = from cache again. Voices + raw stems are byte-identical everywhere. The cached path reloads float32-quantised '
                'stems, which shifts mix/duck/master WAVs by +/-1 LSB at 24-bit vs the fresh path; B and C are byte-identical. '
                'Not a cross-version guarantee.',
        'rebuild_seconds': timings,
        'fresh_vs_cached': {
            'identical_files': sum(1 for r in rows_ab if r['identical']),
            'compared_files': len(rows_ab),
            'wavs_identical': sum(1 for r in rows_ab if r['file'].endswith('.wav') and r['identical']),
            'wavs_total': len(wav_names),
            'non_identical_wavs': [r['file'] for r in rows_ab if r['file'].endswith('.wav') and not r['identical']],
            'non_identical_json': json_diffs_ab,
            'json_differences_timing_only': timing_only,
            'sample_level_diffs': sample_diffs,
        },
        'cached_1_vs_cached_2': {
            'identical_files': sum(1 for r in rows_bc if r['identical']),
            'compared_files': len(rows_bc),
            'non_identical_json': [r['file'] for r in rows_bc if not r['identical']],
        },
        'initial_vs_fresh_voices': {
            'identical_voice_wavs': sum(1 for r in rows_init_a if r['identical']),
            'total_voice_wavs': len(rows_init_a),
        },
        'master_sha256_fresh': snapA.get('the_last_light_master.wav', ''),
        'master_sha256_cached': snapC.get('the_last_light_master.wav', ''),
        'rows_fresh_vs_cached': rows_ab,
        'rows_cached_1_vs_cached_2': rows_bc,
    }
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'audio_determinism.json'), 'w') as fh:
        json.dump(result, fh, indent=1)
    shutil.rmtree(TMP, ignore_errors=True)
    print('timings', timings)
    print('fresh vs cached:', result['fresh_vs_cached']['wavs_identical'], '/', result['fresh_vs_cached']['wavs_total'], 'WAVs identical; json diffs:', json_diffs_ab, timing_only)
    for n, d in sample_diffs.items():
        print(' ', n, 'differing samples', d.get('samples_differing'), 'max lsb', d.get('max_abs_lsb'))
    print('cached1 vs cached2 identical files:', result['cached_1_vs_cached_2']['identical_files'], '/', result['cached_1_vs_cached_2']['compared_files'], result['cached_1_vs_cached_2']['non_identical_json'])
    print('voices initial vs fresh identical:', result['initial_vs_fresh_voices'])
    print('master fresh', result['master_sha256_fresh'][:16], 'cached', result['master_sha256_cached'][:16])


if __name__ == '__main__':
    main()
