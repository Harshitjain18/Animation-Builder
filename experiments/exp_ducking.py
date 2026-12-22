#!/usr/bin/env python3
"""Experiment: how much does dialogue-keyed auto-ducking actually help?

Reconstructs the raw (pre-duck) buses from the cached stems with the exact bus gains used by
build_audio.py, then compares them with the ducked stems written by the mixer. Same samples,
same gains — a direct A/B, not an estimate.
"""
import json
import os
import sys

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(ROOT, 'src', 'audio'))
from synth import read_track, rms, to_db, db  # noqa: E402
import build_audio as ba  # noqa: E402

OUT = os.path.join(ROOT, 'out')
STEMS = os.path.join(OUT, 'audio', 'stems')
tl = json.load(open(os.path.join(OUT, 'timeline.base.json')))
vm = json.load(open(os.path.join(OUT, 'audio', 'voice_manifest.json')))
rep = json.load(open(os.path.join(OUT, 'audio', 'audio_report.json')))
SR = 48000


def cache(name):
    return np.load(os.path.join(STEMS, f'cache_{name}.npy')).astype(np.float64)


def stem(name):
    x, sr = read_track(os.path.join(STEMS, name))
    assert sr == SR
    if x.ndim == 1:
        x = np.stack([x, x])
    return x / 0.9  # build_audio exports stems with a 0.9 trim


n = int(tl['duration'] * SR)
voice = cache('voice')[:, :n]
music_b, _ = ba.normalize_bus(cache('music')[:, :n].copy(), ba.MUSIC_REF_DB, limit=0.92)
amb_b = cache('ambience')[:, :n] * ba.AMB_GAIN
sfx_b = cache('sfx')[:, :n] * ba.SFX_GAIN
imp_b = cache('sfx_impacts')[:, :n] * ba.SFX_GAIN
music_d = stem('music_ducked.wav')[:, :n]
amb_d = stem('ambience_ducked.wav')[:, :n]
sfx_d = stem('sfx_ducked.wav')[:, :n]  # includes impacts

bed_raw = music_b + amb_b + sfx_b + imp_b
bed_duck = music_d + amb_d + sfx_d


def seg_db(x, a, b):
    return to_db(rms(x[:, int(a * SR):int(b * SR)]))


cue_rows = []
for cue in tl['cues']:
    m = vm['cues'][cue['id']]
    a = cue['start'] + 0.08
    b = min(cue['start'] + m['duration'] - 0.05, tl['duration'])
    cue_end = cue['start'] + m['duration']
    v = seg_db(voice, a, b)
    raw = seg_db(bed_raw, a, b)
    duck = seg_db(bed_duck, a, b)
    cue_rows.append({
        'cue': cue['id'], 'speaker': cue['speaker'], 'start': round(cue['start'], 2), 'end': round(cue_end, 2),
        'voice_dbfs': round(v, 2), 'bed_raw_dbfs': round(raw, 2), 'bed_ducked_dbfs': round(duck, 2),
        'snr_raw_db': round(v - raw, 2), 'snr_ducked_db': round(v - duck, 2),
        'duck_reduction_db': round(raw - duck, 2),
    })

dur = tl['duration']
speech_total = sum(vm['cues'][cue['id']]['duration'] for cue in tl['cues'])
scene_rows = []
for sc in tl['scenes']:
    a, b = sc['start'], sc['end']
    scene_rows.append({
        'scene': sc['id'],
        'music_raw_dbfs': round(seg_db(music_b, a, b), 2),
        'music_ducked_dbfs': round(seg_db(music_d, a, b), 2),
        'amb_raw_dbfs': round(seg_db(amb_b, a, b), 2),
        'amb_ducked_dbfs': round(seg_db(amb_d, a, b), 2),
        'sfx_raw_dbfs': round(seg_db(sfx_b + imp_b, a, b), 2),
        'sfx_ducked_dbfs': round(seg_db(sfx_d, a, b), 2),
        'bed_raw_dbfs': round(seg_db(bed_raw, a, b), 2),
        'bed_ducked_dbfs': round(seg_db(bed_duck, a, b), 2),
        'bed_reduction_db': round(seg_db(bed_raw, a, b) - seg_db(bed_duck, a, b), 2),
    })

during = []
for cue in tl['cues']:
    m = vm['cues'][cue['id']]
    during.append((cue['start'] + 0.08, cue['start'] + m['duration'] - 0.05))
slices = [slice(int(a * SR), int(b * SR)) for a, b in during]
v_all = np.concatenate([voice[:, s] for s in slices], axis=1)
raw_all = np.concatenate([bed_raw[:, s] for s in slices], axis=1)
duck_all = np.concatenate([bed_duck[:, s] for s in slices], axis=1)

result = {
    'generatedBy': 'experiments/exp_ducking.py',
    'note': 'A/B on identical stems: raw pre-duck buses (rebuilt from cache with mixer gains) vs ducked stems exported by build_audio.py. RMS over each cue body (start+0.08s .. end-0.05s); pre-master levels (final loudnorm shifts both equally).',
    'timeline_speech_seconds': round(speech_total, 2),
    'timeline_speech_fraction': round(speech_total / dur, 3),
    'overall_during_speech': {
        'voice_dbfs': round(to_db(rms(v_all)), 2),
        'bed_raw_dbfs': round(to_db(rms(raw_all)), 2),
        'bed_ducked_dbfs': round(to_db(rms(duck_all)), 2),
        'snr_raw_db': round(to_db(rms(v_all)) - to_db(rms(raw_all)), 2),
        'snr_ducked_db': round(to_db(rms(v_all)) - to_db(rms(duck_all)), 2),
        'snr_gain_db': round(to_db(rms(raw_all)) - to_db(rms(duck_all)), 2),
    },
    'cues': cue_rows,
    'scenes': scene_rows,
    'mix_report_snr_db': {'mean': rep['mean_dialogue_snr_db']},
}
os.makedirs(os.path.join(OUT, 'experiments'), exist_ok=True)
with open(os.path.join(OUT, 'experiments', 'ducking.json'), 'w') as f:
    json.dump(result, f, indent=1)
print('overall', result['overall_during_speech'])
print('speech fraction', result['timeline_speech_fraction'])
for s in scene_rows:
    print(f"  {s['scene']:9s} music {s['music_raw_dbfs']:6.1f}->{s['music_ducked_dbfs']:6.1f}  amb {s['amb_raw_dbfs']:6.1f}->{s['amb_ducked_dbfs']:6.1f}  sfx {s['sfx_raw_dbfs']:6.1f}->{s['sfx_ducked_dbfs']:6.1f}  bed {s['bed_raw_dbfs']:6.1f}->{s['bed_ducked_dbfs']:6.1f} ({s['bed_reduction_db']:+.1f} dB)")
print('cue SNR raw range', min(c['snr_raw_db'] for c in cue_rows), '..', max(c['snr_raw_db'] for c in cue_rows), '-> ducked', min(c['snr_ducked_db'] for c in cue_rows), '..', max(c['snr_ducked_db'] for c in cue_rows))
