#!/usr/bin/env python3
"""Built-in adaptive score preset for creative projects (`preset:anime`).

Contract: `build_score(tl, cfg) -> stereo Track`, like any project score pack.

`tl` is the compiled timeline (duration, scenes, cues, ...); the preset follows scene
boundaries so a film of any length gets a beginning, a middle and an arrival:

  first scene   airy pad + celesta motif + sparse pluck pulse + bass
  middle scenes strings/horn melody + pluck ostinato + light timpani + shaker
  final scene   choir + full strings + horn + celesta/glock, tonic cadence in the last bar

`cfg` keys (all optional):
  tempo      beats per minute, 48..140, default 76
  key        major key root: C, C#/Db, D, ..., B; default 'D'
  intensity  overall velocity multiplier, 0.35..1.25, default 0.85
  seed       instrument seed offset, default 7

Everything is deterministic (fixed seeds, no clock): identical inputs -> identical samples.
"""
import numpy as np

from synth import SR, Track
import instruments as ins

KEY_PC = {
    'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
    'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11,
}
MAJOR = [0, 2, 4, 5, 7, 9, 11]

# Each chord is (scale degree 0..6, quality); progressions are 4 bars long.
PROGS = {
    'gentle': [(0, 'maj'), (5, 'min'), (3, 'maj'), (4, 'maj')],   # I  vi IV V
    'lift':   [(3, 'maj'), (0, 'maj'), (5, 'min'), (4, 'maj')],   # IV I  vi V
    'drive':  [(0, 'maj'), (4, 'maj'), (5, 'min'), (3, 'maj')],   # I  V  vi IV
    'final':  [(3, 'maj'), (0, 'maj'), (4, 'maj'), (0, 'maj')],   # IV I  V  I
}
VOICING = {
    'maj': [0, 7, 12, 16, 19, 23],
    'min': [0, 7, 12, 15, 19, 22],
    'dim': [0, 6, 12, 15, 18, 21],
}
MELODY = [(0.0, 0.95, 4), (1.0, 0.5, 5), (1.5, 0.5, 4), (2.0, 0.9, 3), (3.0, 0.85, 2)]
CELESTA = [(0.0, 1.25, 3), (1.25, 0.9, 5), (2.25, 0.85, 4), (3.2, 1.3, 3)]
PLUCK_8 = [0, 2, 1, 3, 2, 4, 3, 2]


def _crop_scenes(tl, dur):
    """Return [(start, end)] scene sections clamped to [0, dur]; synthesize 3 acts if absent."""
    out = []
    if isinstance(tl, dict):
        for sc in tl.get('scenes', []) or []:
            try:
                s = float(sc.get('start', 0.0))
                e = float(sc.get('end', s + float(sc.get('duration', 0.0))))
            except (TypeError, ValueError):
                continue
            s, e = max(0.0, min(dur, s)), max(0.0, min(dur, e))
            if e - s > 0.08:
                out.append((s, e))
    if not out:
        if dur <= 4.5:
            out = [(0.0, dur)]
        else:
            out = [(0.0, dur * 0.4), (dur * 0.4, dur * 0.8), (dur * 0.8, dur)]
    return out


def build_score(tl=None, cfg=None):
    dur = 20.0
    if isinstance(tl, (int, float)):
        dur = float(tl)
    elif isinstance(tl, dict) and tl.get('duration'):
        dur = float(tl['duration'])
    if dur <= 0:
        return Track(0.01, 'music')
    return _build_score(dur, _crop_scenes(tl, dur), cfg if isinstance(cfg, dict) else {})


def _build_score(dur, scenes, cfg):
    try:
        tempo = float(cfg.get('tempo', 76))
        if not (48.0 <= tempo <= 140.0):
            raise ValueError
    except (TypeError, ValueError):
        raise ValueError(f"anime score preset: tempo must be 48..140 bpm (got {cfg.get('tempo')!r})")
    key = str(cfg.get('key', 'D')).strip()
    if key not in KEY_PC:
        raise ValueError(f"anime score preset: unknown key {key!r} (use one of {', '.join(sorted(KEY_PC))})")
    try:
        intensity = min(1.25, max(0.35, float(cfg.get('intensity', 0.85))))
    except (TypeError, ValueError):
        raise ValueError(f"anime score preset: intensity must be a number (got {cfg.get('intensity')!r})")
    seed0 = int(cfg.get('seed', 7))
    key_pc = KEY_PC[key]
    bass_base = 36 + key_pc - (12 if key_pc >= 9 else 0)
    beat = 60.0 / tempo
    bar = 4.0 * beat
    tr = Track(dur, 'music')
    A = tr.add
    n_scenes = len(scenes)

    def chord_of(deg, qual):
        root = bass_base + MAJOR[deg]
        return root, VOICING[qual]

    for si, (s0, s1) in enumerate(scenes):
        if n_scenes == 1:
            role = 'lift'
        elif si == 0:
            role = 'gentle'
        elif si == n_scenes - 1:
            role = 'final'
        else:
            role = 'drive' if si % 2 == 0 else 'lift'
        prog = PROGS[role]
        t = s0
        bi = 0
        while t < s1 - 0.06:
            bd = min(bar, s1 - t)
            last_bar = (t + bar >= s1 - 0.06)
            deg, qual = prog[bi % len(prog)]
            if role == 'final' and last_bar:
                deg, qual = (0, 'maj')
            root, voi = chord_of(deg, qual)
            notes = [root + v for v in voi]
            base_seed = seed0 * 1000 + si * 100 + bi * 7

            # --- pad bed
            pad_vel = {'gentle': 0.40, 'lift': 0.47, 'drive': 0.50, 'final': 0.54}[role] * intensity
            pad_cut = {'gentle': 680, 'lift': 1200, 'drive': 1450, 'final': 1650}[role]
            pad_att = {'gentle': 0.9, 'lift': 0.45, 'drive': 0.35, 'final': 0.35}[role]
            A(ins.pad(notes, bd + 0.45, vel=pad_vel, attack=pad_att, release=1.0, cutoff=pad_cut,
                      seed=base_seed + 1, sub=0.28, air=0.0), t - 0.04)

            # --- bass
            bass_vel = {'gentle': 0.42, 'lift': 0.52, 'drive': 0.56, 'final': 0.58}[role] * intensity
            if role == 'gentle':
                A(ins.bass(root, bd * 0.9, vel=bass_vel), t + 0.02)
            else:
                hb = min(bd * 0.5, 2.0 * beat)
                A(ins.bass(root, hb * 0.94, vel=bass_vel), t + 0.01)
                if bd > 2.4 * beat:
                    A(ins.bass(root, hb * 0.94, vel=bass_vel * 0.88), t + 2.0 * beat)

            # --- pluck pulse / ostinato
            if role == 'gentle':
                pulse = [(0.0, 0, 0.22), (1.5 * beat, 2, 0.18), (2.5 * beat, 1, 0.2), (3.3 * beat, 2, 0.17)]
                for k, (off, idx, vel) in enumerate(pulse):
                    if off >= bd - 0.02:
                        continue
                    m = root + 24 + voi[idx]
                    A(ins.pluck(m, 1.1, vel * intensity, 0.36, pan=-0.14 if k % 2 else 0.14,
                                seed=base_seed + 20 + k, body=0.2), t + off, 1.25)
            else:
                steps = int(round(bd / (0.5 * beat)))
                for k in range(min(8, steps)):
                    off = k * 0.5 * beat
                    acc = 1.0 if k % 4 == 0 else 0.82
                    m = root + 24 + voi[PLUCK_8[k]]
                    pvel = (0.34 if role != 'final' else 0.36) * acc * intensity
                    A(ins.pluck(m, 0.72, pvel, 0.55, pan=-0.22 + 0.11 * (k % 3),
                                seed=base_seed + 30 + k, body=0.16), t + off, 1.6)

            # --- melody / celesta
            if role == 'gentle':
                for k, (off, durb, idx) in enumerate(CELESTA):
                    if off >= bd - 0.05:
                        continue
                    m = root + 24 + voi[idx]
                    A(ins.keys('celesta', m, 2.0, 0.34 * intensity,
                               pan=0.18 * (-1) ** k), t + off)
                if bi % 2 == 1:
                    A(ins.keys('glock', root + 24 + voi[5] + 12, 1.8, 0.14 * intensity, 0.24), t + 1.25)
            else:
                mel_vel = {'lift': 0.52, 'drive': 0.57, 'final': 0.62}[role] * intensity
                hrn_vel = {'lift': 0.38, 'drive': 0.42, 'final': 0.45}[role] * intensity
                for k, (off, durb, idx) in enumerate(MELODY):
                    if off >= bd - 0.05:
                        continue
                    m = root + 24 + voi[idx]
                    A(ins.strings(m, durb * beat + 0.24, vel=mel_vel, pan=0.12,
                                  attack=0.055, release=0.26, cutoff=2900, swell=0.32,
                                  seed=base_seed + 40 + k), t + off)
                    A(ins.horn(m - 12, durb * beat, vel=hrn_vel, cutoff=1000,
                               seed=base_seed + 50 + k), t + off, 1.02, pan=-0.12)
                    if role == 'final' and k in (1, 3):
                        A(ins.keys('celesta', m + 12, 1.9, 0.28 * intensity, 0.18 * (-1) ** k), t + off)

            # --- choir (drive/final)
            if role in ('drive', 'final'):
                c_vel = (0.30 if role == 'drive' else 0.40) * intensity
                c_notes = [root + 12 + v for v in (0, 7, 12, 16, 19)]
                A(ins.choir(c_notes, bd + 0.15, vel=c_vel, vowel='oh' if role == 'drive' else 'ah',
                            attack=0.5, release=0.95, seed=base_seed + 60, swell=0.3), t)

            # --- timpani + shaker
            if role != 'gentle':
                tv = {'lift': 0.32, 'drive': 0.46, 'final': 0.54}[role] * intensity
                A(ins.timpani(root, 2.0, vel=tv), t)
                if bd > 2.4 * beat:
                    A(ins.timpani(root, 2.0, vel=tv * 0.66), t + 2.0 * beat)
                steps = int(round(bd / (0.5 * beat)))
                for k in range(min(8, steps)):
                    sv = (0.9, 0.5, 0.72, 0.52)[k % 4] * {'lift': 0.17, 'drive': 0.21, 'final': 0.22}[role] * intensity
                    A(ins.shaker(vel=sv, pan=0.3, seed=base_seed + 70 + k), t + k * 0.5 * beat, 0.72)

            if role == 'final' and last_bar:
                # tonic arrival: high strings, glock, sparkles, harp roll
                tonic = bass_base + 12
                hi = [tonic + 24, tonic + 31, tonic + 36, tonic + 40, tonic + 43, tonic + 47]
                A(ins.pad(hi, bd + 0.5, vel=0.32 * intensity, attack=0.25, release=1.25,
                          cutoff=3200, seed=base_seed + 80, sub=0.0, saw_mix=0.45, tri_mix=0.85), t)
                A(ins.choir(hi, bd + 0.2, vel=0.44 * intensity, vowel='ah', attack=0.25, release=1.2,
                            seed=base_seed + 81, swell=0.4), t)
                A(ins.timpani(bass_base, 2.4, vel=0.68 * intensity), t)
                A(ins.keys('glock', tonic + 48, 2.2, 0.36 * intensity, 0.14), t + 0.02)
                for k, semis in enumerate([0, 2, 4, 7, 9, 12, 14, 16]):
                    tt = t + 0.08 + k * 0.11
                    if tt < s1 - 0.05:
                        A(ins.keys('glock', tonic + 48 + semis, 2.0, (0.30 - 0.015 * k) * intensity,
                                   0.26 * (-1) ** k), tt, 0.9)
                roll = [tonic + 12 + v for v in (0, 7, 12, 16, 19, 24, 28, 31)]
                for k, m in enumerate(roll):
                    tt = t + 0.04 + k * 0.05
                    if tt < s1 - 0.02:
                        A(ins.pluck(m, 1.4, 0.3 * intensity, 0.6, pan=-0.3 + 0.6 * k / max(1, len(roll) - 1),
                                    seed=base_seed + 90 + k, body=0.14), tt, 1.5)

            t += bd
            bi += 1

        # scene-entry lift for mid/final sections
        if role in ('drive', 'final') and (s1 - s0) > 1.2:
            root0, voi0 = chord_of(*(PROGS[role][0]))
            for k, idx in enumerate((0, 2, 3, 4, 5)):
                tt = s0 + 0.04 + k * 0.055
                if tt < s1 - 0.05:
                    A(ins.pluck(root0 + 24 + voi0[idx], 1.6, 0.3 * intensity, 0.58,
                                pan=-0.32 + 0.16 * k, seed=seed0 + 500 + si * 10 + k, body=0.16), tt, 1.55)

    # gentle global edges so the stem never starts/ends on a click
    fin = min(tr.n, int(0.03 * SR))
    fout = min(tr.n, int(0.09 * SR))
    if fin > 1:
        tr.buf[:, :fin] *= np.linspace(0.0, 1.0, fin)
    if fout > 1:
        tr.buf[:, -fout:] *= np.linspace(1.0, 0.0, fout)
    return tr


if __name__ == '__main__':
    import time
    tr = build_score({'duration': 20.0, 'scenes': [
        {'start': 0.0, 'end': 6.0}, {'start': 6.0, 'end': 13.0}, {'start': 13.0, 'end': 20.0}]},
        {'tempo': 76, 'key': 'D'})
    print(f'shape={tr.buf.shape} peak={float(np.max(np.abs(tr.buf))):.3f} rms={float(np.sqrt(np.mean(tr.buf ** 2))):.4f}')
