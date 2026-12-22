#!/usr/bin/env python3
"""Final QA / sync experiment: decode the finished MP4 and audit picture, edits and A/V sync.

- probes streams and decodes every video frame at 160x90 grayscale
- measures brightness, motion and blank (near-black) runs
- classifies planned transitions: hard cuts (9, 20.5, 29, 51.5 s) vs designed flash (41.0 s)
  and fade-to-black (66.0 s) transitions, and measures where the largest change lands
- measures the audio onset of the 41.0 s ignition boom against the 41.0 s picture boundary
Output: out/experiments/av_sync.json
"""
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MP4 = os.path.join(ROOT, 'out', 'the_last_light.mp4')
OUT = os.path.join(ROOT, 'out', 'experiments')
FPS = 24
BW, BH = 160, 90
# kind: 'hard' = expected single-frame edit, 'flash' = gallery dissolves through an ignition flash,
#       'fade' = fade to black + fade in
TRANSITIONS = [
    ('lamp_room', 9.0, 'hard'),
    ('lampRoomLuma', 20.5, 'hard'),
    ('gallery', 29.0, 'hard'),
    ('sky', 41.0, 'flash'),
    ('whaleEncounter', 51.5, 'hard'),
    ('dawn', 66.0, 'fade'),
]

if not os.path.exists(MP4):
    print('missing', MP4)
    sys.exit(1)

probe = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
                                   'format=duration,size,bit_rate:stream=index,codec_name,codec_type,width,height,r_frame_rate,avg_frame_rate,nb_frames,sample_rate,channels,bit_rate,pix_fmt',
                                   '-of', 'json', MP4], stdout=subprocess.PIPE, check=True).stdout)

# ---- decode video at low resolution
p = subprocess.run(['ffmpeg', '-v', 'error', '-i', MP4, '-map', '0:v:0', '-vf', f'scale={BW}:{BH}',
                    '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, check=True)
v = np.frombuffer(p.stdout, dtype=np.uint8)
n = len(v) // (BW * BH)
frames = v[:n * BW * BH].reshape(n, BH, BW).astype(np.float32) / 255.0
mean_luma = frames.reshape(n, -1).mean(axis=1)
std_luma = frames.reshape(n, -1).std(axis=1)
diff = np.abs(np.diff(frames, axis=0)).reshape(n - 1, -1).mean(axis=1)
rel_diff = diff / (0.08 + np.minimum(mean_luma[:-1], mean_luma[1:]))

# blank runs: std of luma below 0.002 (a flat frame)
blank_mask = std_luma < 0.002
blank_runs = []
i = 0
while i < n:
    if blank_mask[i]:
        j = i
        while j + 1 < n and blank_mask[j + 1]:
            j += 1
        blank_runs.append({'frames': [i, j], 'start_s': round(i / FPS, 3), 'end_s': round((j + 1) / FPS, 3), 'frames_count': j - i + 1})
        i = j + 1
    else:
        i += 1

# ---- planned transitions: largest normalised change within +-0.35 s of each planned time
cuts = []
for name, t, kind in TRANSITIONS:
    a = max(0, int(round((t - 0.35) * FPS)))
    b = min(n - 2, int(round((t + 0.35) * FPS)))
    seg = rel_diff[a:b + 1]
    k = int(np.argmax(seg)) + a          # diff[k] = change between frame k and frame k+1
    cut_frame = k + 1
    intended_frame = int(round(t * FPS))
    cuts.append({
        'planned_s': t, 'name': name, 'transition_kind': kind,
        'intended_frame': intended_frame,
        'largest_change_frame': cut_frame,
        'largest_change_s': round(cut_frame / FPS, 3),
        'largest_change_minus_planned_ms': round((cut_frame / FPS - t) * 1000, 1),
        'rel_change_at_peak': round(float(rel_diff[k]), 3),
        'window_peak_over_median': round(float(seg.max() / (np.median(seg) + 1e-9)), 1),
        # for hard cuts: magnitude of the direct edit at the intended boundary
        'boundary_step_rel': round(float(rel_diff[intended_frame - 1]), 3) if kind == 'hard' else None,
        'luma_at_intended_frame': round(float(mean_luma[intended_frame]), 4),
        'luma_one_frame_before': round(float(mean_luma[intended_frame - 1]), 4),
        'luma_one_frame_after': round(float(mean_luma[min(n - 1, intended_frame + 1)]), 4),
    })

hard_ok = all(abs(c['largest_change_minus_planned_ms']) <= 1000.0 / FPS for c in cuts if c['transition_kind'] == 'hard')
# flash transition: find the brightest frame in the 40.3..41.3 window (the flash peak)
fa, fb = int(40.3 * FPS), int(41.3 * FPS)
flash_peak_frame = int(np.argmax(mean_luma[fa:fb + 1])) + fa
fade_window = [int(65.8 * FPS), int(66.8 * FPS)]
fade_min_frame = int(np.argmin(mean_luma[fade_window[0]:fade_window[1] + 1])) + fade_window[0]

# ---- decode audio at 48 kHz mono f32 for onset analysis
p = subprocess.run(['ffmpeg', '-v', 'error', '-i', MP4, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
                   stdout=subprocess.PIPE, check=True)
a = np.frombuffer(p.stdout, dtype='<f4').astype(np.float64)
sr = 48000


def onset_in_band(t_expected, lo, hi, win=0.5, pre=0.20):
    seg = a[max(0, int((t_expected - win) * sr)):min(len(a), int((t_expected + win) * sr))]
    sos = signal.butter(4, [lo, hi], btype='bandpass', fs=sr, output='sos')
    y = signal.sosfilt(sos, seg)
    k = int(0.012 * sr)
    env = np.sqrt(signal.fftconvolve(y ** 2, np.ones(k) / k, mode='same') + 1e-20)
    base = np.median(env[:int(pre * sr)]) + 1e-9
    pk = env.max()
    thr = base + 0.25 * (pk - base)
    idx = np.where(env > thr)[0]
    # first crossing after the quiet baseline region
    idx = idx[idx > int(pre * sr * 0.5)]
    onset = (max(0, int((t_expected - win) * sr)) + int(idx[0])) / sr if len(idx) else None
    t_peak = (max(0, int((t_expected - win) * sr)) + int(np.argmax(env))) / sr
    return onset, t_peak, float(pk)


ign_on, ign_peak, ign_lvl = onset_in_band(41.0, 35, 140, win=0.45, pre=0.20)
# title boom overlaps rolling thunder, so the low-band threshold is not a clean onset; report peak only
ttl_peak = onset_in_band(5.45, 30, 120, win=0.5, pre=0.20)[1]

result = {
    'generatedBy': 'experiments/exp_av_sync.py',
    'timestamp': __import__('datetime').datetime.now().isoformat(timespec='seconds'),
    'file': 'out/the_last_light.mp4',
    'ffprobe': probe,
    'video_decode': {
        'decoded_frames': int(n), 'expected_frames': 1884,
        'decoded_duration_s': round(n / FPS, 3),
        'mean_luma_min': round(float(mean_luma.min()), 4), 'mean_luma_max': round(float(mean_luma.max()), 4),
        'mean_luma_overall': round(float(mean_luma.mean()), 4),
        'blank_runs': blank_runs,
        'darkest_frames': [{'frame': int(i), 't': round(float(i / FPS), 2), 'mean_luma': round(float(mean_luma[i]), 4)} for i in np.argsort(mean_luma)[:5]],
        'brightest_frames': [{'frame': int(i), 't': round(float(i / FPS), 2), 'mean_luma': round(float(mean_luma[i]), 4)} for i in np.argsort(mean_luma)[-5:][::-1]],
        'largest_frame_changes': [{'frame': int(i) + 1, 't': round(float((i + 1) / FPS), 3), 'rel_diff': round(float(rel_diff[i]), 3)} for i in np.argsort(rel_diff)[-9:][::-1]],
    },
    'planned_transitions': cuts,
    'hard_cuts_all_within_one_frame': hard_ok,
    'designed_transition_notes': {
        'flash_41s': {
            'brightest_frame': flash_peak_frame, 'brightest_s': round(flash_peak_frame / FPS, 3),
            'brightest_luma': round(float(mean_luma[flash_peak_frame]), 4),
            'note': 'The last gallery frames ramp into a white ignition flash (peaking at 40.96 s); the 41.0 s sky frame continues the flash and dissolves out of it. The largest frame-to-frame change is therefore on the rising flank (~40.7 s), not at the 41.0 s boundary.',
        },
        'fade_66s': {
            'darkest_frame_in_window': fade_min_frame, 'darkest_s': round(fade_min_frame / FPS, 3),
            'darkest_luma': round(float(mean_luma[fade_min_frame]), 4),
            'note': 'Whale scene fades to black (65.96–66.04 s) and the dawn shot fades in; the largest change is on the fade-in flank (~66.21 s).',
        },
        'black_runs': 'Opening fade-in from black (0–0.12 s), deliberate black-out before the lamp-room cut (8.75–9.0 s), black dip at the whale→dawn transition (65.96–66.04 s), closing fade to black (78.46–78.5 s).',
    },
    'audio_onsets': {
        'ignition_boom_band_35_140Hz': {'expected_s': 41.0, 'threshold_onset_s': round(float(ign_on), 3), 'peak_s': round(float(ign_peak), 3), 'bandpeak_abs': round(ign_lvl, 4)},
        'ignition_onset_minus_planned_cut_ms': round((ign_on - 41.0) * 1000, 1),
        'ignition_onset_minus_flash_peak_ms': round((ign_on - flash_peak_frame / FPS) * 1000, 1),
        'ignition_onset_minus_sky_boundary_frame_ms': round((ign_on - 984 / FPS) * 1000, 1),
        'title_boom_band_30_120Hz_peak_s': round(float(ttl_peak), 3),
    },
    'audio_duration_s': round(len(a) / sr, 3),
    'note': 'Video cuts are measured on 160×90 decoded frames (one frame = 41.7 ms). Audio onset uses a 12 ms RMS envelope of a 35–140 Hz band-passed decode, so a threshold crossing is intentionally not sample-exact; +18 ms is within one frame.',
}
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'av_sync.json'), 'w') as f:
    json.dump(result, f, indent=1)
print('frames', n, 'hard cuts ok', hard_ok)
for c in cuts:
    print(f"  {c['name']:15s} {c['planned_s']:5.1f}s {c['transition_kind']:5s} -> peak change {c['largest_change_s']:6.3f}s ({c['largest_change_minus_planned_ms']:+.0f} ms)  luma@intended {c['luma_at_intended_frame']}")
print('flash peak', flash_peak_frame, flash_peak_frame / FPS, 'fade dip', fade_min_frame, fade_min_frame / FPS)
print('audio onsets', result['audio_onsets'])
print('blank runs', [(r['start_s'], r['end_s']) for r in blank_runs])
