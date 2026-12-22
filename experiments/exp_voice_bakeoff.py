#!/usr/bin/env python3
"""Experiment: objective bake-off of open-source TTS providers for Lumen v2.

Question: the legacy film's voices are Flite (robotic, 1990s diphone/unit-selection).
Which open-source, CPU-only, local providers can replace them, and what do we actually
gain?  This script measures — without listening — the things that can be measured:

  * raw synthesis of one common 14-word narration line by every installed voice
    (Flite 5 built-ins, Piper 3 local VITS voices, Kokoro-82M 4 voices including the
    Signal operator's blend), two fresh takes per voice:
      - wall time and real-time factor (RTF) per invocation incl. model load,
      - peak RSS of the synthesis subprocess tree (/usr/bin/time -f %M),
      - byte/sample determinism between take A and take B,
      - signal metrics: duration, active speech, median F0 + IQR, spectral centroid,
        RMS/peak, clipping, words per minute,
  * Piper's deterministic mode (`noiseScale=0, noiseWScale=0`) vs its default stochastic
    mode, to show how the pipeline can pin a byte-identical take without a cache,
  * intelligibility via ASR (faster-whisper 1.2.1, base.en, int8, CPU): word error rate
    (WER) after lower-casing, punctuation/apostrophe stripping and number-to-words
    normalisation, for raw takes A and B and for every processed voice stem of both
    films (The Last Light: Flite + character chains; Signal: Kokoro/Piper + chains,
    including the 300–3100 Hz radio-band chain),
  * catalogue facts (voice counts, languages, licences, model files + SHA-256, runtime).

Run with the system `python3` (numpy + scipy). Provider subprocesses are dispatched by
the real pipeline (`lumen.audio.tts`), which invokes the pinned runtimes in `.tools/`.
Output: out/experiments/voice_bakeoff.json + raw wavs in out/experiments/voice_bakeoff/.
"""
import datetime
import hashlib
import json
import os
import platform
import re
import resource
import shutil
import subprocess
import sys
import tempfile
import time
import wave

import numpy as np
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

OUT = os.path.join(ROOT, 'out', 'experiments')
RAW_DIR = os.path.join(OUT, 'voice_bakeoff')
ASR_WORKER = os.path.join(ROOT, 'experiments', 'voice_bakeoff_asr.py')
TOOLS = os.path.join(ROOT, '.tools')
WHISPER_ROOT = os.path.join(TOOLS, 'voices', 'whisper')
RESULTS = os.path.join(OUT, 'voice_bakeoff.json')

TEXT = 'On the edge of the world, where storms never sleep, one lighthouse kept watch.'
WORDS = len(re.findall(r"[A-Za-z0-9']+", TEXT))
SR = 48000

# ------------------------------------------------------------------ voice cases
CASES = [
    # Flite (legacy default): built into ffmpeg, 5 English voices.
    {'id': 'flite-awb', 'provider': 'flite', 'voice': 'awb', 'label': 'Flite awb (Scottish male)', 'spec': {'provider': 'flite', 'voice': 'awb'}},
    {'id': 'flite-rms', 'provider': 'flite', 'voice': 'rms', 'label': 'Flite rms (US male, calm)', 'spec': {'provider': 'flite', 'voice': 'rms'}},
    {'id': 'flite-slt', 'provider': 'flite', 'voice': 'slt', 'label': 'Flite slt (US female, clear)', 'spec': {'provider': 'flite', 'voice': 'slt'}},
    {'id': 'flite-kal', 'provider': 'flite', 'voice': 'kal', 'label': 'Flite kal (US male, robotic)', 'spec': {'provider': 'flite', 'voice': 'kal'}},
    {'id': 'flite-kal16', 'provider': 'flite', 'voice': 'kal16', 'label': 'Flite kal16 (16 kHz)', 'spec': {'provider': 'flite', 'voice': 'kal16'}},
    # Piper VITS (local ONNX, 22.05 kHz): 3 installed voices.
    {'id': 'piper-ryan-high', 'provider': 'piper', 'voice': 'en_US-ryan-high', 'label': 'Piper en_US-ryan-high', 'spec': {'provider': 'piper', 'voice': 'en_US-ryan-high'}},
    {'id': 'piper-lessac-high', 'provider': 'piper', 'voice': 'en_US-lessac-high', 'label': 'Piper en_US-lessac-high', 'spec': {'provider': 'piper', 'voice': 'en_US-lessac-high'}},
    {'id': 'piper-libritts-r-medium', 'provider': 'piper', 'voice': 'en_US-libritts_r-medium', 'label': 'Piper en_US-libritts_r-medium', 'spec': {'provider': 'piper', 'voice': 'en_US-libritts_r-medium'}},
    # Kokoro-82M ONNX (Apache-2.0, 24 kHz): 3 singles + the Signal operator blend.
    {'id': 'kokoro-af_heart', 'provider': 'kokoro', 'voice': 'af_heart', 'label': 'Kokoro af_heart', 'spec': {'provider': 'kokoro', 'voice': 'af_heart'}},
    {'id': 'kokoro-am_michael', 'provider': 'kokoro', 'voice': 'am_michael', 'label': 'Kokoro am_michael', 'spec': {'provider': 'kokoro', 'voice': 'am_michael'}},
    {'id': 'kokoro-bm_george', 'provider': 'kokoro', 'voice': 'bm_george', 'label': 'Kokoro bm_george', 'spec': {'provider': 'kokoro', 'voice': 'bm_george'}},
    {'id': 'kokoro-blend-heart-emma', 'provider': 'kokoro', 'voice': 'af_heart:0.78,bf_emma:0.22', 'label': 'Kokoro blend af_heart:0.78,bf_emma:0.22 (Signal operator)', 'spec': {'provider': 'kokoro', 'voice': 'af_heart:0.78,bf_emma:0.22'}},
]

# Piper deterministic mode probe + a discrete "no-noise" variant of the same voice.
PINNED_SPEC = {'provider': 'piper', 'voice': 'en_US-lessac-high', 'noiseScale': 0.0, 'noiseWScale': 0.0}


# ------------------------------------------------------------------ wav + metrics
def read_wav(path):
    with wave.open(path, 'rb') as w:
        sr, ch, sw, n = w.getframerate(), w.getnchannels(), w.getsampwidth(), w.getnframes()
        raw = w.readframes(n)
    if sw == 2:
        x = np.frombuffer(raw, dtype='<i2').astype(np.float64) / 32768.0
    elif sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        iv = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        iv = np.where(iv >= 1 << 23, iv - (1 << 24), iv)
        x = iv.astype(np.float64) / 8388608.0
    else:
        raise ValueError(f'unsupported sample width {sw} in {path}')
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    return x, sr


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def active_bounds(x, sr, thr_db=-38.0):
    win = max(1, int(sr * 0.02))
    env = np.sqrt(np.convolve(x ** 2, np.ones(win) / win, mode='same') + 1e-20)
    db = 20 * np.log10(env / (env.max() + 1e-12) + 1e-12)
    idx = np.where(db > thr_db)[0]
    if not len(idx):
        return 0.0, len(x) / sr
    return idx[0] / sr, (idx[-1] + 1) / sr


def f0_track(x, sr, fmin=60.0, fmax=400.0):
    """Autocorrelation F0 on 40 ms frames, 20 ms hop, at 16 kHz. Returns (median, iqr, voiced_frac)."""
    y = signal.resample_poly(x, 1, 3)
    sr2 = sr // 3
    n = int(sr2 * 0.040)
    hop = int(sr2 * 0.020)
    lag_min = int(sr2 / fmax)
    lag_max = int(sr2 / fmin)
    f0s = []
    rms_all = np.sqrt(np.mean(y ** 2) + 1e-20)
    frames = 0
    for a in range(0, len(y) - n, hop):
        fr = y[a:a + n] - np.mean(y[a:a + n])
        rms = np.sqrt(np.mean(fr ** 2) + 1e-20)
        if rms < 0.06 * rms_all:
            continue
        frames += 1
        w = fr * np.hanning(n)
        ac = np.correlate(w, w, mode='full')[n - 1:]
        ac = ac / (ac[0] + 1e-20)
        seg = ac[lag_min:lag_max]
        if not len(seg):
            continue
        k = int(np.argmax(seg))
        peak = float(seg[k])
        if peak > 0.45:
            lag = lag_min + k
            if 0 < k < len(seg) - 1:
                y0, y1, y2 = seg[k - 1], seg[k], seg[k + 1]
                denom = y0 - 2 * y1 + y2
                if abs(denom) > 1e-9:
                    lag = lag + 0.5 * (y0 - y2) / denom
            f0s.append(sr2 / lag)
    if not f0s:
        return None, None, 0.0
    f0s = np.array(f0s)
    return round(float(np.median(f0s)), 1), round(float(np.percentile(f0s, 75) - np.percentile(f0s, 25)), 1), round(len(f0s) / max(1, frames), 3)


def spectral_centroid(x, sr):
    f, p = signal.welch(x, fs=sr, nperseg=min(4096, len(x)))
    return round(float(np.sum(f * p) / (np.sum(p) + 1e-20)), 1)


def analyze(x, sr, words=None):
    peak = float(np.max(np.abs(x)) + 1e-20)
    rms = float(np.sqrt(np.mean(x ** 2) + 1e-20))
    a, b = active_bounds(x, sr)
    dur = len(x) / sr
    f0, f0_iqr, voiced_frac = f0_track(x, sr)
    res = {
        'duration_s': round(dur, 3),
        'active_s': round(b - a, 3),
        'peak_dbfs': round(20 * np.log10(peak), 2),
        'rms_dbfs': round(20 * np.log10(rms), 2),
        'crest_db': round(20 * np.log10(peak / rms), 2),
        'clipped_samples': int(np.sum(np.abs(x) >= 0.9995)),
        'spectral_centroid_hz': spectral_centroid(x, sr),
        'median_f0_hz': f0,
        'f0_iqr_hz': f0_iqr,
        'voiced_frame_fraction': voiced_frac,
        'leading_silence_s': round(a, 3),
        'trailing_silence_s': round(max(0.0, dur - b), 3),
    }
    if words:
        res['words'] = int(words)
        res['words_per_min'] = round(words / (res['active_s'] / 60.0), 1)
    return res


# ------------------------------------------------------------------ WER
_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
         'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']


def _int_words(n):
    if n < 0:
        return 'minus ' + _int_words(-n)
    if n < 20:
        return _ONES[n]
    if n < 100:
        t, r = divmod(n, 10)
        return _TENS[t] + ((' ' + _ONES[r]) if r else '')
    if n < 1000:
        h, r = divmod(n, 100)
        return _ONES[h] + ' hundred' + ((' ' + _int_words(r)) if r else '')
    if n < 1000000:
        th, r = divmod(n, 1000)
        return _int_words(th) + ' thousand' + ((' ' + _int_words(r)) if r else '')
    return ' '.join(_ONES[int(d)] for d in str(n))


def norm_tokens(s):
    s = str(s).lower().replace('\u2019', "'")
    s = re.sub(r'\d+', lambda m: _int_words(int(m.group(0))), s)
    s = s.replace("'", '')
    return re.findall(r'[a-z]+', s)


def edit_ops(ref, hyp):
    """Word-level Levenshtein alignment -> (S, D, I, ops)."""
    n, m = len(ref), len(hyp)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        dp[i][0] = i
    for j in range(m + 1):
        dp[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost = 0 if ref[i - 1] == hyp[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j - 1] + cost, dp[i - 1][j] + 1, dp[i][j - 1] + 1)
    i, j = n, m
    S = D = I = 0
    ops = []
    while i > 0 or j > 0:
        if i > 0 and j > 0 and dp[i][j] == dp[i - 1][j - 1] + (0 if ref[i - 1] == hyp[j - 1] else 1):
            if ref[i - 1] != hyp[j - 1]:
                S += 1
                ops.append({'op': 'sub', 'ref': ref[i - 1], 'hyp': hyp[j - 1]})
            i -= 1
            j -= 1
        elif i > 0 and dp[i][j] == dp[i - 1][j] + 1:
            D += 1
            ops.append({'op': 'del', 'ref': ref[i - 1]})
            i -= 1
        else:
            I += 1
            ops.append({'op': 'ins', 'hyp': hyp[j - 1]})
            j -= 1
    ops.reverse()
    return S, D, I, ops


def wer(ref_text, hyp_text):
    ref = norm_tokens(ref_text)
    hyp = norm_tokens(hyp_text)
    S, D, I, ops = edit_ops(ref, hyp)
    n = len(ref)
    return {
        'wer': round((S + D + I) / max(1, n), 4),
        'substitutions': S, 'deletions': D, 'insertions': I,
        'ref_words': n, 'hyp_words': len(hyp),
        'errors': ops if ops else [],
        'ref_norm': ' '.join(ref), 'hyp_norm': ' '.join(hyp),
    }


def wer_aggregate(pairs):
    S = D = I = N = 0
    for ref, hyp in pairs:
        r = wer(ref, hyp)
        S += r['substitutions']; D += r['deletions']; I += r['insertions']; N += r['ref_words']
    return {'wer': round((S + D + I) / max(1, N), 4), 'substitutions': S, 'deletions': D, 'insertions': I, 'ref_words': N}


# ------------------------------------------------------------------ synthesis worker
def synth_worker(spec_json, out_path, tag):
    """Child-process entry: synthesize one take with the real pipeline and print metadata."""
    from lumen.audio.tts import get_provider, runtime_ctx

    spec = json.loads(spec_json)
    ctx = runtime_ctx({'allowDownload': False})
    prov = get_provider(spec)
    t0 = time.time()
    meta = prov.synthesize(TEXT, spec, out_path, ctx=ctx, workdir=RAW_DIR, tag=tag)
    print(json.dumps({'synth_seconds': round(time.time() - t0, 3), 'provider_meta': meta}))


def synthesize_measured(spec, out_path, tag):
    """Run synth_worker in a fresh process under /usr/bin/time to get wall time + peak RSS."""
    rss_file = out_path + '.rss'
    t0 = time.time()
    proc = subprocess.run(
        ['/usr/bin/time', '-f', '%M', '-o', rss_file, sys.executable, os.path.abspath(__file__),
         '--synth-worker', json.dumps(spec), out_path, tag],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=900,
    )
    wall = time.time() - t0
    if proc.returncode != 0:
        raise RuntimeError(f'synthesis failed ({proc.returncode}): {proc.stderr[-600:]}')
    info = json.loads(proc.stdout.strip().splitlines()[-1])
    rss_kb = None
    try:
        rss_kb = int(open(rss_file).read().strip().split()[-1])
    except Exception:
        pass
    try:
        os.remove(rss_file)
    except OSError:
        pass
    meta = info.get('provider_meta') or {}
    return {
        'wall_seconds': round(wall, 3),
        'sync_seconds_provider': meta.get('synth_seconds'),
        'peak_rss_mb': round(rss_kb / 1024.0, 1) if rss_kb else None,
    }


def take_row(spec, case_id, run):
    out_path = os.path.join(RAW_DIR, f'{case_id}_{run}.wav')
    meas = synthesize_measured(spec, out_path, f'{case_id}_{run}')
    x, sr = read_wav(out_path)
    row = {
        'file': os.path.relpath(out_path, ROOT),
        'sha256': sha256_file(out_path),
        'bytes': os.path.getsize(out_path),
        **meas,
    }
    row.update(analyze(x, sr, words=WORDS))
    row['sample_rate_hz'] = sr
    row['rtf'] = round(row['wall_seconds'] / max(1e-6, row['duration_s']), 3)
    return row, x


# ------------------------------------------------------------------ ASR runner
def run_asr(items, model='base.en', compute_type='int8'):
    """items: [(id, abs_path)] -> dict id -> asr row. Runs in the faster-whisper runtime."""
    py = os.path.join(TOOLS, 'py310', 'bin', 'python')
    with tempfile.TemporaryDirectory(prefix='lumen_bakeoff_') as td:
        req_path = os.path.join(td, 'req.json')
        res_path = os.path.join(td, 'res.json')
        req = {
            'model': model, 'computeType': compute_type, 'cpuThreads': 6,
            'downloadRoot': WHISPER_ROOT, 'language': 'en', 'beamSize': 5,
            'items': [{'id': i, 'file': p} for i, p in items],
        }
        json.dump(req, open(req_path, 'w'))
        env = dict(os.environ, HF_HUB_OFFLINE='1')
        t0 = time.time()
        proc = subprocess.run([py, ASR_WORKER, req_path, res_path], env=env,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=1800)
        if proc.returncode != 0:
            raise RuntimeError(f'ASR worker failed: {proc.stderr[-800:]}')
        res = json.load(open(res_path))
    res['wall_seconds'] = round(time.time() - t0, 2)
    return res


def _pkg_version(py, name):
    try:
        p = subprocess.run([py, '-c', f'import importlib.metadata as m; print(m.version({name!r}))'],
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=30)
        return p.stdout.strip() or None
    except Exception:
        return None


def _file_facts(path):
    if not os.path.exists(path):
        return {'path': os.path.relpath(path, ROOT), 'exists': False}
    return {
        'path': os.path.relpath(path, ROOT),
        'exists': True,
        'bytes': os.path.getsize(path),
        'mb': round(os.path.getsize(path) / 1048576.0, 1),
        'sha256': sha256_file(path),
    }


def _cmp_takes(a, b, xa, xb):
    equal = a['sha256'] == b['sha256']
    d = {
        'byte_identical': equal,
        'sha256_a': a['sha256'],
        'sha256_b': b['sha256'],
        'duration_a_s': a['duration_s'],
        'duration_b_s': b['duration_s'],
        'duration_delta_ms': round((a['duration_s'] - b['duration_s']) * 1000.0, 2),
    }
    if equal:
        d['samples_identical'] = True
        d['max_abs_diff'] = 0.0
        d['differing_sample_fraction'] = 0.0
    elif len(xa) == len(xb):
        diff = np.abs(xa - xb)
        d['samples_identical'] = False
        d['max_abs_diff'] = round(float(diff.max()), 5)
        d['differing_sample_fraction'] = round(float(np.mean(diff > 1e-6)), 4)
        d['waveform_corr'] = round(float(np.corrcoef(xa, xb)[0, 1]), 4) if np.std(xa) > 0 and np.std(xb) > 0 else None
    else:
        d['samples_identical'] = False
        d['max_abs_diff'] = None
        d['differing_sample_fraction'] = None
        d['length_diff_samples'] = int(abs(len(xa) - len(xb)))
    return d


def _host_info():
    cpu = platform.processor() or ''
    try:
        for line in open('/proc/cpuinfo'):
            if line.startswith('model name'):
                cpu = line.split(':', 1)[1].strip()
                break
    except OSError:
        pass
    mem_gb = None
    try:
        for line in open('/proc/meminfo'):
            if line.startswith('MemTotal:'):
                mem_gb = round(int(line.split()[1]) / 1048576.0, 1)
                break
    except OSError:
        pass
    return {
        'platform': platform.platform(),
        'python': platform.python_version(),
        'cpu_model': cpu,
        'cpu_count': os.cpu_count(),
        'mem_total_gb': mem_gb,
    }


# ------------------------------------------------------------------ main
def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    t_start = time.time()
    print(f'[bakeoff] {len(CASES)} voices x 2 takes, text={TEXT!r}')

    raw_rows = {}
    asr_items = []
    case_wavs = {}
    for i, case in enumerate(CASES):
        cid = case['id']
        print(f'[bakeoff] {i + 1}/{len(CASES)} {cid} ...', flush=True)
        takes = []
        wavs = []
        for run in ('a', 'b'):
            row, x = take_row(case['spec'], cid, run)
            takes.append(row)
            wavs.append(x)
            asr_items.append((f'{cid}_{run}', os.path.join(ROOT, row['file'])))
        case_wavs[cid] = wavs
        det = _cmp_takes(takes[0], takes[1], wavs[0], wavs[1])
        raw_rows[cid] = {
            'provider': case['provider'],
            'voice': case['voice'],
            'label': case['label'],
            'spec': case['spec'],
            'takes': takes,
            'determinism': det,
        }
        print(f"   dur={takes[0]['duration_s']}s wall={takes[0]['wall_seconds']}s rtf={takes[0]['rtf']} "
              f"rss={takes[0]['peak_rss_mb']}MB f0={takes[0]['median_f0_hz']}Hz "
              f"centroid={takes[0]['spectral_centroid_hz']}Hz identical={det['byte_identical']}", flush=True)

    # ---------------- Piper deterministic mode probe
    print('[bakeoff] Piper noiseScale=0 / noiseWScale=0 determinism probe ...', flush=True)
    pinned = []
    pinned_x = []
    for run in ('a', 'b'):
        row, x = take_row(PINNED_SPEC, 'piper-lessac-high-noise0', run)
        pinned.append(row)
        pinned_x.append(x)
        asr_items.append((f'piper-lessac-high-noise0_{run}', os.path.join(ROOT, row['file'])))
    pinned_det = _cmp_takes(pinned[0], pinned[1], pinned_x[0], pinned_x[1])
    piper_determinism = {
        'description': 'Same Piper voice + text, two fresh processes, noiseScale=0 and noiseWScale=0.',
        'spec': PINNED_SPEC,
        'takes': pinned,
        'determinism': pinned_det,
        'default_voice_comparison': raw_rows['piper-lessac-high']['determinism'],
    }
    print(f"   pinned identical={pinned_det['byte_identical']} (default identical={piper_determinism['default_voice_comparison']['byte_identical']})", flush=True)

    # ---------------- processed stems of both films
    print('[bakeoff] collecting processed film voice stems ...', flush=True)
    films = {}
    all_pairs = []
    for slug, base in (('the_last_light', os.path.join(ROOT, 'out')),
                       ('signal', os.path.join(ROOT, 'out', 'signal'))):
        tl = json.load(open(os.path.join(base, 'timeline.base.json')))
        manifest = json.load(open(os.path.join(base, 'audio', 'voice_manifest.json')))
        cues = []
        pairs = []
        for cue in tl['cues']:
            m = manifest['cues'].get(cue['id'])
            if not m:
                continue
            wav = os.path.join(base, m['file'])
            if not os.path.exists(wav):
                continue
            cast = tl['cast'].get(cue['speaker'], {})
            voice = cast.get('voice')
            prov = voice.get('provider', 'flite') if isinstance(voice, dict) else 'flite'
            vid = f'{slug}_{cue["id"]}'
            asr_items.append((vid, wav))
            x, sr = read_wav(wav)
            row = {
                'cue': cue['id'],
                'speaker': cue['speaker'],
                'provider': prov,
                'voice': voice,
                'text': cue['text'],
                'file': os.path.relpath(wav, ROOT),
                'sha256': sha256_file(wav),
                **analyze(x, sr, words=len(m.get('words', [])) or None),
            }
            cues.append(row)
            pairs.append((cue['text'], vid))
        films[slug] = {'cues': cues, 'pairs': pairs}

    # ---------------- ASR
    print(f'[bakeoff] ASR on {len(asr_items)} wavs (faster-whisper base.en int8) ...', flush=True)
    asr = run_asr(asr_items)
    print(f"[bakeoff] ASR done in {asr['wall_seconds']}s (model load {asr['load_seconds']}s)", flush=True)

    # attach ASR + WER to raw voices
    raw_pairs = []
    for cid, row in raw_rows.items():
        for run in ('a', 'b'):
            tid = f'{cid}_{run}'
            a = asr['items'].get(tid, {})
            w = wer(TEXT, a.get('text', ''))
            row[f'asr_{run}'] = {
                'transcript': a.get('text', ''),
                'wer': w['wer'], 'substitutions': w['substitutions'], 'deletions': w['deletions'],
                'insertions': w['insertions'], 'errors': w['errors'],
                'avg_logprob': a.get('avg_logprob'), 'transcribe_seconds': a.get('transcribe_seconds'),
            }
            raw_pairs.append((TEXT, a.get('text', '')))
        raw_rows[cid]['asr_wer_a'] = row['asr_a']['wer']
        raw_rows[cid]['asr_wer_b'] = row['asr_b']['wer']

    pinned_asr = {}
    for run in ('a', 'b'):
        a = asr['items'].get(f'piper-lessac-high-noise0_{run}', {})
        w = wer(TEXT, a.get('text', ''))
        pinned_asr[run] = {'transcript': a.get('text', ''), 'wer': w['wer'], 'errors': w['errors'],
                           'avg_logprob': a.get('avg_logprob')}
    raw_rows['piper-lessac-high-noise0'] = {
        'provider': 'piper', 'voice': 'en_US-lessac-high (noiseScale=0, noiseWScale=0)',
        'label': 'Piper en_US-lessac-high deterministic params',
        'spec': PINNED_SPEC, 'takes': pinned, 'determinism': pinned_det,
        'asr_a': pinned_asr['a'], 'asr_b': pinned_asr['b'],
        'asr_wer_a': pinned_asr['a']['wer'], 'asr_wer_b': pinned_asr['b']['wer'],
    }

    # attach ASR + WER to processed stems
    for slug, film in films.items():
        agg_pairs = []
        for clue in film['cues']:
            a = asr['items'].get(f'{slug}_{clue["cue"]}', {})
            w = wer(clue['text'], a.get('text', ''))
            clue['asr'] = {
                'transcript': a.get('text', ''), 'wer': w['wer'],
                'substitutions': w['substitutions'], 'deletions': w['deletions'],
                'insertions': w['insertions'], 'errors': w['errors'],
                'ref_norm': w['ref_norm'], 'hyp_norm': w['hyp_norm'],
                'avg_logprob': a.get('avg_logprob'), 'transcribe_seconds': a.get('transcribe_seconds'),
            }
            agg_pairs.append((clue['text'], a.get('text', '')))
        agg = wer_aggregate(agg_pairs)
        by_speaker = {}
        for clue in film['cues']:
            by_speaker.setdefault(clue['speaker'], []).append(clue)
        film['summary'] = {
            'cues': len(film['cues']),
            'aggregate': agg,
            'exact_matches': int(sum(1 for c in film['cues'] if c['asr']['wer'] == 0.0)),
            'by_speaker': {
                sp: {
                    'provider': rows[0]['provider'],
                    'voice': rows[0]['voice'],
                    'cues': len(rows),
                    'aggregate': wer_aggregate([(c['text'], c['asr']['transcript']) for c in rows]),
                    'mean_wer': round(float(np.mean([c['asr']['wer'] for c in rows])), 4),
                }
                for sp, rows in by_speaker.items()
            },
        }
        del film['pairs']

    # ---------------- aggregates per provider
    prov_agg = {}
    for pname in ('flite', 'piper', 'kokoro'):
        rows = [raw_rows[c['id']] for c in CASES if c['provider'] == pname]
        wers_a = [r['asr_wer_a'] for r in rows]
        wers_b = [r['asr_wer_b'] for r in rows]
        prov_agg[pname] = {
            'voices_tested': len(rows),
            'mean_wer_take_a': round(float(np.mean(wers_a)), 4),
            'mean_wer_take_b': round(float(np.mean(wers_b)), 4),
            'min_wer': round(float(min(wers_a + wers_b)), 4),
            'max_wer': round(float(max(wers_a + wers_b)), 4),
            'mean_wall_seconds': round(float(np.mean([r['takes'][0]['wall_seconds'] for r in rows])), 3),
            'mean_rtf': round(float(np.mean([r['takes'][0]['rtf'] for r in rows])), 3),
            'mean_peak_rss_mb': round(float(np.mean([r['takes'][0]['peak_rss_mb'] for r in rows if r['takes'][0]['peak_rss_mb']])), 1),
            'mean_median_f0_hz': round(float(np.mean([r['takes'][0]['median_f0_hz'] for r in rows if r['takes'][0]['median_f0_hz']])), 1),
            'mean_spectral_centroid_hz': round(float(np.mean([r['takes'][0]['spectral_centroid_hz'] for r in rows])), 1),
            'byte_deterministic_voices': f"{sum(1 for r in rows if r['determinism']['byte_identical'])}/{len(rows)}",
            'word_alignment': {'flite': 'per-word synthesis (exact)', 'piper': 'syllable heuristic', 'kokoro': 'syllable heuristic'}[pname],
        }

    # ---------------- catalogue / runtime / model facts
    piper_py = os.path.join(TOOLS, 'py314', 'bin', 'python')
    kokoro_py = os.path.join(TOOLS, 'py310', 'bin', 'python')
    piper_dir = os.path.join(TOOLS, 'voices', 'piper')
    piper_models = {}
    for fn in sorted(os.listdir(piper_dir)):
        if fn.endswith('.onnx'):
            vid = fn[:-5]
            cfgp = os.path.join(piper_dir, fn + '.json')
            cfg = {}
            try:
                cfg = json.load(open(cfgp))
            except Exception:
                pass
            piper_models[vid] = {
                'model': _file_facts(os.path.join(piper_dir, fn)),
                'config_bytes': os.path.getsize(cfgp) if os.path.exists(cfgp) else None,
                'num_speakers': cfg.get('num_speakers'),
                'audio_sample_rate': (cfg.get('audio') or {}).get('sample_rate'),
                'espeak_voice': cfg.get('espeak', {}).get('voice'),
                'inference_noise_scale': (cfg.get('inference') or {}).get('noise_scale'),
                'inference_noise_w': (cfg.get('inference') or {}).get('noise_w'),
            }

    catalogue = {
        'flite': {
            'voices_total': 5, 'languages': ['en-GB', 'en-US'], 'voice_list': ['awb', 'rms', 'slt', 'kal', 'kal16'],
            'engine_rate_hz': 16000, 'license': 'Flite (BSD-like, CMU) — bundled with ffmpeg',
            'runtime': 'ffmpeg -f lavfi -i flite=... (no extra Python package)',
            'word_alignment': 'per-word synthesis', 'offline': True, 'download_mb': 0,
            'notes': '1990s unit-selection/diphone synthesis; robotic prosody; legacy default of The Last Light.',
        },
        'piper': {
            'voices_total': 189, 'languages_total': 63, 'installed_voices': sorted(piper_models),
            'engine_rate_hz': 22050, 'license': 'piper-tts MIT; individual voice datasets vary (see voice MODEL_CARD)',
            'runtime': f'piper-tts {_pkg_version(piper_py, "piper-tts")} in .tools/py314 (Python 3.14 venv)',
            'word_alignment': 'syllable heuristic in lumen/audio/voice.py (engine returns audio only)',
            'offline': True, 'models': piper_models,
            'notes': 'VITS end-to-end ONNX; many languages/voices; default decoding samples noise (use noiseScale=0 to pin).',
        },
        'kokoro': {
            'voices_total': 54, 'languages_total': 8,
            'languages': ['en-US', 'en-GB', 'es', 'fr', 'hi', 'it', 'ja', 'pt-BR', 'zh'],
            'installed': 'all 54 voices bundled in voices-v1.0.bin; linear blends of voice embeddings supported',
            'engine_rate_hz': 24000, 'license': 'Apache-2.0 (Kokoro-82M model, voices and kokoro-onnx package)',
            'runtime': f'kokoro-onnx {_pkg_version(kokoro_py, "kokoro-onnx")} in .tools/py310 (Python 3.10 venv)',
            'word_alignment': 'syllable heuristic in lumen/audio/voice.py (engine returns audio only)',
            'offline': True,
            'models': {
                'kokoro-v1.0.onnx': _file_facts(os.path.join(TOOLS, 'voices', 'kokoro', 'kokoro-v1.0.onnx')),
                'voices-v1.0.bin': _file_facts(os.path.join(TOOLS, 'voices', 'kokoro', 'voices-v1.0.bin')),
            },
            'notes': '82M-parameter open-weight model; fast on CPU; stochastic durations/noise per call (content cache pins takes).',
        },
        'asr_qa': {
            'engine': f'faster-whisper {_pkg_version(kokoro_py, "faster-whisper")} / CTranslate2 int8, CPU',
            'model': 'base.en', 'runtime': '.tools/py310 (Python 3.10 venv)',
            'license': 'MIT (faster-whisper); Whisper model weights MIT (OpenAI)',
            'model_cache': os.path.relpath(WHISPER_ROOT, ROOT),
            'decode': 'beam_size=5, language=en, vad_filter=False',
        },
    }

    result = {
        'generatedBy': 'experiments/exp_voice_bakeoff.py',
        'timestamp': datetime.datetime.now().isoformat(timespec='seconds'),
        'note': ('All numbers are measured on this machine. WER is computed after normalising case, '
                 'punctuation, apostrophes and converting digits to number words. Raw takes are 48 kHz '
                 'mono 16-bit PCM converted by the pipeline provider. Peak RSS is the max RSS reported by '
                 'GNU time for the fresh synthesis subprocess tree (includes model load each take).'),
        'host': _host_info(),
        'tts_text': TEXT,
        'reference_words': WORDS,
        'raw_voices': raw_rows,
        'piper_determinism': piper_determinism,
        'processed_stems': films,
        'provider_summary': prov_agg,
        'catalogue': catalogue,
        'asr': {
            'model': asr.get('model'),
            'load_seconds': asr.get('load_seconds'),
            'wall_seconds': asr.get('wall_seconds'),
            'files_transcribed': len(asr_items),
            'total_audio_seconds': round(float(sum(v.get('duration') or 0 for v in asr['items'].values())), 1),
            'mean_transcribe_seconds': round(float(np.mean([v['transcribe_seconds'] for v in asr['items'].values()])), 3),
        },
        'totals': {
            'raw_takes': len(CASES) * 2 + 2,
            'raw_audio_seconds': round(float(sum(r['duration_s'] for r in raw_rows.values() for r in r['takes'])), 2),
            'experiment_wall_seconds': round(time.time() - t_start, 1),
        },
    }
    with open(RESULTS, 'w', encoding='utf-8') as fh:
        json.dump(result, fh, indent=1)

    # ---------------- stdout report
    print('\nRAW VOICES (take A)')
    print(f"{'id':28s} {'dur':>5s} {'wall':>5s} {'rtf':>5s} {'rssMB':>6s} {'f0':>6s} {'cent':>6s} {'ident':>5s} {'WERa':>5s} {'WERb':>5s}  transcript")
    for cid, r in raw_rows.items():
        t = r['takes'][0]
        print(f"{cid:28s} {t['duration_s']:5.2f} {t['wall_seconds']:5.2f} {t['rtf']:5.2f} {str(t['peak_rss_mb']):>6s} "
              f"{str(t['median_f0_hz']):>6s} {t['spectral_centroid_hz']:6.0f} {str(r['determinism']['byte_identical'])[0]:>5s} "
              f"{r['asr_wer_a']:5.3f} {r['asr_wer_b']:5.3f}  {r['asr_a']['transcript']}")
    print('\nPROVIDER SUMMARY')
    print(json.dumps(prov_agg, indent=1))
    print('\nPROCESSED STEMS')
    for slug, film in films.items():
        print(f"  {slug}: {film['summary']['cues']} cues, aggregate WER {film['summary']['aggregate']}, exact {film['summary']['exact_matches']}")
        for sp, s in film['summary']['by_speaker'].items():
            print(f"    {sp:9s} [{s['provider']:6s}] {s['voice']} -> WER {s['aggregate']['wer']}")
        for c in film['cues']:
            if c['asr']['wer'] > 0 or True:
                print(f"    {c['cue']} {c['speaker']:9s} WER {c['asr']['wer']:.3f} | ref={c['text'][:42]!r} | hyp={c['asr']['transcript'][:52]!r}")
    print(f"\nwrote {os.path.relpath(RESULTS, ROOT)} ({os.path.getsize(RESULTS)} bytes) in {result['totals']['experiment_wall_seconds']}s")


if __name__ == '__main__':
    if len(sys.argv) >= 5 and sys.argv[1] == '--synth-worker':
        synth_worker(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        main()
