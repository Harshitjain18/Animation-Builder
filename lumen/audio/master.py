"""Mastering + delivery measurements.

Two-pass ffmpeg loudnorm (EBU R128) to the project's target loudness/true-peak,
followed by ebur128 measurements, a momentary loudness curve and a peak envelope for
the Studio timeline.
"""
import json
import re
import subprocess

import numpy as np


def log_default(*a):
    print('[audio]', *a, flush=True)


def master_ffmpeg(premaster_path, master_path, target_lufs=-16.0, target_tp=-1.5, lra=11.0, log=log_default):
    """Two-pass loudnorm via ffmpeg."""
    def run(cmd):
        p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        return p.returncode, p.stdout

    # pass 1: measure
    cmd1 = ['ffmpeg', '-hide_banner', '-y', '-i', premaster_path, '-af',
            f'loudnorm=I={target_lufs}:TP={target_tp}:LRA={lra}:print_format=json', '-f', 'null', '-']
    rc, out = run(cmd1)
    m = re.search(r'\{[^{}]*"input_i"[^{}]*\}', out, re.S)
    if not m:
        raise RuntimeError('loudnorm pass 1 failed:\n' + out[-2000:])
    js = json.loads(m.group(0))
    log('loudnorm pass1:', {k: js[k] for k in ('input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset')})
    af2 = (f'loudnorm=I={target_lufs}:TP={target_tp}:LRA={lra}:measured_I={js["input_i"]}:measured_TP={js["input_tp"]}:'
           f'measured_LRA={js["input_lra"]}:measured_thresh={js["input_thresh"]}:offset={js["target_offset"]}:linear=true:print_format=json')
    cmd2 = ['ffmpeg', '-hide_banner', '-y', '-i', premaster_path, '-af', af2, '-ar', '48000', '-ac', '2',
            '-c:a', 'pcm_s24le', master_path]
    rc, out = run(cmd2)
    if rc != 0:
        raise RuntimeError('loudnorm pass 2 failed:\n' + out[-2000:])
    m2 = re.search(r'\{[^{}]*"output_i"[^{}]*\}', out, re.S)
    js2 = json.loads(m2.group(0)) if m2 else {}
    log('loudnorm pass2:', {k: js2.get(k) for k in ('output_i', 'output_tp', 'output_lra', 'normalization_type')})
    return js, js2


def measure_ebur128(path):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'],
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    out = p.stdout
    res = {}
    summ = out[out.rfind('Summary:'):] if 'Summary:' in out else out
    for key, pat in [('I', r'I:\s+(-?[\d.]+) LUFS'), ('LRA', r'LRA:\s+(-?[\d.]+) LU'), ('TP', r'Peak:\s+(-?[\d.]+) dBFS')]:
        m = re.search(pat, summ)
        if m:
            res[key] = float(m.group(1))
    return res


def loudness_series(path):
    """Parse momentary (400ms) loudness curve from ebur128."""
    p = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-filter_complex', 'ebur128', '-f', 'null', '-'],
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    ts, ms = [], []
    for line in p.stdout.splitlines():
        if 'TARGET' in line and 'M:' in line:
            mt = re.search(r'\bt:\s*([\d.]+)', line)
            mm = re.search(r'M:\s*(-?[\d.]+)', line)
            if mt and mm:
                val = float(mm.group(1))
                if val > -100:
                    ts.append(float(mt.group(1)))
                    ms.append(val)
    return ts, ms


def write_waveform_json(master_path, out_path, buckets=2400):
    """Small peak envelope for the studio timeline (decoded via ffmpeg, 8 kHz mono)."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', master_path, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'],
                         check=True, stdout=subprocess.PIPE).stdout
    x = np.frombuffer(raw, dtype='<f4').astype(np.float32)
    n = max(1, len(x) // buckets)
    usable = (len(x) // n) * n
    p = np.abs(x[:usable].reshape(-1, n)).max(axis=1)
    mx = float(p.max()) or 1.0
    p = np.sqrt(np.clip(p / mx, 0, 1))  # perceptual-ish expansion for drawing
    with open(out_path, 'w') as f:
        json.dump({'buckets': buckets, 'peaks': [round(float(v), 3) for v in p]}, f)
