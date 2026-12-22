#!/usr/bin/env python3
"""Signal — original procedural score (80 bpm, E minor → G major dawn).

Score pack contract: `build_score(tl, cfg) -> stereo Track`. Scene start times are read
from the compiled timeline when available, so the score follows the screenplay if the
timing changes; the absolute constants below are the fallback.

Structure (absolute film seconds, default timings):
  0.0– 8.5  station : night-watch pad (Em9 → Cmaj7#11), celesta motif, soft plucked pulse
  8.5–15.5  carrier : searching ostinato, string swell, lift at the carrier lock (10.5),
                      Cadd9 → Am7, half-step rise into the field
 15.5–23.5  field   : full theme over Em → C → D, strings/horn/celesta, choir, harp, timpani
 23.5–30.5  dawn    : G → C → D → final G bloom at 28.15 (end-card title 27.25→28.2)
"""
import math

import numpy as np

from synth import SR, sec, midi, Track, pan_gains
import instruments as ins

DUR = 30.5
BEAT = 0.75
FALLBACK_MARKS = {'station': 0.0, 'carrier': 8.5, 'field': 15.5, 'dawn': 23.5}


def build_score(tl=None, cfg=None):
    dur = DUR
    marks = dict(FALLBACK_MARKS)
    if isinstance(tl, (int, float)):
        dur = float(tl)
    elif isinstance(tl, dict):
        if tl.get('duration'):
            dur = float(tl['duration'])
        for sc in tl.get('scenes', []):
            sid = sc.get('id')
            if sid in marks and sc.get('start') is not None:
                marks[sid] = float(sc['start'])
    return _build_score(dur, marks, cfg or {})


def _build_score(dur=DUR, marks=None, cfg=None):
    marks = marks or FALLBACK_MARKS
    st = marks['station']      # 0.0
    ca = marks['carrier']      # 8.5
    fi = marks['field']        # 15.5
    da = marks['dawn']         # 23.5
    lock = ca + 2.0            # carrier lock (visual + musical lift)

    tr = Track(dur, 'music')
    A = tr.add

    def cel(m, t, d=1.9, vel=0.42, pan=0.0, gain=1.0):
        A(ins.keys('celesta', m, d, vel, pan), t, gain)

    def glk(m, t, d=1.8, vel=0.32, pan=0.0, gain=1.0):
        A(ins.keys('glock', m, d, vel, pan), t, gain)

    def strpad(midis, t, d, vel=0.5, **kw):
        A(ins.pad(midis, d, vel=vel, **kw), t)

    def strm(m, t, d, vel=0.65, pan=0.0, gain=1.0, **kw):
        A(ins.strings(m, d, vel=vel, pan=pan, **kw), t, gain)

    def horn(m, t, d, vel=0.52, pan=-0.12, gain=1.0, **kw):
        A(ins.horn(m, d, vel=vel, **kw), t, gain, pan=pan)

    def bass(m, t, d, vel=0.55, gain=1.0):
        A(ins.bass(m, d, vel=vel), t, gain, pan=0.0)

    def choir(midis, t, d, vel=0.4, **kw):
        A(ins.choir(midis, d, vel=vel, **kw), t)

    def harp_roll(notes, t, step=0.055, vel=0.32, gain=1.8, d=1.9):
        for i, m in enumerate(notes):
            pan = -0.35 + 0.7 * (i / max(1, len(notes) - 1))
            A(ins.pluck(m, d, vel, 0.6, pan=pan, seed=i), t + i * step, gain)

    def shaker_run(t0, t1, step=0.1875, v0=0.22, v1=0.3, pan=0.32, gain=0.78):
        n = int((t1 - t0) / step + 1e-6)
        for i in range(n):
            t = t0 + i * step
            u = i / max(1, n - 1)
            v = (v0 + (v1 - v0) * (u ** 1.4)) * [0.9, 0.55, 0.7, 0.55][i % 4]
            A(ins.shaker(vel=v, pan=pan, seed=200 + int(round(t * 100))), t, gain)

    # ================================================================== 1. STATION
    strpad([40, 47, 52, 54, 59], st + 0.0, 4.9, vel=0.46, attack=1.6, release=1.4, cutoff=520, sub=0.42, seed=2)
    strpad([36, 48, 52, 55, 59, 64], st + 4.5, 4.0, vel=0.42, attack=0.9, release=1.2, cutoff=720, sub=0.3, seed=3)
    bass(40, st + 0.5, 4.0, vel=0.45)
    bass(36, st + 4.6, 3.5, vel=0.44)
    strm(40, st + 0.5, 3.5, vel=0.3, cutoff=460, attack=0.8, release=0.9, seed=4)
    strm(36, st + 4.6, 3.4, vel=0.3, cutoff=520, attack=0.6, release=1.0, seed=5)
    harp_roll([40, 47, 52, 59, 64], st + 0.55, 0.09, 0.22, 1.5, 2.4)
    harp_roll([48, 52, 55, 59, 64, 67], st + 4.55, 0.085, 0.22, 1.5, 2.4)
    # celesta motif: B4 E5 D5 B4 | A4 C5 B4 G4
    for i, (t, m, v, p) in enumerate([
        (1.5, 71, 0.5, -0.15), (2.1, 76, 0.46, 0.12), (2.75, 74, 0.44, -0.05), (3.4, 71, 0.46, 0.15),
        (4.7, 69, 0.42, -0.12), (5.3, 72, 0.4, 0.1), (5.95, 71, 0.44, -0.1), (6.65, 67, 0.4, 0.12),
    ]):
        cel(m, st + t, 2.1, v, p)
    glk(88, st + 2.1, 1.8, 0.16, 0.25, 0.8)
    glk(91, st + 5.3, 1.8, 0.14, -0.25, 0.8)
    # night-watch plucked pulse (Em → C)
    pulse_pat = [40, 47, 40, 47, 36, 43, 36, 43, 36, 43]
    for k, m in enumerate(pulse_pat):
        A(ins.pluck(m, 0.8, 0.22 + 0.03 * (k % 2), 0.32, pan=-0.12 if k % 2 else 0.12, seed=k, body=0.2),
          st + 0.75 + k * BEAT, 1.35)
    A(ins.timpani(40, 2.2, vel=0.26), st + 0.75)
    A(ins.timpani(36, 2.2, vel=0.24), st + 4.55)

    # ================================================================== 2. CARRIER
    # searching: Em pad + hesitant motif + quiet ostinato + swell into the lock
    strpad([40, 47, 52, 59, 64], ca + 0.0, 2.35, vel=0.42, attack=0.5, release=0.8, cutoff=620, seed=10, sub=0.34)
    bass(40, ca + 0.1, 1.7, vel=0.48)
    for t, m, v, p in [(0.4, 76, 0.34, 0.12), (0.85, 74, 0.32, -0.12), (1.3, 71, 0.36, 0.08)]:
        cel(m, ca + t, 1.4, v, p)
    for i, m in enumerate([52, 59, 64, 59, 67]):
        A(ins.pluck(m, 0.6, 0.34, 0.42, pan=-0.16 + 0.08 * (i % 3), seed=40 + i, body=0.2), ca + 0.1 + i * 0.375, 1.6)
    A(ins.timpani(40, 2.0, vel=0.4), ca + 0.0)
    A(ins.timpani(40, 2.0, vel=0.3), ca + 0.75)
    shaker_run(ca + 0.1, lock - 0.05, 0.1875, 0.14, 0.2, gain=0.7)
    strm(64, ca + 0.8, 1.15, vel=0.32, cutoff=1800, attack=0.8, release=0.25, swell=0.5, seed=11)
    strm(71, ca + 0.95, 1.05, vel=0.3, cutoff=2000, attack=0.7, release=0.25, swell=0.5, seed=12)

    # carrier lock: Cadd9 lift
    strpad([48, 52, 55, 59, 62, 67], lock - 0.05, 2.85, vel=0.54, attack=0.18, release=0.9, cutoff=1500, seed=13, sub=0.3)
    choir([55, 60, 64, 67, 72], lock + 0.0, 2.8, vel=0.34, vowel='oo', attack=0.4, release=1.1, seed=14, swell=0.35)
    bass(36, lock + 0.0, 2.3, vel=0.62)
    A(ins.timpani(36, 2.4, vel=0.65), lock)
    harp_roll([48, 55, 60, 62, 64, 67, 72], lock + 0.05, 0.055, 0.34, 1.9, 2.2)
    # locked ostinato over C
    c_ost = [48, 55, 60, 64, 67, 64]
    for i, m in enumerate(c_ost):
        t = lock + 0.05 + i * 0.375
        acc = 1.0 if i % 4 == 0 else 0.82
        A(ins.pluck(m, 0.55, 0.45 * acc, 0.55, pan=-0.24 + 0.1 * (i % 3), seed=50 + i), t, 2.0)
        A(ins.strings(m + 12, 0.33, vel=0.32 * acc, attack=0.02, release=0.12, cutoff=1700, seed=60 + i,
                      width=0.4, sub=0.0), t, 1.0)
    # motif in C: G4 C5 B4 G4 (strings + horn + celesta)
    for i, (t, m, d) in enumerate([(0.1, 67, 0.55), (0.63, 72, 0.55), (1.15, 71, 0.62), (1.7, 67, 0.6)]):
        strm(m, lock + t, d + 0.15, vel=0.55, pan=0.14, attack=0.05, release=0.2, cutoff=2700, swell=0.3, seed=21 + i)
        horn(m - 12, lock + t, d, vel=0.42, cutoff=1000, gain=1.05)
        cel(m + 12, lock + t, 1.9, 0.32, 0.2 * (-1) ** i)
    A(ins.timpani(36, 2.0, vel=0.34), lock + 0.75)
    A(ins.timpani(36, 2.0, vel=0.38), lock + 1.5)

    # Am7: the question
    am = lock + 2.25
    strpad([45, 52, 57, 60, 64, 67], am - 0.1, 2.9, vel=0.5, attack=0.3, release=1.0, cutoff=1300, seed=15, sub=0.3)
    choir([57, 60, 64, 67, 72], am + 0.0, 2.8, vel=0.32, vowel='oh', attack=0.4, release=1.0, seed=16)
    bass(45, am + 0.05, 2.4, vel=0.56)
    A(ins.timpani(45, 2.0, vel=0.55), am + 0.05)
    harp_roll([45, 52, 57, 60, 64, 67, 72], am + 0.05, 0.06, 0.3, 1.8, 2.2)
    am_ost = [45, 52, 57, 60, 64, 60, 57]
    for i, m in enumerate(am_ost):
        t = am + 0.05 + i * 0.375
        acc = 1.0 if i % 4 == 0 else 0.82
        A(ins.pluck(m, 0.55, 0.42 * acc, 0.52, pan=-0.22 + 0.09 * (i % 3), seed=70 + i), t, 1.9)
        A(ins.strings(m + 12, 0.33, vel=0.3 * acc, attack=0.02, release=0.12, cutoff=1600, seed=80 + i,
                      width=0.4, sub=0.0), t, 1.0)
    for i, (t, m, d) in enumerate([(0.3, 76, 0.5), (0.88, 72, 0.5), (1.43, 71, 0.5), (1.98, 69, 0.55)]):
        strm(m, am + t, d + 0.18, vel=0.56, pan=0.14, attack=0.05, release=0.22, cutoff=2700, swell=0.3, seed=31 + i)
        horn(m - 12, am + t, d, vel=0.44, cutoff=1000, gain=1.05)
        cel(m + 12, am + t, 1.9, 0.32, 0.2 * (-1) ** i)
    A(ins.timpani(45, 2.0, vel=0.36), am + 0.75)
    A(ins.timpani(45, 2.0, vel=0.42), am + 1.5)
    shaker_run(lock, fi - 0.1, 0.1875, 0.22, 0.36, gain=0.78)
    # rise into the field
    strpad([45, 52, 57, 64, 69, 71], fi - 1.0, 1.15, vel=0.36, attack=0.7, release=0.4, cutoff=1400, seed=17)
    strm(71, fi - 0.95, 1.05, vel=0.42, cutoff=2300, attack=0.7, release=0.25, swell=0.5, seed=18)
    strm(76, fi - 0.85, 0.95, vel=0.42, cutoff=2500, attack=0.6, release=0.25, swell=0.5, seed=19)
    A(ins.timpani(45, 2.0, vel=0.5), fi - 0.45)

    # ================================================================== 3. FIELD
    field_chords = [
        # (t, d, pad_midis, bass_m, choir_midis, timp_m, timp_vel, roll_notes)
        (fi + 0.0, 3.4, [40, 47, 52, 59, 64, 67], 40, [52, 59, 64, 67, 71, 76], 40, 0.82, [40, 47, 52, 59, 64, 67, 71, 76]),
        (fi + 3.0, 3.35, [48, 52, 55, 60, 64, 67], 36, [55, 60, 64, 67, 72, 76], 36, 0.68, [48, 52, 55, 60, 64, 67, 72, 76]),
        (fi + 6.0, 2.3, [50, 57, 62, 66, 69, 74], 38, [57, 62, 66, 69, 74, 78], 38, 0.78, [50, 57, 62, 66, 69, 74, 78]),
    ]
    for i, (t, d, pm, bm, cm, tm, tv, roll) in enumerate(field_chords):
        strpad(pm, t - 0.08, d, vel=0.58 - 0.02 * i, attack=0.42, release=0.95, cutoff=1500, seed=20 + i * 2, sub=0.32)
        choir(cm, t, d - 0.12, vel=0.46 - 0.01 * i, vowel='ah', attack=0.55, release=1.05, seed=21 + i * 2)
        bass(bm, t, d - 0.45, vel=0.6)
        A(ins.timpani(tm, 2.6, vel=tv), t)
        harp_roll(roll, t + 0.06, 0.055, 0.36, 1.9, 2.2)

    theme3 = [
        (fi + 0.1, 71, 0.55), (fi + 0.7, 76, 0.55), (fi + 1.3, 74, 0.5), (fi + 1.85, 71, 0.55), (fi + 2.4, 67, 0.5),
        (fi + 3.05, 72, 0.55), (fi + 3.65, 76, 0.55), (fi + 4.25, 74, 0.5), (fi + 4.8, 72, 0.55), (fi + 5.35, 67, 0.5),
        (fi + 6.05, 69, 0.5), (fi + 6.55, 74, 0.45), (fi + 7.0, 78, 0.95),
    ]
    for i, (t, m, d) in enumerate(theme3):
        last = i == len(theme3) - 1
        strm(m, t, d + 0.2, vel=0.68 if not last else 0.7, pan=0.12, attack=0.055, release=0.3,
             cutoff=3200, swell=0.35, seed=120 + i)
        horn(m - 12, t, d + 0.05, vel=0.5 if not last else 0.54, cutoff=1050, gain=1.05)
        cel(m + 12, t, 1.9, 0.32, 0.22 * (-1) ** i)

    # harp 8ths under the field chords
    harp_pat = [
        (fi + 0.1, [52, 59, 64, 67, 71, 67, 64, 59]),
        (fi + 3.1, [48, 55, 60, 64, 67, 72, 67, 64]),
        (fi + 6.1, [50, 57, 62, 66, 69]),
    ]
    for t0, pat in harp_pat:
        for i, m in enumerate(pat):
            acc = 1.0 if i % 4 == 0 else 0.8
            A(ins.pluck(m, 0.9, 0.34 * acc, 0.6, pan=0.28 * (-1) ** i, seed=i, body=0.15), t0 + i * 0.375, 1.35)

    # percussion: D roll into dawn
    for t, v in [(fi + 6.9, 0.42), (fi + 7.22, 0.48), (fi + 7.5, 0.56), (fi + 7.72, 0.64)]:
        A(ins.timpani(38, 2.0, vel=v), t)
    shaker_run(fi + 0.1, fi + 3.0, 0.1875, 0.2, 0.22, gain=0.72)
    shaker_run(fi + 3.0, da - 0.05, 0.1875, 0.24, 0.42, gain=0.78)
    # lift into dawn
    strm(74, fi + 6.9, 1.1, vel=0.38, cutoff=2300, attack=0.6, release=0.3, swell=0.5, seed=160, pan=-0.1)
    strm(81, fi + 7.1, 0.9, vel=0.34, cutoff=2500, attack=0.5, release=0.3, swell=0.5, seed=161, pan=0.12)

    # ================================================================== 4. DAWN
    final_g = da + 4.65  # 28.15
    dawn_chords = [
        (da + 0.0, 2.4, [43, 50, 55, 59, 62, 67, 71], 43, [55, 59, 62, 67, 71, 74, 79], 43, 0.75, [43, 50, 55, 59, 62, 67, 71, 74, 79]),
        (da + 2.0, 2.1, [48, 52, 55, 60, 64, 67, 72], 36, [55, 60, 64, 67, 72, 76], 36, 0.52, [48, 52, 55, 60, 64, 67, 72, 76]),
        (da + 3.75, 1.15, [50, 57, 62, 66, 69, 74], 38, [57, 62, 66, 69, 74, 78], 38, 0.56, [50, 57, 62, 66, 69, 74, 78]),
    ]
    for i, (t, d, pm, bm, cm, tm, tv, roll) in enumerate(dawn_chords):
        strpad(pm, t - 0.06, d, vel=0.58 - 0.04 * i, attack=0.3, release=0.95, cutoff=1600, seed=30 + i * 2, sub=0.3)
        choir(cm, t, d - 0.08, vel=0.48 - 0.03 * i, vowel='ah', attack=0.32, release=1.0, seed=31 + i * 2, swell=0.3)
        bass(bm, t, d - 0.25, vel=0.6)
        A(ins.timpani(tm, 2.4, vel=tv), t)
        harp_roll(roll, t + 0.04, 0.045, 0.36, 1.85, 2.1)

    # final G bloom
    strpad([43, 50, 55, 59, 62, 67, 71, 74], final_g - 0.03, 2.36, vel=0.66, attack=0.14, release=1.45,
           cutoff=1850, seed=36, sub=0.34)
    strpad([67, 71, 74, 79, 83, 86], final_g + 0.01, 2.32, vel=0.34, attack=0.35, release=1.35,
           cutoff=3400, seed=37, sub=0.0, saw_mix=0.5, tri_mix=0.85)
    choir([55, 62, 67, 71, 74, 79, 83], final_g, 2.32, vel=0.64, vowel='ah', attack=0.2, release=1.45, seed=38, swell=0.45)
    bass(43, final_g, 1.75, vel=0.68)
    A(ins.timpani(43, 2.4, vel=0.86), final_g)
    harp_roll([55, 59, 62, 67, 71, 74, 79, 83, 86], final_g + 0.05, 0.045, 0.42, 1.9, 2.0)

    # dawn melody
    dawn_mel = [
        (da + 0.15, 74, 0.6), (da + 0.75, 79, 0.6), (da + 1.35, 76, 0.55), (da + 1.95, 74, 0.5),
        (da + 2.1, 76, 0.55), (da + 2.65, 74, 0.5), (da + 3.2, 72, 0.55),
        (da + 3.85, 69, 0.45), (da + 4.22, 74, 0.42),
    ]
    for i, (t, m, d) in enumerate(dawn_mel):
        strm(m, t, d + 0.2, vel=0.68, pan=0.12, attack=0.055, release=0.3, cutoff=3200, swell=0.3, seed=140 + i)
        horn(m - 12, t, d + 0.05, vel=0.52, cutoff=1150, gain=1.05)
        cel(m + 12, t, 2.0, 0.34, 0.2 * (-1) ** i)
    # final arrival: G5 + D5 (octave/5th), horn, celesta, glock
    strm(79, final_g, 1.55, vel=0.72, pan=0.1, attack=0.06, release=1.1, cutoff=3400, swell=0.35, seed=170)
    strm(74, final_g, 1.55, vel=0.56, pan=-0.14, attack=0.08, release=1.1, cutoff=3000, swell=0.3, seed=171)
    horn(67, final_g, 1.6, vel=0.58, cutoff=1200, gain=1.05, release=1.0)
    horn(79, final_g + 0.05, 1.35, vel=0.42, cutoff=1500, gain=0.8, release=0.95)
    cel(91, final_g, 2.2, 0.36, 0.15)
    glk(91, final_g + 0.02, 2.4, 0.42, 0.15)

    # dawn harp 8ths
    dawn_harp = [
        (da + 0.1, [55, 59, 62, 67, 71]),
        (da + 2.1, [60, 64, 67, 72]),
        (da + 3.8, [62, 66, 69, 74]),
    ]
    for t0, pat in dawn_harp:
        for i, m in enumerate(pat):
            A(ins.pluck(m, 0.95, 0.35, 0.6, pan=0.3 * (-1) ** i, seed=i, body=0.16), t0 + i * 0.375, 1.35)

    shaker_run(da + 0.1, da + 3.65, 0.1875, 0.22, 0.18, gain=0.7)
    # end-card sparkles
    for t, m, v, p in [
        (final_g + 0.05, 86, 0.38, -0.3), (final_g + 0.12, 90, 0.36, 0.1), (final_g + 0.19, 93, 0.36, 0.3),
        (final_g + 0.26, 95, 0.36, -0.1), (final_g + 0.33, 98, 0.38, 0.2), (final_g + 0.40, 103, 0.36, -0.25),
        (final_g + 0.85, 98, 0.24, 0.3), (final_g + 1.3, 103, 0.2, -0.3), (final_g + 1.85, 98, 0.14, 0.0),
    ]:
        glk(m, t, 2.2, v, p, 1.0)
    return tr


if __name__ == '__main__':
    import time
    from synth import write_track, peak, rms
    t0 = time.time()
    tr = build_score()
    print(f'score built in {time.time() - t0:.1f}s peak={peak(tr.buf):.3f} rms={rms(tr.buf):.4f}')
    write_track('/tmp/opencode/signal_score_preview.wav', tr.buf * 0.7)
