#!/usr/bin/env python3
"""Lumen procedural audio toolkit.

Pure numpy/scipy synthesis: oscillators, envelopes, filters, synthetic reverb,
soft instruments and sound-design generators. No samples are loaded anywhere —
every sound in the film is built from these primitives.
"""
import math
import numpy as np
from scipy import signal

SR = 48000

# ------------------------------------------------------------------ basics
def sec(n):
    return int(round(n * SR))


def db(x):
    return 10.0 ** (x / 20.0)


def to_db(x):
    return 20.0 * math.log10(max(1e-12, x))


def midi(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


_NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
         'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def n2m(name):
    """'F#4' -> MIDI number (C4 = 60)."""
    name = name.strip()
    i = 1
    if len(name) > 1 and name[1] in '#b':
        i = 2
    return 12 * (int(name[i:]) + 1) + _NOTE[name[:i]]


def pan_gains(pan):
    """constant-power pan, -1..1 -> (L, R)."""
    a = (max(-1.0, min(1.0, pan)) + 1.0) * 0.25 * math.pi
    return math.cos(a), math.sin(a)


def stereo(mono, pan=0.0):
    gl, gr = pan_gains(pan)
    return np.stack([mono * gl, mono * gr]).astype(np.float64)


def norm(x, peak=0.9):
    p = np.max(np.abs(x)) if len(x) else 0.0
    return x * (peak / p) if p > 1e-9 else x


# ------------------------------------------------------------------ envelopes
def adsr(n, a=0.01, d=0.1, s=0.7, r=0.2, sr=SR, shape=2.0):
    """ADSR over exactly n samples: attack, decay to sustain, release from sustain."""
    env = np.zeros(n)
    an = max(0, min(int(a * sr), n))
    rn = max(0, min(int(r * sr), n - an))
    dn = max(0, min(int(d * sr), n - an - rn))
    sn = max(0, n - an - dn - rn)
    if an > 0:
        env[:an] = np.linspace(0, 1, an)
    if dn > 0:
        env[an:an + dn] = 1 - (1 - s) * (1 - (1 - np.linspace(0, 1, dn)) ** shape)
    if sn > 0:
        env[an + dn:an + dn + sn] = s
    if rn > 0:
        env[an + dn + sn:] = s * (np.linspace(1, 0, rn) ** shape)
    return env


def exp_env(n, decay, sr=SR, attack=0.002):
    t = np.arange(n) / sr
    env = np.exp(-t / decay)
    an = max(1, int(attack * sr))
    if an < n:
        env[:an] *= np.linspace(0, 1, an)
    return env


def fade_edges(x, fi=0.01, fo=0.01, sr=SR):
    n = x.shape[-1]
    a, b = min(n, int(fi * sr)), min(n, int(fo * sr))
    if a > 0:
        w = np.linspace(0, 1, a) ** 1.5
        if x.ndim == 1:
            x[:a] *= w
        else:
            x[:, :a] *= w
    if b > 0:
        w = np.linspace(1, 0, b) ** 1.5
        if x.ndim == 1:
            x[-b:] *= w
        else:
            x[:, -b:] *= w
    return x


# ------------------------------------------------------------------ oscillators
def phase(freq, n, sr=SR, ph0=0.0):
    if np.isscalar(freq):
        return ph0 + freq * np.arange(n) / sr
    f = np.asarray(freq, dtype=np.float64)[:n]
    if len(f) < n:
        f = np.concatenate([f, np.full(n - len(f), f[-1])])
    return ph0 + np.cumsum(f) / sr


def sine(freq, n, sr=SR, ph0=0.0):
    return np.sin(2 * math.pi * phase(freq, n, sr, ph0))


def triangle(freq, n, sr=SR, ph0=0.0):
    p = phase(freq, n, sr, ph0) % 1.0
    return 4 * np.abs(p - 0.5) - 1


def _polyblep(t, dt):
    y = np.zeros_like(t)
    m = t < dt
    tt = t[m] / dt[m] if np.ndim(dt) else t[m] / dt
    y[m] = 2 * tt - tt * tt - 1
    m2 = t > 1 - (dt if np.ndim(dt) == 0 else dt)
    if np.ndim(dt):
        m2 = t > 1 - dt
        tt2 = (t[m2] - 1) / dt[m2]
    else:
        tt2 = (t[m2] - 1) / dt
    y[m2] = tt2 * tt2 + 2 * tt2 + 1
    return y


def saw(freq, n, sr=SR, ph0=0.0):
    """Band-limited (polyBLEP) sawtooth. freq scalar or array."""
    p = phase(freq, n, sr, ph0)
    t = p % 1.0
    dt = (freq / sr) if np.isscalar(freq) else np.asarray(freq)[:n] / sr
    y = 2 * t - 1
    y -= _polyblep(t, dt)
    return y


def square(freq, n, sr=SR, ph0=0.0, duty=0.5):
    p = phase(freq, n, sr, ph0)
    t = p % 1.0
    dt = (freq / sr) if np.isscalar(freq) else np.asarray(freq)[:n] / sr
    y = np.where(t < duty, 1.0, -1.0)
    y += _polyblep(t, dt)
    t2 = (t + (1 - duty)) % 1.0
    y -= _polyblep(t2, dt)
    return y


def harmonic(freq, n, sr=SR, amps=None, ratios=None, ph0=0.0):
    """Additive tone from arbitrary partial list."""
    if amps is None:
        amps = [1.0, 0.5, 0.25, 0.12, 0.06]
    if ratios is None:
        ratios = list(range(1, len(amps) + 1))
    p = 2 * math.pi * phase(freq, n, sr, ph0)
    y = np.zeros(n)
    for a, r in zip(amps, ratios):
        y += a * np.sin(p * r)
    return y


# ------------------------------------------------------------------ noise
def white(n, rng):
    return rng.standard_normal(n)


def pink(n, rng):
    """Paul Kellet style pink noise via FFT shaping (exact 1/f power)."""
    w = rng.standard_normal(n)
    X = np.fft.rfft(w)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f[0] = f[1]
    X *= 1.0 / np.sqrt(f)
    y = np.fft.irfft(X, n)
    return y / (np.std(y) + 1e-9)


def brown(n, rng):
    w = rng.standard_normal(n)
    X = np.fft.rfft(w)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f[0] = f[1]
    X *= 1.0 / f
    y = np.fft.irfft(X, n)
    return y / (np.std(y) + 1e-9)


# ------------------------------------------------------------------ filters
def _sos(kind, fc, order=2, sr=SR):
    nyq = sr / 2
    if isinstance(fc, (list, tuple)):
        wn = [max(10.0, min(nyq * 0.98, c)) / nyq for c in fc]
    else:
        wn = max(10.0, min(nyq * 0.98, fc)) / nyq
    return signal.butter(order, wn, btype=kind, output='sos')


def lowpass(x, fc, order=2, sr=SR, zero_phase=True):
    s = _sos('low', fc, order, sr)
    if zero_phase and x.shape[-1] > 3 * (2 * len(s) + 1):
        return signal.sosfiltfilt(s, x, axis=-1)
    return signal.sosfilt(s, x, axis=-1)


def highpass(x, fc, order=2, sr=SR, zero_phase=True):
    s = _sos('high', fc, order, sr)
    if zero_phase and x.shape[-1] > 3 * (2 * len(s) + 1):
        return signal.sosfiltfilt(s, x, axis=-1)
    return signal.sosfilt(s, x, axis=-1)


def bandpass(x, lo, hi, order=2, sr=SR, zero_phase=True):
    s = _sos('band', (lo, hi), order, sr)
    if zero_phase and x.shape[-1] > 3 * (2 * len(s) + 1):
        return signal.sosfiltfilt(s, x, axis=-1)
    return signal.sosfilt(s, x, axis=-1)


def shelf_hi(x, fc, gain_db, sr=SR):
    """Simple high shelf using RBJ biquad (causal)."""
    A = 10 ** (gain_db / 40.0)
    w0 = 2 * math.pi * fc / sr
    alpha = math.sin(w0) / 2 * math.sqrt(2)
    cw = math.cos(w0)
    b0 = A * ((A + 1) + (A - 1) * cw + 2 * math.sqrt(A) * alpha)
    b1 = -2 * A * ((A - 1) + (A + 1) * cw)
    b2 = A * ((A + 1) + (A - 1) * cw - 2 * math.sqrt(A) * alpha)
    a0 = (A + 1) - (A - 1) * cw + 2 * math.sqrt(A) * alpha
    a1 = 2 * ((A - 1) - (A + 1) * cw)
    a2 = (A + 1) - (A - 1) * cw - 2 * math.sqrt(A) * alpha
    return signal.lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x, axis=-1)


def shelf_lo(x, fc, gain_db, sr=SR):
    A = 10 ** (gain_db / 40.0)
    w0 = 2 * math.pi * fc / sr
    alpha = math.sin(w0) / 2 * math.sqrt(2)
    cw = math.cos(w0)
    b0 = A * ((A + 1) - (A - 1) * cw + 2 * math.sqrt(A) * alpha)
    b1 = 2 * A * ((A - 1) - (A + 1) * cw)
    b2 = A * ((A + 1) - (A - 1) * cw - 2 * math.sqrt(A) * alpha)
    a0 = (A + 1) + (A - 1) * cw + 2 * math.sqrt(A) * alpha
    a1 = -2 * ((A - 1) + (A + 1) * cw)
    a2 = (A + 1) + (A - 1) * cw - 2 * math.sqrt(A) * alpha
    return signal.lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x, axis=-1)


def soft_clip(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)


# ------------------------------------------------------------------ reverb (convolution with synthetic IR)
_ir_cache = {}


def make_ir(dur=2.6, decay=0.55, predelay=0.02, damp=3200.0, seed=1, width=1.0):
    """Synthetic stereo impulse response: decorrelated decaying noise with HF damping."""
    key = (dur, decay, predelay, damp, seed, width)
    if key in _ir_cache:
        return _ir_cache[key]
    rng = np.random.default_rng(seed)
    n = sec(dur)
    t = np.arange(n) / SR
    env = np.exp(-t / decay)
    env *= 1 - np.exp(-t / 0.012)  # diffusion onset
    out = []
    for ch in range(2):
        w = rng.standard_normal(n)
        early = lowpass(w, damp * 1.6, 2, zero_phase=False)
        late = lowpass(w * env, damp, 2, zero_phase=False)
        # blend bright early reflections into the damped tail
        y = early * np.exp(-t / (decay * 0.35)) * 0.45 + late * 0.85
        # sparse early reflections
        for k in range(7):
            d = int((0.007 + rng.random() * 0.055) * SR)
            if d < n:
                y[d] += (rng.random() * 2 - 1) * 0.5 * (0.75 ** k)
        out.append(y)
    ir = np.stack(out)
    # pre-delay
    pn = sec(predelay)
    if pn > 0:
        ir = np.concatenate([np.zeros((2, pn)), ir], axis=1)
    # normalise energy
    ir /= math.sqrt(np.sum(ir ** 2, axis=1).mean() + 1e-9)
    # width: blend channels
    if width < 1.0:
        m = ir.mean(axis=0, keepdims=True)
        ir = m + (ir - m) * width
    _ir_cache[key] = ir
    return ir


def convolve_reverb(x, ir):
    """x: (n,) or (2,n); ir: (2,m). Returns stereo (2, n+m-1)."""
    if x.ndim == 1:
        L = signal.fftconvolve(x, ir[0])
        R = signal.fftconvolve(x, ir[1])
        return np.stack([L, R])
    L = signal.fftconvolve(x[0], ir[0])
    R = signal.fftconvolve(x[1], ir[1])
    # slight cross-feed for natural envelopment
    L2 = signal.fftconvolve(x[1], ir[0]) * 0.25
    R2 = signal.fftconvolve(x[0], ir[1]) * 0.25
    return np.stack([L + L2, R + R2])


def add_reverb(x, wet=0.2, ir=None, dry=1.0, tail=True):
    """Return stereo x plus wet convolution reverb (same length if tail=False)."""
    if ir is None:
        ir = make_ir()
    xs = x if x.ndim == 2 else np.stack([x, x])
    wetsig = convolve_reverb(xs, ir)
    n = xs.shape[1]
    out = np.zeros_like(wetsig)
    out[:, :n] += xs * dry
    out += wetsig * wet
    if not tail:
        out = out[:, :n]
    return out


# ------------------------------------------------------------------ stereo buffer helpers
class Track:
    """Stereo audio buffer with sample-accurate placement."""

    def __init__(self, dur, name='track'):
        self.dur = dur
        self.n = sec(dur)
        self.name = name
        self.buf = np.zeros((2, self.n), dtype=np.float64)

    def add(self, sig, t=0.0, gain=1.0, pan=0.0):
        """Add mono (n,) or stereo (2,n) signal at time t (seconds)."""
        if sig is None or len(sig) == 0:
            return
        if sig.ndim == 1:
            gl, gr = pan_gains(pan)
            s = np.stack([sig * gl, sig * gr]) * (gain * math.sqrt(2.0) * 0.7071)
        else:
            if pan != 0.0:
                gl, gr = pan_gains(pan)
                s = np.stack([sig[0] * gl * 1.4142, sig[1] * gr * 1.4142]) * gain
            else:
                s = sig * gain
        i0 = int(round(t * SR))
        if i0 < 0:
            s = s[:, -i0:]
            i0 = 0
        if i0 >= self.n:
            return
        m = min(s.shape[1], self.n - i0)
        self.buf[:, i0:i0 + m] += s[:, :m]

    def mul(self, env):
        """Apply a per-sample envelope (mono array of length n or shorter)."""
        if len(env) < self.n:
            env = np.pad(env, (0, self.n - len(env)))
        self.buf *= env[:self.n]


def read_track(path):
    import wave
    with wave.open(path, 'rb') as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        raw = w.readframes(w.getnframes())
    x = np.frombuffer(raw, dtype='<i2').astype(np.float64) / 32768.0
    if ch == 2:
        x = x.reshape(-1, 2).T
    return x, sr


def write_track(path, buf, sr=SR, dither=True, bits=16):
    """Write stereo float buffer to PCM16/24 WAV with TPDF dither."""
    import wave
    import os
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    x = np.asarray(buf, dtype=np.float64)
    if x.ndim == 1:
        x = np.stack([x, x])
    x = np.clip(x, -1.0, 1.0)
    if dither and bits == 16:
        rng = np.random.default_rng(12345)
        d = (rng.random(x.shape) - rng.random(x.shape)) / 32768.0
        x = x + d
    raw = np.clip(x, -1.0, 1.0)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2 if bits == 16 else 3)
        w.setframerate(sr)
        if bits == 16:
            w.writeframes((raw.T.reshape(-1) * 32767.0).astype('<i2').tobytes())
        else:
            iv = (raw.T.reshape(-1) * 8388607.0).astype('<i4')
            b = iv.astype('<i4').view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
            w.writeframes(b)


def rms(x):
    return float(np.sqrt(np.mean(np.square(x)) + 1e-18))


def peak(x):
    return float(np.max(np.abs(x)) + 1e-18)
