"""Voice bus, bus balance, dialogue-keyed ducking and premix.

All stage parameters come from the project's `audio.mix` config with defaults that
reproduce the reference film's mix exactly when omitted.
"""
import copy
import math
import os

import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d

from synth import (SR, sec, Track, read_track, make_ir, add_reverb, convolve_reverb,
                   lowpass, highpass, bandpass, shelf_hi, shelf_lo, rms, peak, to_db, db,
                   fade_edges, norm)
from .voice import resolve_voice_mix

DEFAULT_MIX = {
    'musicRefDb': -18.5,
    'sfxGain': 0.78,
    'ambGain': 1.0,
    'caps': {'music': -29.4, 'ambience': -33.0, 'sfx': -30.0},
    'floors': {'music': -20.0, 'ambience': -20.0, 'sfx': -18.0},
    'ducking': {
        'bridge': 0.26, 'preRoll': 0.10, 'smooth': 0.16, 'gain': 1.12,
        'window': 0.24, 'gainSmooth': 0.14, 'voiceTargetDb': -17.0,
    },
    'targets': {'lufs': -16.0, 'tp': -1.5, 'lra': 11},
}


def deep_merge(base, over):
    out = copy.deepcopy(base)
    if not isinstance(over, dict):
        return out
    for k, v in over.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def smooth_gauss(x, sig_s, sr=SR):
    k = int(sig_s * 6 * sr) | 1
    w = signal.windows.gaussian(k, sig_s * sr)
    w /= w.sum()
    return signal.fftconvolve(x, w, mode='same')


def active_mask(tl, n):
    m = np.zeros(n, dtype=bool)
    for cue in tl['cues']:
        a = sec(cue['start'] + 0.02)
        b = min(n, sec(cue['start'] + (cue['end'] - cue['start']) - 0.02))
        if b > a:
            m[a:b] = True
    return m


def normalize_bus(buf, target_rms_db, limit=0.98):
    """Scale a bus so its active RMS equals target (in dBFS)."""
    r = rms(buf)
    g = db(target_rms_db) / (r + 1e-9)
    y = buf * g
    p = peak(y)
    if p > limit:
        y = y * (limit / p)
    return y, g


def build_voice_stem(tl, dur, out_dir, voice_cfg=None, voice_target_db=-17.0, log=print):
    """Place each cue's dry voice stem with casting EQ + per-character reverb."""
    tr = Track(dur, 'voice')
    irs = {}

    def ir_for(prof):
        mix = resolve_voice_mix(prof, voice_cfg)
        rev = mix.get('reverb') or {}
        key = (rev.get('dur', 1.3), rev.get('decay', 0.28), rev.get('predelay', 0.018),
               rev.get('damp', 4200), rev.get('seed', 302), rev.get('width', 0.85))
        if key not in irs:
            irs[key] = make_ir(dur=key[0], decay=key[1], predelay=key[2], damp=key[3], seed=key[4], width=key[5])
        return mix, irs[key]

    cast = tl.get('cast', {})
    for cue in tl['cues']:
        prof = cast.get(cue['speaker'], {})
        if prof.get('silent') or not cue.get('audio'):
            continue
        wav_path = os.path.join(out_dir, cue['audio'])
        x, sr = read_track(wav_path)
        if sr != SR:
            raise RuntimeError(f'sample rate mismatch in {wav_path}: {sr}')
        if x.ndim == 2:
            x = x.mean(axis=0)
        mix, ir = ir_for(prof)
        # casting chain: high-pass, gentle presence, speaker gain
        y = x
        hp = mix.get('highpass')
        if hp:
            y = highpass(y, hp[0], hp[1])
        sh = mix.get('shelfHi')
        if sh:
            y = shelf_hi(y, sh[0], sh[1])
        sl = mix.get('shelfLo')
        if sl:
            y = shelf_lo(y, sl[0], sl[1])
        y = fade_edges(y, 0.004, 0.006) * mix.get('gain', 1.0)
        # reverb send per character
        wet = (mix.get('reverb') or {}).get('wet', 0.0)
        if wet > 0:
            ys = np.stack([y, y])
            w = convolve_reverb(ys, ir)[:, :len(y) + sec(1.2)]
            dry = np.zeros_like(w)
            dry[:, :len(y)] = ys
            y_out = dry + w * wet * 0.9
            tr.add(y_out, cue['start'], 1.0, 0.0)   # pad into track
        else:
            tr.add(y, cue['start'], 1.0, 0.0)
    # normalize the dialogue bus so speech RMS sits around voiceTargetDb
    target_db = float(voice_target_db)
    active = np.zeros(tr.n, dtype=bool)
    for cue in tl['cues']:
        a = sec(cue['start'] + 0.02)
        b = sec(cue['start'] + (cue['end'] - cue['start']) - 0.02)
        if b > a:
            active[a:min(b, tr.n)] = True
    if active.any():
        act_rms = rms(tr.buf[:, active])
        g = db(target_db) / (act_rms + 1e-9)
        tr.buf *= g
        tr.buf = np.tanh(tr.buf * 1.02) / 1.02  # gentle safety soft-clip
        log(f'voice stem: speech RMS {to_db(rms(tr.buf[:, active])):+.1f} dBFS, peak {to_db(peak(tr.buf)):+.1f} dBFS, gain {to_db(g):+.1f} dB')
    else:
        log('voice stem: no dialogue cues')
    return tr


def _short_rms(buf, win=0.24):
    k = np.ones(sec(win)) / sec(win)
    p = np.mean(buf ** 2, axis=0)
    ps = signal.fftconvolve(p, k, mode='same')
    return np.sqrt(np.maximum(ps, 1e-12))


def _auto_duck(buf, name, cap_db, floor_db, smooth, win, act, active, log):
    r = _short_rms(buf, win)
    g_need = np.minimum(1.0, db(cap_db) / r)
    g_need = np.maximum(g_need, db(floor_db))
    g_s = smooth_gauss(g_need, smooth)
    g_s = np.clip(g_s, db(floor_db), 1.0)
    g_eff = g_s ** act
    out = buf * g_eff
    mean_red = to_db(float(np.mean(g_eff[active]))) if active.any() else 0.0
    log(f'  duck[{name}]: cap {cap_db:+.1f} dBFS, mean reduction during speech {mean_red:+.1f} dB, max {to_db(float(np.min(g_eff))):+.1f} dB')
    return out, g_eff


def mix_stems(tl, dur, stems, mix_cfg=None, log=print):
    """Balance and duck the pre-built stereo stems; returns the premix + per-bus data.

    stems: {'voice','music','ambience','sfx','sfx_impacts'} -> (2, N) float arrays.
    """
    cfg = deep_merge(DEFAULT_MIX, (mix_cfg or {}))
    n = sec(dur)

    def crop(b):
        return np.asarray(b)[:, :n].copy()

    voice_b = crop(stems['voice'])
    music_b = crop(stems['music'])
    amb_b = crop(stems['ambience'])
    sfx_b = crop(stems['sfx'])
    imp_b = crop(stems['sfx_impacts'])
    active = active_mask(tl, n)

    # --- bus balance before ducking
    music_b, gm = normalize_bus(music_b, cfg['musicRefDb'], limit=0.92)
    sfx_b *= cfg['sfxGain']
    imp_b *= cfg['sfxGain']
    amb_b *= cfg['ambGain']
    log(f"bus scaling: music {to_db(gm):+.1f} dB, sfx {to_db(cfg['sfxGain']):+.1f} dB, ambience {to_db(cfg['ambGain']):+.1f} dB")

    # --- dialogue activity envelope (0..1) with pre-roll and short-gap bridging
    duck = cfg['ducking']
    mask = active.astype(np.float64)
    mask = maximum_filter1d(mask, size=sec(duck['bridge']))
    pre = sec(duck['preRoll'])
    if pre > 0:
        mask = np.concatenate([mask[pre:], np.zeros(pre)])
    act = smooth_gauss(mask, duck['smooth'])
    act = np.clip(act * duck['gain'], 0.0, 1.0)

    caps, floors = cfg['caps'], cfg['floors']
    music_d, g_m = _auto_duck(music_b, 'music', caps['music'], floors.get('music', -20.0), duck['gainSmooth'], duck['window'], act, active, log)
    amb_d, g_a = _auto_duck(amb_b, 'ambience', caps['ambience'], floors.get('ambience', -20.0), duck['gainSmooth'], duck['window'], act, active, log)
    sfx_d, g_s = _auto_duck(sfx_b, 'sfx', caps['sfx'], floors.get('sfx', -18.0), duck['gainSmooth'], duck['window'], act, active, log)
    sfx_d = sfx_d + imp_b   # title / ignition impacts stay full-level (never overlap dialogue bodies)
    bed_d = music_d + amb_d + sfx_d

    # level table
    def db_at(buf, t0, t1):
        a, b = sec(t0), min(n, sec(t1))
        return to_db(rms(buf[:, a:b])) if b > a else -99.0

    log('section levels (no-dialogue / with-ducking) dBFS:')
    for sc in tl['scenes']:
        a, b = sc['start'], sc['end']
        log(f"  {sc['id']:9s} music {db_at(music_b, a, b):6.1f} -> {db_at(music_d, a, b):6.1f} | amb {db_at(amb_b, a, b):6.1f} -> {db_at(amb_d, a, b):6.1f} | sfx {db_at(sfx_b, a, b):6.1f} -> {db_at(sfx_d, a, b):6.1f}")

    # measure dialogue-to-bed ratio during speech
    if active.any():
        v_rms = rms(voice_b[:, active])
        bed_rms = rms(bed_d[:, active])
        log(f'during dialogue: voice {to_db(v_rms):+.1f} dBFS, bed {to_db(bed_rms):+.1f} dBFS, voice-over-bed {to_db(v_rms) - to_db(bed_rms):+.1f} dB')

    premix = voice_b + bed_d
    pk = peak(premix)
    log(f'premix peak {pk:.3f} ({to_db(pk):+.1f} dBFS)')
    if pk > 0.94:
        premix *= 0.94 / pk
        log('premix scaled down to leave headroom')
    premix = fade_edges(premix, 0.12, 0.55)
    return {
        'n': n, 'active': active, 'config': cfg,
        'voice': voice_b, 'music_raw': music_b, 'music': music_d, 'ambience': amb_d,
        'sfx': sfx_d, 'sfx_impacts': imp_b, 'bed': bed_d, 'premix': premix,
        'g_music': g_m, 'g_amb': g_a, 'g_sfx': g_s, 'music_gain': gm,
    }
