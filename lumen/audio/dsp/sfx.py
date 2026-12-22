#!/usr/bin/env python3
"""Procedural sound design + ambience beds. Every effect is synthesised from noise/sines."""
import math
import numpy as np
from scipy import signal, interpolate
from synth import (
    SR, sec, db, midi, sine, triangle, saw, harmonic, white, pink, brown,
    adsr, exp_env, lowpass, highpass, bandpass, pan_gains, stereo, fade_edges, phase,
    make_ir, add_reverb, norm, rms, peak,
)
from instruments import keys, timpani, choir, pad, strings, horn

IR_ROOM = make_ir(dur=1.4, decay=0.32, predelay=0.012, damp=4200, seed=11)
IR_HALL = make_ir(dur=3.2, decay=0.85, predelay=0.03, damp=2600, seed=23, width=0.9)
IR_BIG = make_ir(dur=4.6, decay=1.35, predelay=0.05, damp=1900, seed=37, width=1.0)


def _slow_lfo(n, rate, seed, lo=0.0, hi=1.0, sr=SR):
    """Smooth random LFO in [lo, hi] built from a few slow sinusoids."""
    rng = np.random.default_rng(seed)
    t = np.arange(n) / sr
    v = np.zeros(n)
    for k in range(3):
        v += np.sin(2 * math.pi * rate * (0.6 + 0.5 * k) * t + rng.random() * 6.28 + k) * (0.6 ** k)
    v = v / 1.8
    return lo + (hi - lo) * np.clip(0.5 + 0.5 * v, 0, 1)


def _stereo_noise(n, seed, kind='pink'):
    rng = np.random.default_rng(seed)
    if kind == 'white':
        a = white(n, rng); b = white(n, rng)
    elif kind == 'brown':
        a = brown(n, rng); b = brown(n, rng)
    else:
        a = pink(n, rng); b = pink(n, rng)
    return np.stack([a, b])


# ================================================================== ambience
def amb_rain(dur, intensity=0.8, seed=0, interior=False):
    n = sec(dur)
    x = _stereo_noise(n, seed + 1, 'white')
    if interior:
        x = lowpass(x, 900, 2) + 0.25 * bandpass(x, 1200, 3200, 2)
        x = highpass(x, 180, 2)
        # rain-on-glass taps
        rng = np.random.default_rng(seed + 5)
        t = np.arange(n) / SR
        for _ in range(int(2.2 * dur)):
            pos = int(rng.random() * (n - 4000))
            f = 900 + rng.random() * 1800
            k = np.arange(600) / SR
            blip = np.sin(2 * math.pi * f * k) * np.exp(-k / 0.004) * (0.25 + 0.4 * rng.random())
            ch = rng.integers(0, 2)
            x[ch, pos:pos + 600] += blip
        x *= 0.085
    else:
        x = highpass(x, 850, 2)
        x = lowpass(x, 9500, 2)
        # droplets / close patter
        hi = bandpass(_stereo_noise(n, seed + 9, 'white'), 2500, 7000, 2)
        hi *= _slow_lfo(n, 0.31, seed + 3, 0.35, 1.0) ** 2
        x = x * _slow_lfo(n, 0.17, seed + 2, 0.75, 1.0) + 0.55 * hi * _slow_lfo(n, 0.43, seed + 4, 0.2, 1.0)
        x *= 0.075
    # fade edges
    x = fade_edges(x, 0.8, 0.8)
    return x * intensity


def amb_wind(dur, intensity=0.6, seed=0, cold=True, airy=False):
    n = sec(dur)
    x = _stereo_noise(n, seed + 21, 'pink')
    out = np.zeros((2, n))
    t = np.arange(n) / SR
    # several wandering resonant bands
    bands = [(180, 420, 0.9), (360, 820, 0.7), (650, 1500, 0.5)] if not airy else [(300, 700, 0.5), (900, 2400, 0.45), (2200, 4800, 0.25)]
    for i, (lo, hi, g) in enumerate(bands):
        lfo = _slow_lfo(n, 0.11 + 0.03 * i, seed + 30 + i, 0, 1)
        b = bandpass(x, lo, hi, 2)
        # crossfade between two band centres to mimic moving resonance
        b2 = bandpass(x, lo * 1.7, hi * 1.8, 2)
        out += g * (b * (1 - lfo) + b2 * lfo)
    # gusts
    gust = _slow_lfo(n, 0.07, seed + 41, 0.35, 1.0)
    out *= (gust ** 2) * 0.11
    if airy:
        air = bandpass(_stereo_noise(n, seed + 55, 'white'), 3500, 7000, 2) * _slow_lfo(n, 0.05, seed + 56, 0.2, 1.0) * 0.012
        out += air
    out = fade_edges(out, 1.0, 1.0)
    return out * intensity


def amb_waves(dur, intensity=0.5, seed=0, storm=False):
    n = sec(dur)
    t = np.arange(n) / SR
    x = _stereo_noise(n, seed + 61, 'pink' if not storm else 'brown')
    out = np.zeros((2, n))
    # wave surges: asynchronous envelopes (period ~7-9s, offset per channel)
    rng = np.random.default_rng(seed + 63)
    def surges(phase_offset):
        s = 0.0
        for k in range(3):
            per = (6.5 + 2.2 * k) * (0.85 if storm else 1.0)
            s += np.maximum(0.0, np.sin(2 * math.pi * (t / per) + phase_offset + k * 2.1 + rng.random() * 0.4)) ** 2.2 * (0.6 ** k)
        return s
    for ch in range(2):
        sg = surges(ch * 1.3)
        body = lowpass(x[ch], 520 if not storm else 320, 2) * (0.35 + 0.65 * sg)
        hiss = highpass(x[ch], 1800, 2) * (sg ** 2) * (0.3 if not storm else 0.55)
        out[ch] = body * 0.16 + hiss * 0.05
    out = lowpass(out, 6500, 2)
    out = fade_edges(out, 1.2, 1.2)
    return out * intensity


def amb_room(dur, intensity=0.25, seed=0):
    n = sec(dur)
    t = np.arange(n) / SR
    hum = 0.5 * np.sin(2 * math.pi * 60 * t) + 0.25 * np.sin(2 * math.pi * 120 * t + 0.4) + 0.1 * np.sin(2 * math.pi * 180 * t + 1.1)
    air = lowpass(_stereo_noise(n, seed + 71, 'pink'), 480, 2)[0] * 0.8
    y = hum * 0.035 + air * 0.08
    y *= _slow_lfo(n, 0.09, seed + 72, 0.8, 1.0)
    st = np.stack([y, np.roll(y, 97)])
    st = fade_edges(st, 0.6, 0.6)
    return st * intensity


# ================================================================== storms & impacts
def thunder(dur=4.5, intensity=1.0, seed=0, close=True):
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed + 101)
    out = np.zeros((2, n))
    # low rumble: several overlapping decaying brown noise swells
    for ch in range(2):
        rum = brown(n, rng)
        rum = bandpass(rum, 28, 140, 2)
        env = np.exp(-t / (dur * 0.22)) * (1 - np.exp(-t / 0.03))
        # rolling sub-swells
        roll = 1 + 0.5 * np.sin(2 * math.pi * (1.3 + 0.4 * rng.random()) * t + rng.random() * 6.28) * np.exp(-t / (dur * 0.3))
        out[ch] += rum * env * roll * 1.0
    if close:
        # cracking tearing noise burst
        crack = white(n, rng)
        crack = bandpass(crack, 350, 3800, 2)
        cenv = (1 - np.exp(-t / 0.004)) * (np.exp(-t / 0.11) + 0.35 * np.exp(-t / 0.55))
        # flutter (tearing)
        flut = 0.55 + 0.45 * np.clip(np.sin(2 * math.pi * 23 * t + 2 * np.sin(2 * math.pi * 7 * t)), -1, 1)
        crack *= cenv * flut
        out[0] += np.roll(crack, 0) * 0.55
        out[1] += np.roll(crack, 211) * 0.5
        # distant slap echo
        d = sec(0.32)
        out[:, d:] += lowpass(out[:, :-d], 280, 2) * 0.25
    out = norm(out) * 0.8
    out = fade_edges(out, 0.002, min(1.2, dur * 0.3))
    return out * intensity


def boom(intensity=1.0, dur=3.2, f0=62.0, f1=29.0, braam=False, braam_midi=(26, 33, 38), seed=0):
    n = sec(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed + 201)
    f = f1 + (f0 - f1) * np.exp(-t / 0.12)
    ph = 2 * math.pi * np.cumsum(f) / SR
    sub = np.sin(ph) * np.exp(-t / (dur * 0.3)) * (1 - np.exp(-t / 0.006))
    sub += 0.35 * np.sin(2 * ph) * np.exp(-t / 0.4)
    noise = lowpass(white(n, rng), 160, 2, zero_phase=False) * np.exp(-t / 0.42) * 1.3
    noise += lowpass(white(n, rng), 900, 2, zero_phase=False) * np.exp(-t / 0.07) * 0.45
    mono = sub * 1.1 + noise
    out = np.stack([mono, mono * 0.94 + np.roll(mono, 13) * 0.06])
    if braam:
        # low brass-like cluster of detuned saws with slow filter opening
        b = np.zeros(n)
        for m in braam_midi:
            fr = midi(m)
            for cents in (-6, 0, 7):
                b += saw(fr * 2 ** (cents / 1200.0), n, ph0=rng.random()) * 0.33
        b = lowpass(b, 320, 4)
        b_hi = lowpass(b, 1200, 2)
        open_env = (1 - np.exp(-t / 0.09)) * np.exp(-t / (dur * 0.42))
        b = (b * 0.6 + b_hi * 0.4 * np.exp(-t / 0.8)) * open_env
        out += stereo(np.tanh(b * 1.3) * 0.55, 0.0)
    out = norm(out) * 0.88
    out = fade_edges(out, 0.001, min(0.6, dur * 0.25))
    return out * intensity


def title_boom(intensity=1.0):
    """Cinematic sub drop + braam + shimmering tail for the title card."""
    dur = 4.2
    n = sec(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    b = boom(1.0, 3.6, f0=68, f1=28, braam=True, braam_midi=(26, 33, 38), seed=5)
    m = min(n, b.shape[1])
    out[:, :m] += b[:, :m] * 0.95
    # airy upper swell (like a distant choir/cymbal)
    rng = np.random.default_rng(77)
    sw = highpass(white(n, rng), 2800, 2) * (1 - np.exp(-t / 0.5)) * np.exp(-t / 1.5) * 0.07
    out += stereo(sw, 0.0)
    ch = choir([50, 57, 62, 65], 3.4, vel=0.5, vowel='oh', attack=0.5, release=2.2, seed=31)
    cm = min(n - sec(0.15), ch.shape[1])
    out[:, sec(0.15):sec(0.15) + cm] += ch[:, :cm] * 0.55
    out = add_reverb(out, 0.25, IR_HALL)[:, :n]
    return norm(out, 0.85) * intensity


def wind_gust(dur=1.3, intensity=0.8, seed=0):
    n = sec(dur)
    t = np.arange(n) / SR
    x = _stereo_noise(n, seed + 301, 'pink')
    out = np.zeros((2, n))
    env = np.sin(np.clip(t / dur, 0, 1) * math.pi) ** 1.6
    for i, (lo, hi, g) in enumerate([(260, 620, 0.9), (500, 1200, 0.7), (1000, 2400, 0.5)]):
        sweep = np.clip(t / dur, 0, 1)
        y1 = bandpass(x, lo, hi, 2)
        y2 = bandpass(x, lo * 1.6, hi * 1.7, 2)
        out += g * (y1 * (1 - sweep) + y2 * sweep)
    # whistle
    fw = 620 + 320 * np.sin(np.clip(t / dur, 0, 1) * math.pi)
    whs = np.sin(2 * math.pi * np.cumsum(fw) / SR + 3 * np.sin(2 * math.pi * 3.1 * t)) * 0.1
    out += stereo(whs, 0.2)
    out *= env * 0.16
    out = add_reverb(out, 0.18, IR_HALL)[:, :n]
    return norm(out) * intensity


def riser(dur=2.8, intensity=0.8, seed=0):
    """Tension riser: accelerating tremolo, rising filter sweep and pitch climb, hard stop."""
    n = sec(dur)
    t = np.arange(n) / SR
    u = t / dur
    rng = np.random.default_rng(seed + 401)
    out = np.zeros((2, n))
    # rising noise sweep
    for ch in range(2):
        w = white(n, rng)
        layers = []
        for k, fc in enumerate([300, 600, 1200, 2400, 4800]):
            cen = fc * (1 + 2.2 * u)
            # crude sweep: blend fixed filter outputs by u (cheap + smooth)
            pass
        # use three bands blended
        lo = bandpass(w, 200, 700, 2)
        mid = bandpass(w, 700, 2200, 2)
        hi = bandpass(w, 2200, 6000, 2)
        y = lo * (1 - u) + mid * np.sin(u * math.pi) * 0.9 + hi * (u ** 1.4)
        out[ch] = y
    # rising tone cluster
    fbase = 110.0 * (2 ** (u * 1.0))
    tone = np.zeros(n)
    for ratio, amp in [(1, 0.6), (1.5, 0.35), (2, 0.3), (3, 0.18)]:
        ph = 2 * math.pi * np.cumsum(fbase * ratio) / SR
        tone += amp * np.sin(ph + 0.6 * np.sin(2 * math.pi * (3 + 7 * u) * t))
    # tremolo that accelerates
    trem = 0.65 + 0.35 * np.sin(2 * math.pi * np.cumsum(5 + 26 * u) / SR)
    env = (u ** 2.2) * (0.6 + 0.4 * u)
    out = out * 0.5 + stereo(tone * trem, 0.0) * 0.32
    out *= env
    # reverse-cymbal style top
    cym = highpass(_stereo_noise(n, seed + 402, 'white'), 4500, 2) * (u ** 3.2) * 0.35
    out += cym
    out = fade_edges(out, 0.05, 0.025)
    out = add_reverb(out, 0.14, IR_HALL)[:, :n]
    out = norm(out, 0.7)
    return out * intensity


# ================================================================== UI / magic
def beep(freq=880.0, intensity=0.3, dur=0.11):
    n = sec(dur)
    t = np.arange(n) / SR
    y = np.sin(2 * math.pi * freq * t) + 0.3 * np.sin(2 * math.pi * freq * 2 * t) + 0.12 * np.sin(2 * math.pi * freq * 3 * t)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / (dur * 0.42))
    y = y * env
    fade_edges(y, 0.0, 0.01)
    out = stereo(y * 0.3, 0.15)
    return out * (intensity * 2.2)


def chime(freq=1568.0, intensity=0.4, soft=False, dur=2.8):
    m = 69 + 12 * math.log2(freq / 440.0)
    y = keys('glock' if not soft else 'celesta', m, dur=dur, vel=0.65, pan=0.18)[0]
    out = np.zeros((2, sec(dur + 2.4)))
    out[:, :len(y)] += y * 1.3
    out = add_reverb(out, 0.42, IR_HALL)
    return norm(out, 0.5) * (intensity * 1.8)


def sparkle(intensity=0.45, seed=0, dur=1.9):
    """Cluster of tiny high chimes glittering across the stereo field."""
    rng = np.random.default_rng(seed + 501)
    scale = [86, 88, 90, 93, 95, 98, 100, 102]  # D major pentatonic high
    length = dur + 1.8
    out = np.zeros((2, sec(length)))
    count = 10 + int(rng.random() * 4)
    for i in range(count):
        t0 = rng.random() ** 1.4 * dur * 0.75
        m = scale[int(rng.random() * len(scale))] + int(rng.integers(0, 2)) * 12
        f = midi(m)
        d = 0.8 + rng.random() * 1.0
        y = keys('glock', m, dur=d, vel=0.35 + 0.3 * rng.random(), pan=rng.uniform(-0.7, 0.7)) * (0.75 ** (i / count * 1.5))
        i0 = sec(t0)
        mlen = min(y.shape[1], out.shape[1] - i0)
        out[:, i0:i0 + mlen] += y[:, :mlen] * 0.5
    out = add_reverb(out, 0.38, IR_HALL)
    return norm(out, 0.42) * (intensity * 1.9)


def magic_shimmer(intensity=0.45, dur=1.8, seed=0):
    """Glittery rising harmonic dust + airy noise tail."""
    n = sec(dur + 1.6)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed + 601)
    out = np.zeros((2, n))
    # soft bell cluster (D major 9)
    for i, m in enumerate([86, 90, 93, 98, 100, 105]):
        y = keys('celesta', m, dur=dur * 0.9, vel=0.3, pan=(-1) ** i * (0.25 + 0.1 * i))[0]
        tt = sec(0.04 + i * dur * 0.11)
        out[:, tt:tt + len(y)] += y * 0.4
    # airy shimmer
    air = bandpass(_stereo_noise(n, seed + 602, 'white'), 4200, 9000, 2)
    air *= (1 - np.exp(-t / 0.3)) * np.exp(-t / (dur * 0.9)) * _slow_lfo(n, 3.1, seed + 603, 0.4, 1.0)
    out += air * 0.06
    out = add_reverb(out, 0.4, IR_HALL)[:, :n + sec(0.8)]
    return norm(out, 0.4) * (intensity * 2.0)


def luma_enter(dur=1.6, intensity=0.8):
    """Falling star-seed: descending twinkle whoosh into a soft landing chime."""
    n = sec(dur + 1.6)
    t = np.arange(n) / SR
    rng = np.random.default_rng(701)
    out = np.zeros((2, n))
    # falling whistling whoosh (descending band + descending tone)
    u = np.clip(t / dur, 0, 1)
    fc = 3600 * (1 - u) + 700 * u
    tw = np.sin(2 * math.pi * np.cumsum(fc) / SR + 0.8 * np.sin(2 * math.pi * 11 * t)) * (0.5 + 0.5 * np.sin(2 * math.pi * 17 * t)) ** 2
    env = (1 - np.exp(-t / 0.08)) * (1 - u) ** 1.5
    out += stereo(tw * env * 0.12, -0.35)
    air = bandpass(_stereo_noise(n, 702, 'white'), 1500, 7000, 2) * env * 0.16
    out += air
    # pan drift from right top to centre
    pan = np.clip(0.6 - 1.2 * u, -0.6, 0.6)
    out[0] *= (0.8 + 0.25 * pan)
    out[1] *= (0.8 - 0.25 * pan)
    # landing chime + sparkle at t=dur*0.62
    tl = dur * 0.62
    for k, (m, dt) in enumerate([(93, 0.0), (98, 0.05), (100, 0.11), (105, 0.18)]):
        y = keys('glock', m, dur=1.5, vel=0.45, pan=(-0.2 + 0.15 * k))
        i0 = sec(tl + dt)
        mm = min(y.shape[1], n - i0)
        if mm > 0:
            out[:, i0:i0 + mm] += y[:, :mm] * 0.55
    out = add_reverb(out, 0.35, IR_HALL)[:, :sec(dur + 1.4)]
    return norm(out, 0.5) * (intensity * 1.7)


def beam_ignite(dur=2.6, intensity=0.8):
    """Warm power-up whoosh: rising airy sweep + glowing chord swell + harmonic hum."""
    n = sec(dur)
    t = np.arange(n) / SR
    u = t / dur
    rng = np.random.default_rng(801)
    out = np.zeros((2, n))
    sweep = bandpass(_stereo_noise(n, 802, 'pink'), 300, 1400, 2) * (0.25 + 0.75 * np.sin(np.clip(u * 1.15, 0, 1) * math.pi) ** 1.2)
    sweep2 = bandpass(_stereo_noise(n, 803, 'white'), 1500, 5200, 2) * (u ** 1.8)
    out += sweep * 0.2 + sweep2 * 0.08
    ch = choir([62, 69, 74, 78, 81], dur, vel=0.55, vowel='ah', attack=0.45, release=dur * 0.55, seed=43, swell=0.6)
    out += ch * 0.8
    # warm hum swell
    hum = np.zeros(n)
    for m, a in [(50, 0.5), (57, 0.35), (62, 0.3)]:
        hum += a * np.sin(2 * math.pi * midi(m) * t + 0.3 * np.sin(2 * math.pi * 5.2 * t))
    hum *= (1 - np.exp(-t / 0.3)) * np.sin(np.clip(u, 0, 1) * math.pi) ** 0.7
    out += stereo(hum, 0.0) * 0.16
    out = lowpass(out, 7000, 2)
    out = add_reverb(out, 0.3, IR_BIG)[:, :n]
    out = fade_edges(out, 0.05, 0.4)
    return norm(out, 0.6) * intensity


def clouds_part(dur=4.2, intensity=0.75):
    """Huge soft opening sweep as the storm clouds peel apart."""
    n = sec(dur)
    t = np.arange(n) / SR
    u = t / dur
    out = np.zeros((2, n))
    rng = np.random.default_rng(901)
    for ch in range(2):
        w = pink(n, rng)
        lo = bandpass(w, 120, 500, 2)
        mid = bandpass(w, 500, 1600, 2)
        hi = bandpass(w, 1600, 5200, 2)
        y = lo * (1 - 0.5 * u) + mid * (u ** 1.2) * 1.0 + hi * (u ** 2.4) * 0.8
        out[ch] = y
    # slow pan spread opening outward
    spread = np.clip(u * 1.4, 0, 1)
    left = out[0] * (1 - 0.4 * spread) + out[1] * 0.25 * spread
    right = out[1] * (1 - 0.4 * spread) + out[0] * 0.25 * spread
    out = np.stack([left, right])
    env = np.sin(np.clip(u, 0, 1) * math.pi) ** 0.8 * (0.35 + 0.65 * u)
    out *= env * 0.24
    # deep pad swell underneath
    p = pad([38, 45, 50, 57], dur, vel=0.55, attack=dur * 0.35, release=dur * 0.4, cutoff=600, sub=0.35, seed=902)
    out += p * 0.75
    out = add_reverb(out, 0.35, IR_BIG)[:, :n]
    out = fade_edges(out, 0.15, 0.6)
    return norm(out, 0.55) * intensity


# ================================================================== whales
def _glide_voice(dur, pts, harm=(1.0, 0.3, 0.12, 0.05), vib=0.012, vib_rate=4.4, breath=0.025, seed=0):
    """One smooth whale syllable with a pitch contour given as [(u, hz), ...]."""
    n = sec(dur)
    t = np.arange(n) / SR
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    if len(pts) >= 3:
        f = interpolate.PchipInterpolator(xs, ys)(np.linspace(0, 1, n))
    else:
        f = np.interp(np.linspace(0, 1, n), xs, ys)
    rng = np.random.default_rng(seed)
    f = f * (1.0 + vib * np.sin(2 * math.pi * vib_rate * t + rng.random() * 6.28))
    f = f * (1.0 + 0.018 * np.sin(2 * math.pi * 0.8 * t + rng.random() * 6.28))
    ph = 2 * math.pi * np.cumsum(f) / SR
    y = np.zeros(n)
    for k, a in enumerate(harm, start=1):
        # higher harmonics sing quieter over time (vowel-ish motion)
        aa = a * (0.65 + 0.35 * np.exp(-t / (dur * 0.5))) if k > 1 else a
        y += aa * np.sin(k * ph + (k - 1) * 0.4 + 0.25 * np.sin(2 * math.pi * (2.1 + 0.3 * k) * t))
    # sub octave body
    y += 0.22 * np.sin(0.5 * ph + 0.3)
    # breath noise following the pitch movement
    if breath > 0:
        b = bandpass(white(n, rng), 300, 1400, 2)
        y += b * breath * (0.6 + 0.4 * np.sin(2 * math.pi * 2.3 * t + 1))
    env = np.sin(np.clip(t / dur, 0, 1) * math.pi) ** 0.65
    # slight onset scoop
    env *= 1 - 0.25 * np.exp(-t / 0.05)
    y = lowpass(y * env, 2400, 2)
    return y * 0.5


_WHALE_PHRASES = {
    1: [  # stately call — sky reveal
        (0.0, 1.5, [(0, 190), (0.35, 290), (0.75, 250), (1, 205)]),
        (1.7, 1.0, [(0, 250), (0.5, 400), (1, 340)]),
        (2.8, 1.3, [(0, 320), (0.3, 470), (0.7, 400), (1, 260)]),
        (4.3, 1.6, [(0, 210), (0.45, 180), (0.8, 240), (1, 200)]),
    ],
    2: [  # curious chirps — encounter start
        (0.0, 0.28, [(0, 520), (0.5, 760), (1, 640)]),
        (0.36, 0.22, [(0, 610), (0.6, 880), (1, 720)]),
        (0.72, 0.3, [(0, 500), (0.4, 700), (0.8, 560), (1, 480)]),
        (1.08, 0.24, [(0, 440), (0.6, 380), (1, 460)]),
    ],
    3: [  # warm reply — encounter end
        (0.0, 0.9, [(0, 230), (0.4, 330), (1, 280)]),
        (1.05, 1.3, [(0, 280), (0.5, 360), (1, 210)]),
    ],
    4: [  # long farewell — dawn
        (0.0, 1.7, [(0, 200), (0.3, 300), (0.65, 340), (1, 250)]),
        (1.9, 1.1, [(0, 260), (0.5, 420), (1, 360)]),
        (3.15, 2.2, [(0, 330), (0.4, 280), (0.8, 230), (1, 170)]),
    ],
}


def whale_song(dur=4.0, intensity=0.7, seed=1):
    """Procedural whale song: gliding syllables drenched in a huge reverb."""
    phrase = _WHALE_PHRASES.get(seed, _WHALE_PHRASES[1])
    total = dur + 3.2
    out = np.zeros((2, sec(total)))
    rng = np.random.default_rng(seed * 13 + 3)
    for i, (t0, d, pts) in enumerate(phrase):
        if t0 + 0.15 > dur:
            continue
        d2 = min(d, dur - t0)
        y = _glide_voice(d2, pts, seed=seed * 7 + i)
        pan = [-0.45, 0.3, 0.0, -0.15][i % 4] + rng.uniform(-0.1, 0.1)
        gl, gr = pan_gains(pan)
        i0 = sec(t0)
        m = min(len(y), out.shape[1] - i0)
        out[0, i0:i0 + m] += y[:m] * gl * 1.41
        out[1, i0:i0 + m] += y[:m] * gr * 1.41
    wet = add_reverb(out, 0.75, IR_BIG)
    wet = wet[:, :sec(total)]
    wet = lowpass(wet, 3600, 2)
    wet = fade_edges(wet, 0.02, 0.6)
    return norm(wet, 0.55) * (intensity * 1.7)


def whale_enter(dur=2.2, intensity=0.8):
    """Sub-bass swell + distant whale call as Astra glides in."""
    n = sec(dur + 1.5)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    out = np.zeros((2, n))
    # deep sub swell
    sub = np.sin(2 * math.pi * np.cumsum(38 + 18 * np.sin(u * math.pi)) / SR) * (np.sin(np.clip(u, 0, 1) * math.pi) ** 1.4)
    out += stereo(sub, 0.0) * 0.32
    # airy rush (pan right to left as the whale glides across)
    rush = bandpass(_stereo_noise(n, 1101, 'pink'), 160, 900, 2) * (np.sin(np.clip(u, 0, 1) * math.pi) ** 1.2) * 0.28
    out += rush
    # low moaning call
    call = _glide_voice(min(1.9, dur), [(0, 110), (0.4, 175), (0.75, 165), (1, 100)], harm=(1, 0.45, 0.2, 0.1), vib=0.02, vib_rate=3.2, seed=1102)
    i0 = sec(dur * 0.2)
    m = min(len(call), n - i0)
    out[0, i0:i0 + m] += call[:m] * 0.55
    out[1, i0:i0 + m] += call[:m] * 0.32
    out = add_reverb(out, 0.55, IR_BIG)[:, :n]
    out = fade_edges(out, 0.1, 0.5)
    return norm(out, 0.55) * intensity


def whale_chirp(dur=1.4, intensity=0.45, seed=2):
    return whale_song(dur=dur, intensity=intensity * 1.5, seed=seed)


def ignition_boom(intensity=1.0):
    """The lamp catches: massive sub + bright burst + choir bloom + long tail."""
    dur = 5.0
    n = sec(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    b = boom(1.0, 3.4, f0=74, f1=27, braam=True, braam_midi=(26, 38, 45, 50), seed=9)
    m = min(n, b.shape[1])
    out[:, :m] += b[:, :m]
    # bright bloom (cymbal-ish + choir major chord)
    bloom = highpass(_stereo_noise(n, 1201, 'white'), 3000, 2) * (1 - np.exp(-t / 0.03)) * np.exp(-t / 0.9) * 0.10
    out += bloom
    ch = choir([62, 66, 69, 74, 78, 81], 4.4, vel=0.7, vowel='ah', attack=0.28, release=2.4, seed=47, swell=0.5)
    cm = min(n, ch.shape[1])
    out[:, :cm] += ch[:, :cm] * 0.9
    # glock fanfare arpeggio
    for i, mnote in enumerate([86, 90, 93, 98, 102, 105]):
        y = keys('glock', mnote, dur=1.8, vel=0.5, pan=(-0.5 + 0.2 * i))
        i0 = sec(0.02 + i * 0.055)
        mm = min(y.shape[1], n - i0)
        out[:, i0:i0 + mm] += y[:, :mm] * 0.5
    out = add_reverb(out, 0.32, IR_BIG)[:, :n]
    out = fade_edges(out, 0.001, 0.8)
    return norm(out, 0.86) * intensity


def soft_chime(freq=1318.0, intensity=0.35):
    return chime(freq=freq, intensity=intensity * 1.1, soft=True, dur=3.2)
