#!/usr/bin/env python3
"""Soft instruments built from synthesis primitives (see synth.py)."""
import math
import numpy as np
from scipy import signal
from synth import (
    SR, sec, midi, sine, triangle, saw, square, harmonic, white, pink,
    adsr, exp_env, lowpass, highpass, bandpass, pan_gains, stereo, fade_edges, phase,
)

# ------------------------------------------------------------------ tuned percussion / keys
def keys(kind, m, dur=2.4, vel=1.0, pan=0.0):
    """celesta / musicbox / glock — additive inharmonic struck-bar tones."""
    f = midi(m)
    n = sec(dur)
    t = np.arange(n) / SR
    base_decay = {'celesta': 1.15, 'musicbox': 0.7, 'glock': 0.85}[kind]
    decay = base_decay * (440.0 / f) ** 0.35
    decay = max(0.28, min(2.4, decay))
    if kind == 'celesta':
        ratios = [1.0, 2.0, 3.01, 4.06, 5.2, 6.55]
        amps = [1.0, 0.24, 0.13, 0.065, 0.03, 0.015]
        dscale = [1.0, 0.62, 0.42, 0.3, 0.22, 0.16]
    elif kind == 'musicbox':
        ratios = [1.0, 2.0, 3.0, 4.02, 5.4, 7.1]
        amps = [1.0, 0.2, 0.08, 0.11, 0.045, 0.02]
        dscale = [1.0, 0.6, 0.4, 0.3, 0.2, 0.14]
    else:  # glock
        ratios = [1.0, 2.76, 5.4, 8.93]
        amps = [1.0, 0.42, 0.2, 0.09]
        dscale = [1.0, 0.55, 0.3, 0.18]
    y = np.zeros(n)
    bright = 0.55 + 0.45 * vel
    for i, (r, a, ds) in enumerate(zip(ratios, amps, dscale)):
        if f * r > SR * 0.45:
            continue
        y += a * (bright ** (0.5 * i)) * np.sin(2 * math.pi * f * r * t) * np.exp(-t / (decay * ds))
    # gentle beating shimmer for celesta
    if kind == 'celesta':
        y += 0.12 * np.sin(2 * math.pi * f * 1.0015 * t + 0.6) * np.exp(-t / (decay * 0.9))
    # struck attack
    atk = max(2, int(0.004 * SR))
    y[:atk] *= np.linspace(0, 1, atk)
    if kind == 'musicbox':
        tickn = min(n, int(0.009 * SR))
        tick = highpass(white(tickn, np.random.default_rng(int(m * 17 + 3))), 3500, 2, zero_phase=False)
        tick *= np.exp(-np.arange(tickn) / (0.0025 * SR)) * 0.08 * vel
        y[:tickn] += tick
    y *= vel * 0.5
    fade_edges(y, 0.0, min(0.08, dur * 0.25))
    return stereo(y, pan)


def struck(m, kind='celesta', dur=2.2, vel=1.0, pan=0.0):
    return keys(kind, m, dur, vel, pan)


# ------------------------------------------------------------------ sustained ensembles
def _vib_freq(f, n, vib_cents=7.0, rate=5.1, delay=0.15, seed=0):
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    r = rate * (1.0 + 0.04 * (rng.random() - 0.5))
    depth = (2 ** (vib_cents / 1200.0) - 1.0)
    onset = np.clip((t - delay) / 0.35, 0, 1)
    return f * (1.0 + depth * onset * np.sin(2 * math.pi * r * t + rng.random() * 6.28))


def pad(midis, dur, vel=0.5, attack=1.0, release=1.5, cutoff=900.0, detune=6.0,
        vib=5.0, sub=0.22, saw_mix=0.8, tri_mix=0.45, seed=1, air=0.0):
    """Warm string/synth bed. Returns stereo (2,n)."""
    if not isinstance(midis, (list, tuple)):
        midis = [midis]
    n = sec(dur)
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    for mi, m in enumerate(midis):
        f = midi(m)
        for vi, (cents, pan) in enumerate([(-detune, -0.55), (0.0, 0.0), (detune, 0.55)]):
            fr = _vib_freq(f * 2 ** (cents / 1200.0), n, vib_cents=vib, rate=4.8 + 0.3 * vi,
                           delay=0.25, seed=seed * 31 + mi * 7 + vi)
            y = saw_mix * saw(fr, n, ph0=rng.random()) + tri_mix * triangle(fr, n, ph0=rng.random())
            out += stereo(y, pan * 0.8) * (0.9 if vi else 1.0)
    out /= max(1.0, math.sqrt(len(midis)) * 2.2)
    out = lowpass(out, cutoff, 4)
    env = adsr(n, attack, 0.4, 0.86, release, shape=1.6)
    out *= env
    if sub > 0:
        fs = midi(min(midis))
        s = sine(fs, n) * env * sub * 0.5
        out[0] += s
        out[1] += s
    out *= vel
    return out


def strings(m, dur, vel=0.7, attack=0.11, release=0.38, cutoff=2600.0, vib=11.0,
            pan=0.0, width=0.55, seed=1, octave=0, sub=0.18, swell=0.0):
    """Expressive string section voice for one note (returns stereo)."""
    f = midi(m) * (2 if octave == 1 else (0.5 if octave == -1 else 1))
    n = sec(dur)
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    for vi, (cents, pp) in enumerate([(-7.0, -1.0), (0.0, 0.0), (7.0, 1.0), (2.5, 0.35), (-3.5, -0.35)]):
        fr = _vib_freq(f * 2 ** (cents / 1200.0), n, vib_cents=vib * (0.8 + 0.15 * vi), rate=5.0 + 0.35 * vi,
                       delay=0.22 + 0.04 * vi, seed=seed * 13 + int(m) * 5 + vi)
        y = saw(fr, n, ph0=rng.random()) * 0.75 + triangle(fr, n, ph0=rng.random()) * 0.3
        out += stereo(y, pan + width * pp)
    out /= 2.6
    out = lowpass(out, cutoff, 2)
    env = adsr(n, attack, 0.3, 0.82, release, shape=1.5)
    if swell > 0:
        env *= 1.0 + swell * np.sin(np.linspace(0, math.pi, n)) * 0.35
    out *= env * vel
    if sub:
        s = sine(f, n) * env * vel * sub * 0.4
        out[0] += s
        out[1] += s
    return out


def horn(m, dur, vel=0.7, attack=0.09, release=0.32, cutoff=820.0, pan=0.0, seed=3, octave=0):
    """Warm horn-ish solo voice (mono)."""
    f = midi(m) * (2 if octave == 1 else (0.5 if octave == -1 else 1))
    n = sec(dur)
    fr = _vib_freq(f, n, vib_cents=5.0, rate=4.6, delay=0.3, seed=seed + int(m))
    y = 0.8 * saw(fr, n, ph0=0.13) + 0.22 * square(fr, n, ph0=0.31) + 0.5 * sine(fr, n)
    y = lowpass(y, cutoff * (0.9 + 0.3 * vel), 2)
    env = adsr(n, attack, 0.25, 0.84, release, shape=1.5)
    # soft swell in the middle of long notes
    if dur > 1.2:
        env *= 1.0 + 0.12 * np.sin(np.linspace(0, math.pi, n))
    return y * env * vel * 0.42


VOWELS = {
    'ah': [(700, 1.0, 130), (1150, 0.62, 150), (2600, 0.26, 230), (3450, 0.12, 300)],
    'oo': [(340, 1.0, 95), (680, 0.36, 110), (2500, 0.08, 200)],
    'oh': [(490, 1.0, 110), (880, 0.5, 130), (2500, 0.14, 200)],
    'ee': [(320, 1.0, 80), (2250, 0.5, 160), (2950, 0.3, 200)],
}


def _formant_gain(freq, vowel):
    g = 0.0
    for fc, amp, bw in VOWELS[vowel]:
        g += amp * math.exp(-0.5 * ((freq - fc) / bw) ** 2)
    return g


def choir(midis, dur, vel=0.5, vowel='ah', attack=1.2, release=1.6, detune=8.0,
          seed=11, cutoff=4800.0, swell=0.0, voices=3):
    """Additive formant choir pad. Returns stereo (2,n)."""
    if not isinstance(midis, (list, tuple)):
        midis = [midis]
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    for mi, m in enumerate(midis):
        f0 = midi(m)
        kmax = max(1, int(min(cutoff, SR * 0.42) / f0))
        ks = np.arange(1, kmax + 1)
        gains = np.array([_formant_gain(k * f0, vowel) / k for k in ks])
        gains = np.maximum(gains, 0.0)
        if not np.any(gains > 1e-5):
            continue
        gains /= np.sqrt(np.sum(gains ** 2) + 1e-9)
        for vi in range(voices):
            cents = (vi - (voices - 1) / 2.0) * detune + (rng.random() - 0.5) * 3.0
            fc = f0 * 2 ** (cents / 1200.0)
            vib = 1.0 + 0.0045 * np.sin(2 * math.pi * (4.7 + 0.35 * vi) * t + rng.random() * 6.28) * np.clip(t / 0.8, 0, 1)
            ph = 2 * math.pi * fc * np.cumsum(vib) / SR + rng.random() * 6.28
            y = np.zeros(n)
            # slight amplitude shimmer per harmonic group for a living chorus
            for k, a, in zip(ks, gains):
                if a > 1e-4:
                    y += a * np.sin(ph * k + rng.random() * 0.4)
            pan = (vi - (voices - 1) / 2.0) / max(1, voices - 1) * 1.1
            out += stereo(y, pan)
    out /= max(1.0, math.sqrt(len(midis)) * 1.35)
    env = adsr(n, attack, 0.5, 0.88, release, shape=1.7)
    if swell > 0:
        env *= (1 - swell) + swell * 0.5 * (1 - np.cos(np.linspace(0, math.pi, n)))
    out *= env * vel
    return out


# ------------------------------------------------------------------ plucked / bass
def pluck(m, dur=1.8, vel=0.7, bright=0.55, pan=0.0, seed=0, body=0.25, t60=None):
    """Karplus-Strong plucked string (harp / guitar-like)."""
    f = midi(m)
    period = max(2, int(round(SR / f)))
    nsamp = sec(dur)
    rng = np.random.default_rng(int(m * 131 + seed * 7 + 5))
    exc = rng.uniform(-1, 1, period)
    # low-pass the excitation for softer plucks
    b_lp = 0.5 + 0.45 * bright
    for _ in range(2):
        exc = b_lp * exc + (1 - b_lp) * np.roll(exc, 1)
    exc -= exc.mean()
    x = np.zeros(nsamp)
    L = min(period, nsamp)
    x[:L] = exc[:L]
    T60 = t60 if t60 is not None else max(0.6, dur * 0.9)
    g = math.exp(math.log(0.001) * (SR / max(20.0, f)) / (SR * T60)) if False else math.exp(math.log(0.001) * period / (SR * T60))
    loss = 0.5 - 0.28 * bright  # 0..0.5 high-freq loss per loop
    a = np.zeros(period + 3)
    a[0] = 1.0
    a[period] = -g * (1 - loss)
    a[period + 1] = -g * loss
    y = signal.lfilter([1.0], a, x)
    # body resonance
    if body > 0:
        y = y + body * 0.35 * np.sin(2 * math.pi * f * np.arange(nsamp) / SR) * np.exp(-np.arange(nsamp) / (0.3 * SR))
    y *= np.exp(-np.arange(nsamp) / (T60 * 0.5 * SR)) if False else 1.0
    y[:96] *= np.linspace(0, 1, 96)
    # remove DC and soften the very top
    y = highpass(y, max(30.0, f * 0.55), 1, zero_phase=False)
    fade_edges(y, 0.0, min(0.25, dur * 0.3))
    return stereo(y * vel * 0.4, pan)


def bass(m, dur, vel=0.8, attack=0.025, release=0.22, cutoff=240.0, drive=0.0):
    """Mono sub/bass voice."""
    f = midi(m)
    n = sec(dur)
    t = np.arange(n) / SR
    y = 0.85 * np.sin(2 * math.pi * f * t) + 0.28 * triangle(f, n) + 0.16 * lowpass(saw(f, n), cutoff, 2, zero_phase=False)
    y *= 1.0 + 0.12 * np.sin(2 * math.pi * f * 2 * t)
    env = adsr(n, attack, 0.15, 0.8, release, shape=1.4)
    y = lowpass(y, cutoff * 1.6, 2, zero_phase=False) * env * vel * 0.6
    if drive > 0:
        y = np.tanh(y * (1 + drive * 3)) / (1 + drive)
    return y


# ------------------------------------------------------------------ percussion
def timpani(m=38, dur=2.2, vel=0.8, pan=-0.12):
    """Timpani-ish pitched drum with membrane modes and pitch drop."""
    f = midi(m)
    n = sec(dur)
    t = np.arange(n) / SR
    fenv = 1.0 + 0.18 * np.exp(-t / 0.035)
    ph = 2 * math.pi * np.cumsum(f * fenv) / SR
    y = np.sin(ph) * np.exp(-t / (0.42 + 0.5 * (190.0 / f) * 0.25))
    y += 0.42 * np.sin(1.5 * ph + 0.3) * np.exp(-t / 0.18)
    y += 0.22 * np.sin(1.98 * ph + 0.9) * np.exp(-t / 0.11)
    y += 0.12 * np.sin(2.44 * ph) * np.exp(-t / 0.07)
    rng = np.random.default_rng(int(m * 7 + 1))
    thump = lowpass(rng.standard_normal(n), 380, 2, zero_phase=False) * np.exp(-t / 0.055) * 0.5
    y = (y + thump)
    atk = int(0.003 * SR)
    y[:atk] *= np.linspace(0, 1, atk)
    y = lowpass(y, 1400, 2, zero_phase=False)
    fade_edges(y, 0.0, min(0.2, dur * 0.25))
    return stereo(y * vel * 0.62, pan)


def tom(f=82.0, dur=0.5, vel=0.7, pan=0.0):
    n = sec(dur)
    t = np.arange(n) / SR
    fenv = 1.0 + 0.5 * np.exp(-t / 0.03)
    ph = 2 * math.pi * np.cumsum(f * fenv) / SR
    y = np.sin(ph) * np.exp(-t / (dur * 0.28))
    rng = np.random.default_rng(int(f))
    y += lowpass(rng.standard_normal(n), 600, 2, zero_phase=False) * np.exp(-t / 0.025) * 0.35
    atk = int(0.002 * SR)
    y[:atk] *= np.linspace(0, 1, atk)
    fade_edges(y, 0.0, dur * 0.2)
    return stereo(y * vel * 0.5, pan)


def shaker(vel=0.5, dur=0.09, pan=0.25, seed=0, tone=0.5):
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed + 77)
    w = white(n, rng)
    w = bandpass(w, 3200 + 1000 * tone, 11000, 2, zero_phase=False)
    env = np.exp(-t / (dur * 0.28)) * (1 - np.exp(-t / 0.004))
    y = w * env
    return stereo(y * vel * 0.3, pan)


def tick(vel=0.5, freq=1500.0, pan=0.0, dur=0.05):
    n = sec(dur)
    t = np.arange(n) / SR
    y = np.sin(2 * math.pi * freq * t) * np.exp(-t / 0.006) + 0.4 * np.sin(2 * math.pi * freq * 2.7 * t) * np.exp(-t / 0.003)
    y[:24] *= np.linspace(0, 1, 24)
    fade_edges(y, 0.0, dur * 0.3)
    return stereo(y * vel * 0.28, pan)


def clap_snare(vel=0.5, pan=0.0, seed=0):
    """Soft brushy snare/rim for the adventure pulse."""
    n = sec(0.16)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed + 3)
    w = bandpass(white(n, rng), 900, 5200, 2, zero_phase=False)
    env = (1 - np.exp(-t / 0.001)) * np.exp(-t / 0.042)
    y = w * env + 0.4 * np.sin(2 * math.pi * 185 * t) * np.exp(-t / 0.03)
    fade_edges(y, 0.0, 0.02)
    return stereo(y * vel * 0.3, pan)
