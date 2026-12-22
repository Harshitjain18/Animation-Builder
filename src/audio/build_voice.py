#!/usr/bin/env python3
"""Build every spoken line in the film from text, using ffmpeg's Flite TTS
plus character-specific DSP. Outputs dry voice stems, a timing manifest with
amplitude envelopes and approximate word/viseme timings for lip-sync.

No recorded or downloaded speech is used: every sample is synthesized here.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import wave

import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 48000
ENV_RATE = 30
VOWELS = {
    "a": "A", "e": "E", "i": "E", "y": "E", "o": "O", "u": "U",
    "m": "M", "b": "M", "p": "M", "f": "F", "v": "F",
}


def read_wav(path):
    with wave.open(path, "rb") as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        sw = w.getsampwidth()
        raw = w.readframes(w.getnframes())
    if sw == 2:
        x = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
    elif sw == 4:
        x = np.frombuffer(raw, dtype=np.int32).astype(np.float64) / 2147483648.0
    else:
        raise ValueError(f"unsupported wav width {sw}")
    if ch > 1:
        x = x.reshape(-1, ch)
    return x, sr


def write_wav(path, x, sr=SR, stereo=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    x = np.asarray(x, dtype=np.float64)
    peak = np.max(np.abs(x)) if len(x) else 0.0
    if peak > 0.999:
        x = x / peak * 0.999
    with wave.open(path, "wb") as w:
        w.setnchannels(2 if stereo else 1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767.0).astype("<i2").tobytes())


def moving_rms(x, win):
    win = max(1, int(win))
    p = np.convolve(x * x, np.ones(win) / win, mode="same")
    return np.sqrt(np.maximum(p, 0.0))


def ffmpeg_run(args):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {' '.join(args)}\n{p.stderr}")


def synth_flite(text, voice, workdir, tag="line"):
    txt = os.path.join(workdir, f"{tag}.txt")
    raw = os.path.join(workdir, f"{tag}_raw.wav")
    with open(txt, "w") as fh:
        fh.write(text)
    ffmpeg_run(["-f", "lavfi", "-i", f"flite=textfile={txt}:voice={voice}",
                "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", raw])
    return raw


def active_duration(raw_path):
    x, sr = read_wav(raw_path)
    env = moving_rms(x, int(sr * 0.012))
    thr = max(0.008, env.max() * 0.03)
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return len(x) / sr
    return float((idx[-1] - idx[0]) / sr)


def process_line(raw_path, prof, workdir):
    """Apply character voice transform with rubberband + EQ, return mono float array."""
    chain = prof.get("chain", "mira")
    out = os.path.join(workdir, "proc.wav")
    tempo = prof.get("tempo", 1.0)
    pitch = prof.get("pitch", 1.0)
    formant = "preserved" if chain == "narrator" else "shifted"
    filters = [f"rubberband=pitch={pitch}:tempo={tempo}:formant={formant}:pitchq=quality"]
    if chain == "narrator":
        filters += [
            "highpass=f=55",
            "equalizer=f=130:t=q:w=0.9:g=2.2",
            "equalizer=f=420:t=q:w=1.1:g=-1.4",
            "equalizer=f=3000:t=q:w=1.2:g=1.2",
            "acompressor=threshold=0.11:ratio=3:attack=12:release=140:makeup=1.6",
        ]
    elif chain == "mira":
        filters += [
            "highpass=f=130",
            "equalizer=f=300:t=q:w=1.1:g=1.8",
            "equalizer=f=4300:t=q:w=1.2:g=1.6",
            "acompressor=threshold=0.11:ratio=2.5:attack=8:release=120:makeup=1.4",
        ]
    elif chain == "pip":
        filters += [
            "highpass=f=170",
            "equalizer=f=1800:t=q:w=1.0:g=1.5",
            "acompressor=threshold=0.11:ratio=3:attack=6:release=100:makeup=1.5",
        ]
    ffmpeg_run(["-i", raw_path, "-af", ",".join(filters), "-ar", str(SR), "-ac", "1",
                "-c:a", "pcm_s16le", out])
    x, sr = read_wav(out)
    assert sr == SR
    if chain == "pip":
        x = robotize(x)
    return x


def robotize(x, sr=SR):
    """A light metallic robot colour: comb resonances, gentle ring-mod,
    band-limiting and a touch of quantization. Keeps speech intelligible."""
    t = np.arange(len(x)) / sr
    y = x.copy()
    for d_ms, a in [(2.6, 0.26), (5.2, 0.15), (8.1, 0.08)]:
        d = int(sr * d_ms / 1000)
        y[d:] += a * x[:-d]
    # ring-modulation around a vocal-ish 61 Hz, shallow so consonants stay clear
    y *= (1 - 0.17) + 0.17 * np.sin(2 * np.pi * 61.0 * t)
    # bandpass + nasal presence
    sos = butter(2, [190, 7200], btype="bandpass", fs=sr, output="sos")
    y = sosfiltfilt(sos, y)
    # metallic bell partial gated by speech envelope (very quiet)
    env = np.maximum(moving_rms(x, int(sr * 0.02)), 0.0)
    bell = np.sin(2 * np.pi * 932.0 * t) * 0.035 * env / (env.max() + 1e-9)
    y = y + bell
    # soft saturation + 12-bit quantization
    y = np.tanh(y * 1.5) / np.tanh(1.5)
    y = np.round(y * 2048.0) / 2048.0
    return y


def trim_and_normalize(x, sr=SR):
    env = moving_rms(x, int(sr * 0.014))
    # ignore filter/quantization noise floor
    peak_env = env.max()
    thr = max(0.006, peak_env * 0.035)
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return x
    pre = int(sr * 0.035)
    post = int(sr * 0.09)
    a = max(0, idx[0] - pre)
    b = min(len(x), idx[-1] + post)
    y = x[a:b].copy()
    # tiny fades to avoid clicks
    n = int(sr * 0.006)
    y[:n] *= np.linspace(0, 1, n)
    y[-n:] *= np.linspace(1, 0, n)
    act = moving_rms(y, int(sr * 0.02))
    speech = y[int(sr * 0.03): max(int(sr * 0.03) + 1, len(y) - int(sr * 0.09))]
    rms = float(np.sqrt(np.mean(speech ** 2))) + 1e-9
    peak = float(np.max(np.abs(y))) + 1e-9
    target_rms = 0.115
    gain = min(target_rms / rms, 0.90 / peak)
    y *= gain
    # soft-limit the rare peak
    y = np.tanh(y * 1.15) / 1.15 * (0.90 / max(0.90, np.max(np.abs(y))))
    return y


def envelope_30hz(x, sr=SR, rate=ENV_RATE):
    hop = sr // rate
    n = int(np.ceil(len(x) / hop))
    vals = []
    for i in range(n):
        seg = x[i * hop:(i + 1) * hop]
        if len(seg) == 0:
            vals.append(0.0)
        else:
            vals.append(float(np.sqrt(np.mean(seg ** 2))))
    v = np.array(vals)
    # smooth 3-tap
    if len(v) >= 3:
        v = np.convolve(v, np.array([0.2, 0.6, 0.2]), mode="same")
    ref = np.percentile(v, 93) + 1e-9
    v = np.clip((v / ref - 0.07) / 0.93, 0, 1) ** 0.68
    return [round(float(a), 3) for a in v]


def visemes_for_word(word):
    letters = re.sub(r"[^a-z]", "", word.lower())
    if not letters:
        return []
    seq = []
    for i, ch in enumerate(letters):
        v = VOWELS.get(ch)
        if v is None:
            continue
        # bilabial closure only matters at edges; inside a word it is brief
        if v == "M" and 0 < i < len(letters) - 1:
            v = "M"
        if seq and seq[-1][0] == v:
            seq[-1][1] += 1.0
        else:
            seq.append([v, 1.0])
    # If all consonants (rare), use a closed shape
    if not seq:
        seq = [["M", 1.0]]
    # limit to 6 segments, merge adjacent
    if len(seq) > 6:
        step = len(seq) / 6
        merged = []
        for k in range(6):
            a = int(round(k * step))
            b = int(round((k + 1) * step))
            chunk = seq[a:b] or [seq[min(a, len(seq) - 1)]]
            # strongest weight
            best = max(chunk, key=lambda s: s[1])[0]
            if merged and merged[-1][0] == best:
                merged[-1][1] += 1
            else:
                merged.append([best, 1])
        seq = merged
    total = sum(w for _, w in seq)
    out = []
    pos = 0.0
    for shape, w in seq:
        frac = w / total
        out.append([shape, round(pos, 3), round(pos + frac, 3)])
        pos += frac
    return out


def align_words(text, speech_dur, prof, workdir, cache):
    """Approximate word + viseme timing by synthesizing each word separately
    with the same Flite voice and distributing the measured speech span."""
    tokens = []
    for m in re.finditer(r"[A-Za-z0-9']+", text):
        start, end = m.span()
        follow = text[end:]
        nxt = re.search(r"[A-Za-z0-9']+", follow)
        between = follow[: nxt.start()] if nxt else follow
        pause = 0.0
        if "..." in between or "…" in between or between.count(".") >= 3:
            pause = 0.34
        elif "," in between:
            pause = 0.14
        elif ";" in between or ":" in between or "—" in between or "-" in between:
            pause = 0.17
        elif "?" in between or "!" in between or "." in between:
            pause = 0.24
        tokens.append((m.group(0), pause))
    if not tokens:
        return []
    weights = []
    voice = prof["voice"]
    tempo = prof.get("tempo", 1.0)
    for word, pause in tokens:
        key = (word.lower(), voice)
        if key not in cache:
            vd = "0.35"
            try:
                os.makedirs(os.path.join(workdir, "words"), exist_ok=True)
                raw = synth_flite(word, voice, os.path.join(workdir, "words"), tag="w")
                vd = active_duration(raw)
            except Exception:
                vd = 0.26 + 0.035 * len(word)
            cache[key] = vd
        wdur = cache[key] / max(tempo, 0.3)
        weights.append(wdur + pause * 0.85)
    total = sum(weights)
    scale = speech_dur / total
    t = 0.0
    out = []
    for (word, pause), w in zip(tokens, weights):
        wd = w * scale
        # if a pause is present, the next word starts after it -> model as end trim
        pause_scaled = (pause * 0.85) * scale
        s = t
        e = t + wd - pause_scaled
        if e <= s:
            e = s + max(wd * 0.3, 0.04)
        out.append({
            "w": word,
            "start": round(s, 3),
            "end": round(min(e, speech_dur), 3),
            "vis": visemes_for_word(word),
        })
        t += wd
    return out


def build(base_path, out_dir, limit=None):
    t0 = time.time()
    tl = json.load(open(base_path))
    cast = tl["cast"]
    voice_dir = os.path.join(out_dir, "audio", "voice")
    os.makedirs(voice_dir, exist_ok=True)
    manifest = {"generatedBy": "flite via ffmpeg + per-character DSP (src/audio/build_voice.py)",
                "cues": {}, "cast": {k: {kk: vv for kk, vv in v.items() if kk != "voice"} for k, v in cast.items()}}
    word_cache = {}
    clips = []
    with tempfile.TemporaryDirectory(prefix="lumen_voice_") as tmp:
        for cue in tl["cues"]:
            if limit and cue["id"] not in limit:
                continue
            prof = cast[cue["speaker"]]
            if prof.get("silent"):
                print(f"skip silent cue {cue['id']}")
                continue
            raw = synth_flite(cue["text"], prof["voice"], tmp, tag=cue["id"])
            x = process_line(raw, prof, tmp)
            y = trim_and_normalize(x)
            rel = f"audio/voice/{cue['id']}.wav"
            write_wav(os.path.join(out_dir, rel), y)
            dur = len(y) / SR
            env = envelope_30hz(y)
            # speech span: first/last non-trivial envelope value
            arr = np.array(env)
            idx = np.where(arr > 0.12)[0]
            sp0 = float(idx[0] / ENV_RATE) if len(idx) else 0.0
            sp1 = float((idx[-1] + 1) / ENV_RATE) if len(idx) else dur
            words = align_words(cue["text"], dur, prof, tmp, word_cache)
            peak = float(np.max(np.abs(y)))
            rms = float(np.sqrt(np.mean(y ** 2)))
            manifest["cues"][cue["id"]] = {
                "file": rel,
                "duration": round(dur, 4),
                "speechStart": round(sp0, 3),
                "speechEnd": round(min(sp1, dur), 3),
                "peak": round(peak, 4),
                "rms": round(rms, 4),
                "envelope": env,
                "envRate": ENV_RATE,
                "words": words,
            }
            clips.append((cue, dur))
            print(f"{cue['id']:>5s} {cue['speaker']:>8s} {dur:5.2f}s  words={len(words):2d}  \"{cue['text'][:56]}\"")
    os.makedirs(out_dir, exist_ok=True)
    json.dump(manifest, open(os.path.join(out_dir, "audio", "voice_manifest.json"), "w"), indent=1)
    total_speech = sum(d for _, d in clips)
    print(f"built {len(clips)} cues, {total_speech:.1f}s of speech in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("timeline")
    ap.add_argument("out_dir")
    ap.add_argument("--only", nargs="*", default=None)
    a = ap.parse_args()
    build(a.timeline, a.out_dir, set(a.only) if a.only else None)
