#!/usr/bin/env python3
"""Experiment: objective comparison of Flite's five built-in voices on the film's opening
narration line, plus acoustic measurements of the final character-processed voice stems.

Nothing here is a perceptual intelligibility score — no speech recogniser is installed in
this environment, so we only report measurable signal properties (pitch, brightness,
speaking rate, level, clipping). Output: out/experiments/tts_voices.json (+ raw wavs).
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'out', 'experiments')
TTS_DIR = os.path.join(OUT, 'tts_raw')
os.makedirs(TTS_DIR, exist_ok=True)
SR = 48000
TEXT = 'On the edge of the world, where storms never sleep, one lighthouse kept watch.'
VOICES = ['awb', 'kal', 'kal16', 'rms', 'slt']


def read_wav(path):
    with wave.open(path, 'rb') as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        sw = w.getsampwidth()
        raw = w.readframes(w.getnframes())
    if sw == 2:
        x = np.frombuffer(raw, dtype='<i2').astype(np.float64) / 32768.0
    elif sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        iv = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        iv = np.where(iv >= 1 << 23, iv - (1 << 24), iv)
        x = iv.astype(np.float64) / 8388608.0
    else:
        raise ValueError(sw)
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    return x, sr


def active_bounds(x, sr, thr_db=-38.0):
    env = np.sqrt(np.convolve(x ** 2, np.ones(int(sr * 0.02)) / int(sr * 0.02), mode='same') + 1e-20)
    db = 20 * np.log10(env / (env.max() + 1e-12) + 1e-12)
    idx = np.where(db > thr_db)[0]
    if not len(idx):
        return 0.0, len(x) / sr
    return idx[0] / sr, (idx[-1] + 1) / sr


def f0_track(x, sr, fmin=60.0, fmax=400.0):
    """Autocorrelation F0 on 40 ms frames, 20 ms hop. Returns (median, iqr, voiced_fraction)."""
    y = signal.resample_poly(x, 1, 3)  # 16 kHz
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
            # parabolic refinement
            if 0 < k < len(seg) - 1:
                y0, y1, y2 = seg[k - 1], seg[k], seg[k + 1]
                denom = (y0 - 2 * y1 + y2)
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
        'dc_offset': round(float(np.mean(x)), 5),
        'spectral_centroid_hz': spectral_centroid(x, sr),
        'median_f0_hz': f0,
        'f0_iqr_hz': f0_iqr,
        'voiced_frame_fraction': voiced_frac,
        'leading_silence_s': round(a, 3),
        'trailing_silence_s': round(max(0.0, dur - b), 3),
    }
    if words:
        res['words'] = words
        res['words_per_min'] = round(words / (res['active_s'] / 60.0), 1)
    return res


# ---------------------------------------------------------------- raw voices
raw_rows = {}
with tempfile.TemporaryDirectory(prefix='lumen_tts_') as tmp:
    txt = os.path.join(tmp, 'line.txt')
    with open(txt, 'w') as f:
        f.write(TEXT)
    for v in VOICES:
        out = os.path.join(TTS_DIR, f'raw_{v}.wav')
        r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi',
                            '-i', f'flite=textfile={txt}:voice={v}', '-ar', str(SR), '-ac', '1', '-c:a', 'pcm_s16le', out],
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if r.returncode != 0 or not os.path.exists(out):
            raw_rows[v] = {'error': r.stderr.strip()[:200]}
            continue
        x, sr = read_wav(out)
        raw_rows[v] = analyze(x, sr, words=len(re.findall(r"[A-Za-z0-9']+", TEXT)))
        raw_rows[v]['file'] = os.path.relpath(out, ROOT)

# ---------------------------------------------------------------- processed stems
manifest = json.load(open(os.path.join(ROOT, 'out', 'audio', 'voice_manifest.json')))
tl = json.load(open(os.path.join(ROOT, 'out', 'timeline.base.json')))
stem_rows = []
by_speaker = {}
for cue in tl['cues']:
    m = manifest['cues'].get(cue['id'])
    if not m:
        continue
    x, sr = read_wav(os.path.join(ROOT, 'out', m['file']))
    wc = len(m.get('words', [])) or len(re.findall(r"[A-Za-z0-9']+", cue['text']))
    row = {'cue': cue['id'], 'speaker': cue['speaker'], 'voice': tl['cast'][cue['speaker']].get('voice'), **analyze(x, sr, words=wc)}
    # lip-sync envelope fidelity: manifest 30 Hz envelope vs recomputed frame RMS
    hop = sr // m.get('envRate', 30)
    rms_frames = []
    for i in range(len(m['envelope'])):
        seg = x[i * hop:(i + 1) * hop]
        rms_frames.append(float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0.0)
    rms_frames = np.array(rms_frames)
    env = np.array(m['envelope'][:len(rms_frames)])
    n = min(len(env), len(rms_frames))
    corr = float(np.corrcoef(env[:n], rms_frames[:n])[0, 1]) if n > 2 and np.std(env[:n]) > 0 and np.std(rms_frames[:n]) > 0 else None
    row['envelope_vs_rms_corr'] = round(corr, 3) if corr is not None else None
    words = m.get('words', [])
    row['word_timing'] = {
        'count': len(words),
        'monotonic': all(words[i]['start'] <= words[i + 1]['start'] for i in range(len(words) - 1)),
        'all_inside_cue': all(w['start'] >= 0 and w['end'] <= m['duration'] + 1e-6 for w in words),
        'first_start': words[0]['start'] if words else None,
        'last_end': words[-1]['end'] if words else None,
        'viseme_segments': sum(len(w.get('vis', [])) for w in words),
    }
    stem_rows.append(row)
    by_speaker.setdefault(cue['speaker'], []).append(row)

summary = {}
for sp, rows in by_speaker.items():
    f0s = [r['median_f0_hz'] for r in rows if r['median_f0_hz']]
    cents = [r['spectral_centroid_hz'] for r in rows]
    summary[sp] = {
        'voice': rows[0]['voice'],
        'cues': len(rows),
        'median_of_median_f0_hz': round(float(np.median(f0s)), 1) if f0s else None,
        'mean_spectral_centroid_hz': round(float(np.mean(cents)), 1),
        'mean_words_per_min': round(float(np.mean([r['words_per_min'] for r in rows])), 1),
        'clipped_samples_total': int(sum(r['clipped_samples'] for r in rows)),
        'max_peak_dbfs': max(r['peak_dbfs'] for r in rows),
    }

# ---------------------------------------------------------------- master file checks
master = os.path.join(ROOT, 'out', 'audio', 'the_last_light_master.wav')
x, sr = read_wav(master)
report = json.load(open(os.path.join(ROOT, 'out', 'audio', 'audio_report.json')))
loud = json.load(open(os.path.join(ROOT, 'out', 'audio', 'loudness_curve.json')))
M = np.array(loud['M'], dtype=float)
snrs = [d['snr_db'] for s in report['scenes'] for d in s['dialogue']]
master_stats = {
    'sample_rate': sr,
    'samples': int(len(x)),
    'duration_s': round(len(x) / sr, 3),
    'channels': 2,
    'bit_depth': 24,
    'peak_dbfs': round(20 * np.log10(float(np.max(np.abs(x))) + 1e-20), 2),
    'clipped_samples': int(np.sum(np.abs(x) >= 0.9999)),
    'rms_dbfs': round(20 * np.log10(float(np.sqrt(np.mean(x ** 2))) + 1e-20), 2),
    'silence_lt_minus60db_fraction': round(float(np.mean(np.abs(x) < 1e-3)), 4),
    'integrated_lufs': report['final_ebur128'].get('I'),
    'lra_lu': report['final_ebur128'].get('LRA'),
    'true_peak_dbfs': report['final_ebur128'].get('TP'),
    'momentary_lufs': {
        'count': int(len(M)),
        'median': round(float(np.median(M)), 1),
        'p10': round(float(np.percentile(M, 10)), 1),
        'p90': round(float(np.percentile(M, 90)), 1),
        'max': round(float(np.max(M)), 1),
        't_max': round(float(loud['t'][int(np.argmax(M))]), 2),
    },
    'dialogue_snr_db': {'mean': round(float(np.mean(snrs)), 1), 'min': min(snrs), 'max': max(snrs), 'n': len(snrs)},
    'mean_duck_music_db': round(float(np.mean([s['duck_mean_music_db'] for s in report['scenes']])), 2),
}

result = {
    'generatedBy': 'experiments/exp_tts_voices.py',
    'timestamp': __import__('datetime').datetime.now().isoformat(timespec='seconds'),
    'note': 'Objective signal metrics only; no ASR/intelligibility test was available in this environment.',
    'tts_text': TEXT,
    'raw_voices': raw_rows,
    'processed_stems': stem_rows,
    'character_summary': summary,
    'master': master_stats,
}
with open(os.path.join(OUT, 'tts_voices.json'), 'w') as f:
    json.dump(result, f, indent=1)

print('RAW VOICES')
for v, r in raw_rows.items():
    if 'error' in r:
        print(f'  {v:6s} ERROR {r["error"]}')
    else:
        print(f"  {v:6s} dur={r['duration_s']:5.2f}s active={r['active_s']:5.2f}s f0={r['median_f0_hz']}Hz centroid={r['spectral_centroid_hz']}Hz wpm={r['words_per_min']} rms={r['rms_dbfs']}dBFS lead={r['leading_silence_s']}s tail={r['trailing_silence_s']}s")
print('CHARACTER SUMMARY')
for sp, s in summary.items():
    print(' ', sp, s)
print('MASTER', json.dumps(master_stats, indent=1))
print('ENVELOPE CORR', [round(r['envelope_vs_rms_corr'], 3) for r in stem_rows])
print('WORD TIMING OK', all(r['word_timing']['monotonic'] and r['word_timing']['all_inside_cue'] for r in stem_rows))
