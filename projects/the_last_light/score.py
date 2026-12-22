#!/usr/bin/env python3
"""The Last Light — original procedural score (80 bpm, D major).

Structure (absolute film seconds):
  0.0– 9.0  storm: D-minor drone, tremolo bed, title braam, celesta theme hint
  9.0–20.5  lamp room: warm pads, music box, soft bass
 20.5–29.0  star-seed: wonder arpeggios, rising pad (G → Em9 → A7sus4)
 29.0–41.0  climb: 8th-note adventure ostinato, timpani, ignition fanfare at 39.0
 41.0–51.5  sky reveal: full theme over D–G–Bm–A
 51.5–66.0  whale encounter: tender pads, sparse celesta, harp rolls
 66.0–78.5  dawn: theme reprise, final cadence and D-major bloom at 74.0 (end card)
"""
import math
import numpy as np
from synth import SR, sec, midi, Track, pan_gains
import instruments as ins

DUR = 78.5
BEAT = 0.75


def build_score(tl=None, cfg=None):
    """Score pack contract: build_score(timeline_or_duration, cfg) -> stereo Track.

    The Last Light's bespoke score was written against absolute timestamps, so it only
    needs the duration (78.5 s). Kept legacy-compatible: a number is accepted as duration.
    """
    dur = DUR
    if isinstance(tl, (int, float)):
        dur = float(tl)
    elif isinstance(tl, dict) and tl.get('duration'):
        dur = float(tl['duration'])
    return _build_score(dur)


def _build_score(dur=DUR):
    tr = Track(dur, 'music')
    A = tr.add

    def cel(m, t, d=1.8, vel=0.5, pan=0.0):
        A(ins.keys('celesta', m, d, vel, pan), t)

    def glk(m, t, d=1.6, vel=0.35, pan=0.0, gain=1.0):
        A(ins.keys('glock', m, d, vel, pan), t, gain)

    def mbox(m, t, d=1.5, vel=0.22, pan=0.15):
        A(ins.keys('musicbox', m, d, vel, pan), t)

    def strpad(midis, t, d, vel=0.5, **kw):
        A(ins.pad(midis, d, vel=vel, **kw), t)

    def strm(m, t, d, vel=0.65, pan=0.0, gain=1.0, **kw):
        A(ins.strings(m, d, vel=vel, pan=pan, **kw), t, gain)

    def horn(m, t, d, vel=0.55, pan=-0.12, gain=1.0, **kw):
        A(ins.horn(m, d, vel=vel, **kw), t, gain, pan=pan)

    def bass(m, t, d, vel=0.55, gain=1.0):
        A(ins.bass(m, d, vel=vel), t, gain, pan=0.0)

    def choir(midis, t, d, vel=0.4, **kw):
        A(ins.choir(midis, d, vel=vel, **kw), t)

    def harp_roll(notes, t, step=0.06, vel=0.32, gain=1.7, d=1.8):
        for i, m in enumerate(notes):
            pan = -0.35 + 0.7 * (i / max(1, len(notes) - 1))
            A(ins.pluck(m, d, vel, 0.6, pan=pan, seed=i), t + i * step, gain)

    # ================================================================== 1. STORM (0–9)
    strpad([38, 45, 50, 53], 0.0, 9.4, vel=0.52, attack=2.6, release=2.2, cutoff=470, sub=0.45, seed=2)
    strpad([34, 46, 52, 57], 2.2, 6.9, vel=0.3, attack=2.4, release=2.0, cutoff=520, sub=0.2, seed=3)
    # low moving line
    strm(38, 0.45, 1.9, vel=0.42, cutoff=520, attack=0.5, release=0.7, seed=4)
    strm(34, 2.5, 1.6, vel=0.42, cutoff=500, attack=0.35, release=0.6, seed=5)
    strm(33, 4.15, 1.5, vel=0.45, cutoff=520, attack=0.3, release=0.6, seed=6)
    strm(38, 6.3, 2.6, vel=0.36, cutoff=560, attack=0.7, release=1.2, seed=7)
    # heartbeat timpani
    for t, v in [(0.38, 0.32), (1.12, 0.26), (2.0, 0.22), (3.35, 0.3), (4.05, 0.24), (6.9, 0.34), (8.15, 0.28)]:
        A(ins.timpani(38, 2.0, vel=v), t)
    # title choir + theme hint
    choir([50, 57, 62, 65], 5.55, 3.5, vel=0.42, vowel='oo', attack=1.15, release=2.0, seed=21)
    cel(66, 5.95, 1.6, 0.5, -0.15)
    cel(69, 6.65, 1.5, 0.46, 0.1)
    cel(74, 7.32, 2.6, 0.52, 0.0)
    glk(86, 7.35, 1.8, 0.25, 0.2, 0.7)
    cel(69, 8.55, 1.4, 0.34, -0.1)

    # ================================================================== 2a. LAMP ROOM TALK (9–20.5)
    strpad([50, 57, 61, 64, 66], 9.0, 6.2, vel=0.44, attack=0.8, release=1.5, cutoff=950, seed=12)
    strpad([47, 54, 57, 62, 66], 15.0, 5.7, vel=0.42, attack=0.7, release=1.4, cutoff=880, seed=13)
    bass(38, 9.15, 5.2, vel=0.5)
    bass(47, 15.1, 4.8, vel=0.46)
    harp_roll([50, 57, 62, 66, 69, 74], 9.15, 0.065, 0.3, 1.5)
    harp_roll([47, 54, 59, 62, 66, 71], 15.1, 0.065, 0.28, 1.5)
    # music box
    patD = [74, None, 78, 81, None, 78, 74, None, 76, 78, None, 74, 69, None, 71, 74]
    for i, m in enumerate(patD):
        if m is not None:
            mbox(m, 9.48 + i * 0.375, 1.5, 0.2 + 0.05 * ((i * 5) % 3) / 2, 0.22 + 0.16 * math.sin(i * 1.3))
    patB = [71, None, 74, 78, None, 74, 71, None, 69, 71, None, 74]
    for i, m in enumerate(patB):
        if m is not None:
            mbox(m, 15.5 + i * 0.375, 1.5, 0.2 + 0.05 * ((i * 3) % 3) / 2, 0.2 + 0.16 * math.sin(i * 1.1))
    # clock ticks
    for i in range(5):
        A(ins.tick(0.2, 1450 if i % 2 == 0 else 1150, -0.35), 9.7 + i * 0.75)

    # ================================================================== 2b. LUMA (20.5–29)
    strpad([43, 50, 59, 62, 69], 20.5, 4.8, vel=0.45, attack=0.7, release=1.3, cutoff=1350, seed=14)
    strpad([40, 47, 55, 62, 66], 24.8, 3.0, vel=0.42, attack=0.6, release=1.1, cutoff=1250, seed=15)
    strpad([45, 52, 57, 62, 64, 69], 27.25, 2.7, vel=0.5, attack=0.5, release=1.0, cutoff=1600, seed=16)
    bass(43, 20.65, 3.9, vel=0.46)
    bass(40, 24.9, 2.3, vel=0.44)
    bass(45, 27.35, 1.7, vel=0.5)
    harp_roll([43, 50, 55, 59, 62, 67], 20.6, 0.065, 0.28, 1.4)
    harp_roll([40, 47, 52, 55, 59, 64], 24.9, 0.065, 0.26, 1.4)
    harp_roll([45, 52, 57, 62, 64, 69], 27.35, 0.06, 0.3, 1.5)
    luma_mel = [(69, 0.8), (71, 0.8), (74, 1.3), (78, 1.4), (76, 0.9), (74, 0.9), (69, 1.2), (71, 0.9), (74, 0.8), (76, 0.8), (78, 1.2)]
    tt = 21.0
    for i, (m, d) in enumerate(luma_mel):
        cel(m, tt, 2.0, 0.5, 0.18 * (-1) ** i)
        if i in (2, 4, 8):
            cel(m - 12, tt, 1.8, 0.25, -0.15)
        tt += d
    for t, m, v in [(21.6, 86, 0.3), (22.15, 93, 0.26), (23.05, 90, 0.28), (24.05, 86, 0.24), (25.25, 98, 0.26), (26.6, 93, 0.22), (28.0, 98, 0.3)]:
        glk(m, t, 1.8, v, 0.3 if int(t * 7) % 2 else -0.3, 0.8)
    # rising strings swell into the climb
    strm(74, 27.0, 2.3, vel=0.42, cutoff=2400, attack=1.0, release=0.4, swell=0.5, seed=17)
    strm(69, 27.2, 2.2, vel=0.38, cutoff=2200, attack=1.0, release=0.4, swell=0.5, seed=18)

    # ================================================================== 3. GALLERY CLIMB (29–41)
    g_step = 0.375
    chords = [
        # (t0, n_steps, ostinato, root_midi)
        (29.0, 8, [50, 57, 62, 57, 50, 57, 64, 57], 38),      # D
        (32.0, 8, [43, 50, 55, 50, 43, 50, 59, 50], 43),      # G
        (35.0, 8, [47, 54, 59, 54, 47, 54, 62, 54], 47),      # Bm
        (38.0, 4, [45, 52, 57, 61], 45),                      # A (half-bar, 16th pulse)
    ]
    for ci, (t0, nsteps, pat, root) in enumerate(chords[:4]):
        step = g_step if ci < 3 else 0.25
        for i in range(nsteps):
            m = pat[i % len(pat)]
            t = t0 + i * step
            acc = 1.0 if i % 4 == 0 else (0.82 if i % 2 == 0 else 0.7)
            A(ins.pluck(m, 0.55, 0.62 * acc, 0.62, pan=-0.25 + 0.1 * (i % 3), seed=i), t, 2.3)
            A(ins.strings(m, 0.33, vel=0.4 * acc, attack=0.02, release=0.12, cutoff=1500, seed=i + ci * 9, width=0.4,
                          sub=0.0), t, 1.0)
        # sustained pad + bass
        if ci == 0:
            strpad([50, 57, 62, 66], 29.0, 3.3, vel=0.36, attack=0.25, release=0.6, cutoff=1150, seed=31)
        elif ci == 1:
            strpad([43, 50, 55, 59, 62], 32.0, 3.3, vel=0.36, attack=0.25, release=0.6, cutoff=1150, seed=32)
        elif ci == 2:
            strpad([47, 54, 59, 62, 66], 35.0, 3.3, vel=0.38, attack=0.25, release=0.6, cutoff=1200, seed=33)
        bass(root, t0, 1.35, vel=0.62)
        bass(root, t0 + 1.5, 1.3, vel=0.52)
    # A chord short pad and bass
    strpad([45, 52, 57, 61, 64], 38.0, 1.35, vel=0.42, attack=0.15, release=0.25, cutoff=1400, seed=34)
    bass(45, 38.0, 0.9, vel=0.62)
    for i in range(4):
        t = 38.0 + i * 0.25
        A(ins.pluck([69, 71, 73, 76][i], 0.4, 0.55, 0.66, pan=0.2, seed=30 + i), t, 1.8)
    # timpani + toms + shaker
    for t, m, v in [(29.0, 38, 0.55), (32.0, 43, 0.5), (35.0, 47, 0.52), (38.0, 45, 0.55), (38.25, 45, 0.35), (38.5, 45, 0.45), (38.75, 45, 0.55)]:
        A(ins.timpani(m, 1.8, vel=v), t)
    for t, v in [(29.0, 0.6), (30.5, 0.42), (32.0, 0.58), (33.5, 0.42), (35.0, 0.58), (36.5, 0.42), (37.25, 0.4), (38.0, 0.55), (38.5, 0.45)]:
        A(ins.tom(78 if v > 0.5 else 92, 0.45, vel=v, pan=-0.08), t, 0.9)
    k = 0
    for i in range(int((39.0 - 29.0) / 0.1875)):
        t = 29.0 + i * 0.1875
        v = [0.42, 0.2, 0.3, 0.2][i % 4] * (1 + 0.3 * (t - 29.0) / 10.0)
        A(ins.shaker(vel=v, pan=0.32, seed=i), t, 0.75)

    # adventure melody (strings + horn)
    adv = [
        (29.25, 66, 0.55), (29.85, 69, 0.5), (30.4, 76 - 0, 0.7),  # placeholder replaced below
    ]
    adv = [
        (29.25, 74, 0.5), (29.85, 78, 0.45), (30.4, 76, 0.65), (31.15, 74, 0.5), (31.7, 69, 0.7),
        (32.2, 71, 0.45), (32.75, 74, 0.6), (33.4, 76, 0.45), (34.0, 74, 0.6), (34.7, 71, 0.55),
        (35.1, 74, 0.45), (35.65, 78, 0.5), (36.2, 81, 0.8), (37.05, 78, 0.4), (37.5, 76, 0.42),
        (38.0, 69, 0.32), (38.35, 71, 0.3), (38.65, 73, 0.32),
        (39.0, 74, 0.8), (39.45, 78, 0.75), (39.9, 81, 1.0),
    ]
    for i, (t, m, d) in enumerate(adv):
        big = t >= 39.0
        strm(m, t, d + 0.18, vel=0.66 if big else 0.6, pan=0.18, attack=0.045, release=0.22, cutoff=3300 if big else 2800, swell=0.3, seed=100 + i)
        horn(m - 12, t, d + 0.08, vel=0.5 if big else 0.42, cutoff=1050, gain=1.1)
    # ignition at 39.0
    strpad([50, 57, 62, 66, 69, 74], 38.95, 2.7, vel=0.62, attack=0.12, release=1.1, cutoff=2000, seed=35, sub=0.3)
    strpad([62, 66, 69, 74, 78, 81], 39.05, 2.5, vel=0.42, attack=0.3, release=1.0, cutoff=3200, seed=36, sub=0.0, saw_mix=0.5, tri_mix=0.8)
    choir([50, 57, 62, 66, 69, 74], 39.0, 2.6, vel=0.6, vowel='ah', attack=0.16, release=1.15, seed=41)
    bass(38, 39.0, 2.0, vel=0.8)
    A(ins.timpani(38, 2.6, vel=0.95), 39.0)
    for i, m in enumerate([86, 90, 93, 98, 102, 105, 110]):
        glk(m, 39.02 + i * 0.065, 1.4, 0.42, -0.4 + 0.13 * i, 1.0)
    harp_roll([62, 66, 69, 74, 78, 81, 86], 39.05, 0.045, 0.42, 2.0, 1.6)

    # ================================================================== 4a. SKY REVEAL (41–51.5)
    sky_chords = [
        (41.3, 3.6, [38, 45, 50, 57, 62, 66], 38, [50, 57, 62, 66, 69, 74]),      # D
        (44.6, 3.3, [43, 50, 55, 59, 62, 67], 43, [55, 59, 62, 67, 71, 74]),      # G
        (47.6, 3.3, [47, 54, 59, 62, 66], 47, [47, 54, 59, 62, 66, 71]),          # Bm
        (50.6, 3.3, [45, 52, 57, 61, 64], 45, [57, 61, 64, 69, 73, 76]),          # A
    ]
    for i, (t, d, pm, bm, cm) in enumerate(sky_chords):
        v = 0.56 if i == 0 else (0.5 if i < 3 else 0.44)
        strpad(pm, t, d + 0.3, vel=v, attack=0.6 if i == 0 else 0.45, release=1.2, cutoff=1500, seed=50 + i, sub=0.3)
        choir(cm, t, d + 0.1, vel=0.48 if i < 3 else 0.4, vowel='ah', attack=0.8, release=1.3, seed=60 + i)
        bass(bm, t, d - 0.25, vel=0.58)
        harp_roll([bm + 12] + [pm[min(i, len(pm) - 1)] + 12 for i in (1, 2, 3, 4, 4)], t + 0.05, 0.06, 0.36, 1.9, 2.0)
    # theme (absolute time + duration in seconds; beat = 0.75)
    theme = [
        (41.6, 66, 0.75), (42.35, 69, 0.75), (43.1, 74, 1.125), (44.225, 69, 0.375),
        (44.6, 71, 1.125), (45.725, 69, 0.375), (46.1, 67, 0.75), (46.85, 64, 0.75),
        (47.6, 62, 0.5625), (48.1625, 66, 0.5625), (48.725, 71, 1.125), (49.85, 69, 0.75),
        (50.6, 67, 0.75), (51.35, 64, 0.75), (52.1, 69, 1.5),
    ]
    for i, (t, m, d) in enumerate(theme):
        big = i < 12
        strm(m, t, d + 0.22, vel=0.68 if big else 0.55, pan=0.12, attack=0.055, release=0.3, cutoff=3200 if big else 2400, swell=0.35, seed=120 + i)
        horn(m - 12, t, d + 0.05, vel=0.5 if big else 0.4, cutoff=1050, gain=1.05)
        cel(m + 12, t, 1.9, 0.34 if big else 0.28, 0.25 * (-1) ** i)
    # glock flourishes
    for t0, notes in [(44.6, [86, 90, 93, 98, 93, 90, 86]), (47.6, [83, 86, 90, 95, 90, 86, 83]), (50.6, [81, 85, 88, 93, 88, 85, 81])]:
        for i, m in enumerate(notes):
            glk(m, t0 + i * 0.14, 1.5, 0.3, 0.35 * (-1) ** i, 0.85)
    # timpani
    A(ins.timpani(38, 2.6, vel=0.75), 41.05)
    for t, m, v in [(47.1, 47, 0.4), (47.3, 47, 0.5), (47.5, 47, 0.58), (47.6, 47, 0.6), (50.6, 45, 0.5), (53.6, 38, 0.42)]:
        A(ins.timpani(m, 2.0, vel=v), t)

    # ================================================================== 4b. WHALE ENCOUNTER (51.5–66)
    enc_chords = [
        (53.6, 4.4, [50, 57, 62, 64, 66], 38, 'oo'),          # Dadd9
        (57.6, 4.2, [47, 54, 57, 62, 66], 47, 'oo'),          # Bm7
        (61.5, 3.0, [43, 50, 55, 59, 62], 43, 'oo'),          # G
        (64.1, 2.6, [45, 52, 57, 61, 64], 45, 'ah'),          # A
    ]
    for i, (t, d, pm, bm, vow) in enumerate(enc_chords):
        vel = 0.42 if i < 2 else (0.38 if i == 2 else 0.46)
        strpad(pm, t, d + 0.3, vel=vel, attack=0.8, release=1.5, cutoff=1000, seed=70 + i, sub=0.3)
        choir([pm[0] + 12, pm[1] + 12, pm[2] + 12, pm[3] + 12], t, d + 0.1, vel=0.27 if i < 3 else 0.34, vowel=vow, attack=0.9, release=1.5, seed=80 + i)
        bass(bm, t + 0.05, d - 0.35, vel=0.46)
    for t, notes in [(53.8, [50, 57, 62, 66, 69, 74]), (57.8, [47, 54, 59, 62, 66, 71]), (61.65, [43, 50, 55, 59, 62, 67]), (64.2, [45, 52, 57, 61, 64, 69])]:
        harp_roll(notes, t, 0.22, 0.3, 1.6, 2.2)
    enc_mel = [(53.7, 74), (54.42, 78), (55.15, 76), (55.82, 74), (56.5, 69),
               (57.75, 71), (58.45, 74), (59.15, 78), (59.9, 76), (60.6, 74), (61.3, 71),
               (62.15, 67), (62.9, 71), (63.7, 74),
               (64.32, 69), (65.05, 73), (65.62, 76)]
    for i, (t, m) in enumerate(enc_mel):
        cel(m, t, 2.0, 0.42, 0.18 * (-1) ** i)
    cel(66.0, 1.8, 0.32, 0.0) if False else None
    cel(74, 65.95, 1.8, 0.3, 0.0)

    # ================================================================== 5. DAWN (66–78.5)
    dawn_chords = [
        (66.1, 2.9, [38, 45, 50, 57, 62, 66], 38, [62, 66, 69, 74, 78]),         # D
        (68.8, 2.8, [43, 50, 55, 59, 62, 67], 43, [59, 62, 67, 71, 74]),         # G
        (71.4, 1.5, [42, 50, 57, 62, 66], 42, [57, 62, 66, 69, 74]),             # D/F#
        (72.7, 0.8, [43, 50, 55, 62, 67], 43, [59, 62, 67, 71, 74]),             # G
        (73.35, 0.8, [45, 52, 57, 61, 64], 45, [57, 61, 64, 69, 73]),            # A
    ]
    for i, (t, d, pm, bm, cm) in enumerate(dawn_chords):
        strpad(pm, t, d + 0.35, vel=0.52, attack=0.45, release=1.0, cutoff=1600, seed=90 + i, sub=0.3)
        choir(cm, t, d + 0.1, vel=0.4 + 0.02 * i, vowel='ah', attack=0.5, release=1.0, seed=100 + i)
        bass(bm, t + 0.03, d - 0.12, vel=0.56)
    # final D bloom
    strpad([38, 45, 50, 57, 62, 66, 69, 74], 74.0, 4.5, vel=0.6, attack=0.18, release=3.0, cutoff=1750, seed=96, sub=0.32)
    strpad([62, 66, 69, 74, 78, 81], 74.05, 4.2, vel=0.36, attack=0.4, release=2.8, cutoff=3400, seed=97, sub=0.0, saw_mix=0.5, tri_mix=0.85)
    choir([50, 57, 62, 66, 69, 74, 78], 74.0, 4.4, vel=0.62, vowel='ah', attack=0.22, release=2.9, seed=98, swell=0.45)
    bass(38, 74.0, 4.0, vel=0.66)

    # dawn theme
    dawn_mel = [
        (66.2, 66, 0.65), (66.85, 69, 0.65), (67.5, 74, 0.975), (68.475, 69, 0.325),
        (68.8, 71, 0.975), (69.775, 69, 0.325), (70.1, 67, 0.65), (70.75, 64, 0.65),
        (71.4, 66, 0.65), (72.05, 69, 0.65), (72.7, 74, 0.65), (73.35, 73, 0.65),
        (74.0, 74, 3.0),
    ]
    for i, (t, m, d) in enumerate(dawn_mel):
        final = i == len(dawn_mel) - 1
        strm(m, t, d + 0.2, vel=0.7 if not final else 0.74, pan=0.1, attack=0.05, release=0.32 if not final else 2.2,
             cutoff=3200, swell=0.3, seed=140 + i)
        horn(m - 12, t, d + 0.05, vel=0.58 if not final else 0.62, cutoff=1200, gain=1.05, release=0.3 if not final else 2.0)
        cel(m + 12, t, 2.1, 0.36, 0.2 * (-1) ** i)
        if final:
            horn(m, t, 3.0, vel=0.42, cutoff=1500, gain=0.8, release=2.0)
            strm(m + 12, t, 3.0, vel=0.4, pan=-0.1, attack=0.1, release=2.2, cutoff=3600, seed=160)
            glk(m + 12, t + 0.02, 2.6, 0.42, 0.15)
    # harp 8ths
    hpat = {
        0: [62, 66, 69, 74, 69, 66, 69, 74],
        1: [59, 62, 67, 71, 67, 62, 67, 71],
        2: [62, 66, 69, 74],
    }
    segs = [(66.2, 8, 0.325, 0), (68.8, 8, 0.325, 1), (71.4, 4, 0.325, 2), (72.7, 2, 0.325, 1), (73.35, 2, 0.325, 1)]
    for t0, n, step, pi in segs:
        for i in range(n):
            m = hpat[pi][i % len(hpat[pi])]
            A(ins.pluck(m, 0.9, 0.36, 0.62, pan=0.3 * (-1) ** i, seed=i, body=0.15), t0 + i * step, 1.35)
    harp_roll([50, 57, 62, 66, 69, 74, 78, 81, 86], 74.02, 0.048, 0.44, 2.0, 2.2)
    # percussion
    for t, m, v in [(66.2, 38, 0.5), (68.8, 43, 0.48), (71.4, 38, 0.48), (72.7, 43, 0.42), (73.35, 45, 0.46), (74.0, 38, 0.92)]:
        A(ins.timpani(m, 2.4, vel=v), t, 0.95)
    for i in range(int((74.0 - 71.4) / 0.1625)):
        t = 71.4 + i * 0.1625
        v = 0.16 + 0.28 * ((t - 71.4) / 2.6) ** 1.5
        A(ins.shaker(vel=v, pan=0.3, seed=200 + i), t, 0.85)
    # sparkles at the end-card reveal
    for t, m, v, p in [(74.05, 86, 0.42, -0.3), (74.12, 90, 0.4, 0.1), (74.19, 93, 0.4, 0.35), (74.26, 98, 0.42, -0.1),
                       (74.33, 102, 0.4, 0.2), (74.4, 105, 0.38, -0.25), (74.85, 98, 0.26, 0.3), (75.3, 102, 0.2, -0.3),
                       (76.0, 98, 0.16, 0.0), (76.9, 86, 0.14, 0.2)]:
        glk(m, t, 2.2, v, p, 1.0)
    return tr


if __name__ == '__main__':
    import time
    from synth import write_track, peak, rms
    t0 = time.time()
    tr = build_score()
    print(f'score built in {time.time() - t0:.1f}s peak={peak(tr.buf):.3f} rms={rms(tr.buf):.4f}')
    write_track('/tmp/opencode/score_preview.wav', tr.buf * 0.7)
