#!/usr/bin/env python3
"""Signal — project-owned SFX pack (Lumen audio.sfx.pack contract).

A pack exposes `register(registry)`. Each builder has the signature
`fn(sfx, event, index, seed, duration) -> ndarray (mono or stereo, 48 kHz)` and is free to
use the shared DSP library (`sfx` = lumen/audio/dsp/sfx.py, plus synth/instruments).

New sound types defined here (nothing in the engine is edited):
  radio_static      band-limited set hiss with crackle bursts
  radio_sweep       heterodyne tuning whistle crossing a band
  radio_lock        carrier lock: click, two clean tones, collapsing static
  signal_pulse      deep gliding two-voice pulse with a long hall tail
  signal_hit        cinematic impact (sub + braam + choir bloom + glock shimmer)
  dawn_swell        warm rising pad/choir/air swell
  soft_chime        single soft glockenspiel chime with hall tail
  relay_beep        clean two-note console blip
  distant_thunder   low-passed, distant thunder roll
"""
import math

import numpy as np

import instruments as ins
import sfx as sfx_mod
from synth import (SR, sec, bandpass, highpass, lowpass, white, stereo, pan_gains,
                   fade_edges, norm)


def _inten(ev, default=0.6):
    return float(ev.get('intensity', default))


def _stereo(x):
    return x if x.ndim == 2 else np.stack([x, x])


# ------------------------------------------------------------------ generated sounds
def radio_static(dur=1.1, intensity=0.5, seed=0):
    dur = max(0.15, float(dur or 1.1))
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(seed) * 13 + 7)
    out = np.zeros((2, n))
    for ch in range(2):
        hiss = bandpass(white(n, rng), 650, 4600, 2) * 0.5
        crack = np.zeros(n)
        count = int(34 * dur) + 8
        for _ in range(count):
            p = int(rng.random() * (n - 800))
            ln = 90 + int(rng.random() * 520)
            blip = rng.standard_normal(ln) * np.exp(-np.arange(ln) / (ln * 0.22))
            crack[p:p + ln] += blip * (0.25 + 0.75 * rng.random())
        crack = bandpass(crack, 900, 5200, 2) * 1.4
        flutter = 0.72 + 0.28 * np.sin(2 * math.pi * (7 + 2 * ch) * t + rng.random() * 6.28) * np.sin(2 * math.pi * 1.3 * t + ch)
        out[ch] = (hiss + crack) * flutter
    hum = 0.08 * np.sin(2 * math.pi * 60 * t) + 0.04 * np.sin(2 * math.pi * 120 * t + 0.5)
    out += stereo(hum, 0.0)
    out = fade_edges(out, 0.05, 0.12)
    return norm(out, 0.55) * intensity


def radio_sweep(dur=1.4, intensity=0.7, seed=0):
    dur = max(0.5, float(dur or 1.4))
    n = sec(dur)
    t = np.arange(n) / SR
    u = t / dur
    f1 = 2300 - 1500 * u + 380 * np.sin(2 * math.pi * 1.7 * u * dur) * (1 - u)
    f2 = 410 + 290 * u * u
    ph1 = 2 * math.pi * np.cumsum(f1) / SR
    ph2 = 2 * math.pi * np.cumsum(f2) / SR
    whistle = 0.42 * np.sin(ph1 + 0.8 * np.sin(2 * math.pi * 11 * t)) + 0.26 * np.sin(ph2) + 0.12 * np.sin(ph1 * 2.01)
    env = np.sin(np.clip(u, 0, 1) * math.pi) ** 0.8
    static = bandpass(sfx_mod._stereo_noise(n, int(seed) + 5, 'white'), 600, 4200, 2) * 0.35 * (1 - 0.7 * u)
    pan = np.clip(0.45 - 0.9 * u, -0.45, 0.45)
    y = whistle * env
    out = np.stack([y * (0.85 + 0.35 * pan), y * (0.85 - 0.35 * pan)]) + static * env
    out = fade_edges(out, 0.04, 0.08)
    return norm(out, 0.5) * intensity


def radio_lock(intensity=0.85, seed=0):
    dur = 1.5
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(seed) + 91)
    out = np.zeros((2, n))
    cn = sec(0.03)
    click = bandpass(white(cn, rng), 1200, 5000, 2) * np.exp(-np.arange(cn) / (SR * 0.004))
    i0 = sec(0.02)
    out[:, i0:i0 + cn] += stereo(click * 0.5, 0.0)
    env = (1 - np.exp(-t / 0.025)) * np.exp(-t / 0.34)
    env *= 1 + 0.08 * np.sin(2 * math.pi * 6 * t) * np.exp(-t / 0.2)
    tone = (0.6 * np.sin(2 * math.pi * 620 * t) + 0.3 * np.sin(2 * math.pi * 930 * t + 0.4) + 0.16 * np.sin(2 * math.pi * 1240 * t)) * env
    out += stereo(tone * 0.55, 0.0)
    out += bandpass(sfx_mod._stereo_noise(n, int(seed) + 7, 'white'), 700, 4200, 2) * np.exp(-t / 0.05) * 0.3
    out = sfx_mod.add_reverb(out, 0.16, sfx_mod.IR_ROOM)[:, :n]
    out = fade_edges(out, 0.002, 0.35)
    return norm(out, 0.5) * intensity


def signal_pulse(intensity=0.8, seed=0):
    dur = 3.6
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(seed) * 7 + 5)
    glide = 300 + 240 * np.exp(-t / 0.9)
    glide2 = glide * 1.5
    ph1 = 2 * math.pi * np.cumsum(glide) / SR
    ph2 = 2 * math.pi * np.cumsum(glide2 * (1 + 0.004 * np.sin(2 * math.pi * 5 * t))) / SR
    env = (1 - np.exp(-t / 0.02)) * np.exp(-t / 0.75)
    tone = (0.55 * np.sin(ph1) + 0.3 * np.sin(2 * ph1 + 0.3) + 0.24 * np.sin(ph2) + 0.1 * np.sin(3 * ph1)) * env
    y = np.stack([tone * 0.9, tone * 1.0])
    air = highpass(white(n, rng), 3200, 2) * np.exp(-t / 0.35) * 0.05
    y += stereo(air, 0.0)
    y = sfx_mod.add_reverb(y, 0.55, sfx_mod.IR_BIG)[:, :n]
    y = fade_edges(y, 0.004, 0.7)
    return norm(y, 0.55) * intensity


def signal_hit(intensity=0.85, seed=0):
    dur = 4.8
    n = sec(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    b = sfx_mod.boom(1.0, 3.6, f0=64, f1=27, braam=True, braam_midi=(26, 33, 38, 45), seed=12)
    m = min(n, b.shape[1])
    out[:, :m] += b[:, :m] * 0.95
    ch = ins.choir([50, 57, 62, 66, 69, 74], 4.2, vel=0.62, vowel='ah', attack=0.3, release=2.2, seed=131, swell=0.45)
    i0 = sec(0.05)
    m = min(n - i0, ch.shape[1])
    out[:, i0:i0 + m] += ch[:, :m] * 0.75
    air = highpass(sfx_mod._stereo_noise(n, int(seed) + 77, 'white'), 3000, 2) * (1 - np.exp(-t / 0.25)) * np.exp(-t / 1.3) * 0.06
    out += air
    for i, mn in enumerate([86, 90, 93, 98, 102]):
        y = ins.keys('glock', mn, dur=1.8, vel=0.42, pan=-0.4 + 0.2 * i)
        i0 = sec(0.04 + i * 0.07)
        mm = min(y.shape[1], n - i0)
        if mm > 0:
            out[:, i0:i0 + mm] += y[:, :mm] * 0.5
    out = sfx_mod.add_reverb(out, 0.28, sfx_mod.IR_BIG)[:, :n]
    out = fade_edges(out, 0.001, 0.9)
    return norm(out, 0.8) * intensity


def dawn_swell(dur=4.2, intensity=0.8, seed=0):
    dur = max(1.5, float(dur or 4.2))
    n = sec(dur)
    t = np.arange(n) / SR
    u = t / dur
    pad_ = ins.pad([43, 50, 55, 59, 62, 67], dur, vel=0.5, attack=dur * 0.35, release=dur * 0.45,
                   cutoff=1500, sub=0.2, seed=141)
    air = bandpass(sfx_mod._stereo_noise(n, int(seed) + 33, 'pink'), 500, 2400, 2) * (np.sin(np.clip(u, 0, 1) * math.pi) ** 1.1) * 0.2
    air += bandpass(sfx_mod._stereo_noise(n, int(seed) + 34, 'white'), 3000, 7000, 2) * (u ** 2.2) * (1 - u) * 0.25
    ch = ins.choir([55, 62, 67, 71, 74], dur, vel=0.36, vowel='ah', attack=dur * 0.4, release=dur * 0.45, seed=142)
    out = pad_ * 0.8 + ch * 0.55 + air
    out = sfx_mod.add_reverb(out, 0.3, sfx_mod.IR_BIG)[:, :n]
    out = fade_edges(out, 0.1, 0.6)
    return norm(out, 0.5) * intensity


def relay_beep(freq=880.0, intensity=0.25, seed=0):
    dur = 0.6
    n = sec(dur)
    t = np.arange(n) / SR

    def blip(t0, f, amp):
        y = np.zeros(n)
        m = (t >= t0) & (t < t0 + 0.095)
        tt = t[m] - t0
        y[m] = (np.sin(2 * math.pi * f * tt) + 0.25 * np.sin(2 * math.pi * 2 * f * tt) + 0.1 * np.sin(2 * math.pi * 3 * f * tt)) \
            * (1 - np.exp(-tt / 0.003)) * (np.sin(np.clip(tt / 0.095, 0, 1) * math.pi) ** 0.7) * amp
        return y

    y = blip(0.015, float(freq), 1.0) + blip(0.135, float(freq) * 1.26, 0.65)
    out = sfx_mod.add_reverb(stereo(y * 0.28, 0.1), 0.2, sfx_mod.IR_ROOM)[:, :n]
    out = fade_edges(out, 0.002, 0.2)
    return norm(out, 0.5) * (intensity * 2.2)


def distant_thunder(intensity=0.6, seed=0, dur=5.0):
    y = sfx_mod.thunder(dur=float(dur or 5.0), intensity=1.0, seed=int(seed), close=False)
    y = lowpass(y, 520, 2)
    y = highpass(y, 26, 2)
    return norm(y, 0.7) * intensity


def soft_chime(freq=1568.0, intensity=0.32, seed=0):
    dur = 2.6
    n = sec(dur)
    midi = 69 + 12 * math.log2(max(40.0, float(freq)) / 440.0)
    y = ins.keys('glock', midi, dur=2.2, vel=0.5, pan=0.12)
    out = np.zeros((2, n))
    m = min(n, y.shape[1])
    out[:, :m] = y[:, :m]
    out = sfx_mod.add_reverb(out, 0.3, sfx_mod.IR_BIG)[:, :n]
    out = fade_edges(out, 0.002, 0.6)
    return norm(out, 0.5) * intensity


# ------------------------------------------------------------------ registration
def register(registry):
    registry.add('soft_chime', lambda s, ev, i, seed, dd: soft_chime(ev.get('pitch', 1568), _inten(ev, 0.3)))
    registry.add('radio_static', lambda s, ev, i, seed, dd: radio_static(dd or 1.1, _inten(ev), seed=seed + i))
    registry.add('radio_sweep', lambda s, ev, i, seed, dd: radio_sweep(dd or 1.4, _inten(ev), seed=seed + i))
    registry.add('radio_lock', lambda s, ev, i, seed, dd: radio_lock(_inten(ev, 0.85), seed=seed + i))
    registry.add('signal_pulse', lambda s, ev, i, seed, dd: signal_pulse(_inten(ev, 0.8), seed=seed + i))
    # Not flagged `impact`: the hit crowns the storm->dawn cut, but its tail runs under the
    # first dawn line, so it must obey the dialogue-keyed ducker like the rest of the SFX bus.
    registry.add('signal_hit', lambda s, ev, i, seed, dd: signal_hit(_inten(ev, 0.85), seed=seed + i))
    registry.add('dawn_swell', lambda s, ev, i, seed, dd: dawn_swell(dd or 4.2, _inten(ev, 0.8), seed=seed + i))
    registry.add('relay_beep', lambda s, ev, i, seed, dd: relay_beep(ev.get('pitch', 880), _inten(ev, 0.25)))
    registry.add('distant_thunder', lambda s, ev, i, seed, dd: distant_thunder(_inten(ev, 0.6), seed=seed + i, dur=dd or 5.0))
