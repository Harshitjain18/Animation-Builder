#!/usr/bin/env python3
"""Generic voice builder (Lumen v2).

For every dialogue cue in a compiled timeline:
  1. synthesize the line with the cast member's TTS provider (flite | piper | kokoro | plugin),
  2. apply a declarative character chain (rubberband pitch/tempo, ffmpeg EQ/compressor,
     optional registered DSP such as `robotize`),
  3. trim, level and measure a 30 Hz amplitude envelope,
  4. estimate word + viseme timings (Flite per-word synthesis, or a syllable heuristic for
     neural providers; see docs/SYSTEM_PLAN.md for the accuracy limits),
  5. write `audio/voice/<cue>.wav`, `audio/voice_manifest.json` and `audio/voice_meta.json`.

Run as a module: python3 -m lumen.audio.voice --timeline T --out DIR --config C [--force]
"""
import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import time

import numpy as np
from scipy.signal import butter, sosfiltfilt

HERE = os.path.dirname(os.path.abspath(__file__))
DSP_DIR = os.path.join(HERE, 'dsp')
if DSP_DIR not in sys.path:
    sys.path.insert(0, DSP_DIR)

from .tts import (VoiceError, normalize_voice_spec, get_provider, runtime_ctx,  # noqa: E402
                  read_wav, write_wav16, run, to_pcm16_mono, SR)

ENV_RATE = 30
VOWELS = {
    "a": "A", "e": "E", "i": "E", "y": "E", "o": "O", "u": "U",
    "m": "M", "b": "M", "p": "M", "f": "F", "v": "F",
}

# ------------------------------------------------------------------ built-in chains
# A chain is pure data: pitch/tempo (rubberband), ffmpeg filter strings, DSP module names.
# Cast entries can use a built-in name, a project-defined name (audio.voice.chains), or an
# inline object with the same keys. Top-level cast pitch/tempo override the preset values.
BUILTIN_CHAINS = {
    'narrator': {
        'pitch': 0.91, 'tempo': 0.95, 'formant': 'preserved',
        'filters': [
            'highpass=f=55',
            'equalizer=f=130:t=q:w=0.9:g=2.2',
            'equalizer=f=420:t=q:w=1.1:g=-1.4',
            'equalizer=f=3000:t=q:w=1.2:g=1.2',
            'acompressor=threshold=0.11:ratio=3:attack=12:release=140:makeup=1.6',
        ],
        'dsp': [],
    },
    'mira': {
        'pitch': 1.10, 'tempo': 1.04, 'formant': 'shifted',
        'filters': [
            'highpass=f=130',
            'equalizer=f=300:t=q:w=1.1:g=1.8',
            'equalizer=f=4300:t=q:w=1.2:g=1.6',
            'acompressor=threshold=0.11:ratio=2.5:attack=8:release=120:makeup=1.4',
        ],
        'dsp': [],
    },
    'pip': {
        'pitch': 1.20, 'tempo': 1.09, 'formant': 'shifted',
        'filters': [
            'highpass=f=170',
            'equalizer=f=1800:t=q:w=1.0:g=1.5',
            'acompressor=threshold=0.11:ratio=3:attack=6:release=100:makeup=1.5',
        ],
        'dsp': ['robotize'],
    },
}

# Mixer-side casting presets (voice stem: highpass, shelves, gain, reverb IR)
VOICE_MIX_PRESETS = {
    'narrator': {
        'highpass': [75, 2], 'shelfHi': [3400, 1.5], 'shelfLo': [180, 1.5], 'gain': 1.0,
        'reverb': {'wet': 0.26, 'dur': 2.6, 'decay': 0.62, 'predelay': 0.03, 'damp': 3200, 'seed': 301, 'width': 0.9},
    },
    'mira': {
        'highpass': [95, 2], 'shelfHi': [3800, 2.0], 'shelfLo': None, 'gain': 1.05,
        'reverb': {'wet': 0.08, 'dur': 1.3, 'decay': 0.28, 'predelay': 0.018, 'damp': 4200, 'seed': 302, 'width': 0.85},
    },
    'pip': {
        'highpass': [150, 2], 'shelfHi': [4200, 2.0], 'shelfLo': [220, -1.5], 'gain': 1.0,
        'reverb': {'wet': 0.12, 'dur': 1.4, 'decay': 0.3, 'predelay': 0.012, 'damp': 5000, 'seed': 303, 'width': 0.7},
    },
}
DEFAULT_VOICE_MIX = dict(VOICE_MIX_PRESETS['mira'], reverb=dict(VOICE_MIX_PRESETS['mira']['reverb'], wet=0.08))

# ------------------------------------------------------------------ DSP registry
def robotize(x, sr=SR):
    """Metallic robot colour: comb resonances, shallow ring-mod, band-limit, 12-bit quantise."""
    t = np.arange(len(x)) / sr
    y = x.copy()
    for d_ms, a in [(2.6, 0.26), (5.2, 0.15), (8.1, 0.08)]:
        d = int(sr * d_ms / 1000)
        y[d:] += a * x[:-d]
    y *= (1 - 0.17) + 0.17 * np.sin(2 * np.pi * 61.0 * t)
    sos = butter(2, [190, 7200], btype="bandpass", fs=sr, output="sos")
    y = sosfiltfilt(sos, y)
    env = np.maximum(moving_rms(x, int(sr * 0.02)), 0.0)
    bell = np.sin(2 * np.pi * 932.0 * t) * 0.035 * env / (env.max() + 1e-9)
    y = y + bell
    y = np.tanh(y * 1.5) / np.tanh(1.5)
    y = np.round(y * 2048.0) / 2048.0
    return y


DSP = {'robotize': robotize}


# ------------------------------------------------------------------ signal helpers
def moving_rms(x, win):
    win = max(1, int(win))
    p = np.convolve(x * x, np.ones(win) / win, mode="same")
    return np.sqrt(np.maximum(p, 0.0))


def trim_and_normalize(x, sr=SR):
    env = moving_rms(x, int(sr * 0.014))
    thr = max(0.006, env.max() * 0.035)
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return x
    pre = int(sr * 0.035)
    post = int(sr * 0.09)
    a = max(0, idx[0] - pre)
    b = min(len(x), idx[-1] + post)
    y = x[a:b].copy()
    n = int(sr * 0.006)
    y[:n] *= np.linspace(0, 1, n)
    y[-n:] *= np.linspace(1, 0, n)
    speech = y[int(sr * 0.03): max(int(sr * 0.03) + 1, len(y) - int(sr * 0.09))]
    rms = float(np.sqrt(np.mean(speech ** 2))) + 1e-9
    peak = float(np.max(np.abs(y))) + 1e-9
    target_rms = 0.115
    gain = min(target_rms / rms, 0.90 / peak)
    y *= gain
    y = np.tanh(y * 1.15) / 1.15 * (0.90 / max(0.90, np.max(np.abs(y))))
    return y


def envelope_30hz(x, sr=SR, rate=ENV_RATE):
    hop = sr // rate
    n = int(np.ceil(len(x) / hop))
    vals = []
    for i in range(n):
        seg = x[i * hop:(i + 1) * hop]
        vals.append(0.0 if len(seg) == 0 else float(np.sqrt(np.mean(seg ** 2))))
    v = np.array(vals)
    if len(v) >= 3:
        v = np.convolve(v, np.array([0.2, 0.6, 0.2]), mode="same")
    ref = np.percentile(v, 93) + 1e-9
    v = np.clip((v / ref - 0.07) / 0.93, 0, 1) ** 0.68
    return [round(float(a), 3) for a in v]


def active_duration(raw_path):
    x, sr = read_wav(raw_path)
    env = moving_rms(x, int(sr * 0.012))
    thr = max(0.008, env.max() * 0.03)
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return len(x) / sr
    return float((idx[-1] - idx[0]) / sr)


# ------------------------------------------------------------------ visemes / word timing
def visemes_for_word(word):
    letters = re.sub(r"[^a-z]", "", word.lower())
    if not letters:
        return []
    seq = []
    for ch in letters:
        v = VOWELS.get(ch)
        if v is None:
            continue
        if seq and seq[-1][0] == v:
            seq[-1][1] += 1.0
        else:
            seq.append([v, 1.0])
    if not seq:
        seq = [["M", 1.0]]
    if len(seq) > 6:
        step = len(seq) / 6
        merged = []
        for k in range(6):
            a = int(round(k * step))
            b = int(round((k + 1) * step))
            chunk = seq[a:b] or [seq[min(a, len(seq) - 1)]]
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


def _tokens(text):
    """Tokenize into (word, pause_after) using the same punctuation heuristics as v1."""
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
        elif "." in between or "?" in between or "!" in between:
            pause = 0.24
        tokens.append((m.group(0), pause))
    return tokens


def align_words_synth(text, total_dur, spec, provider, tempo, ctx, workdir, cache, work_cfg):
    """v1 Flite alignment: synthesize every unique word separately and scale to the cue."""
    tokens = _tokens(text)
    weights = []
    for word, pause in tokens:
        key = (word.lower(), json.dumps(spec, sort_keys=True))
        if key not in cache:
            wav = os.path.join(workdir, 'word.wav')
            provider.synthesize(word, spec, wav, ctx=ctx, workdir=workdir, tag='word')
            cache[key] = active_duration(wav)
        wdur = cache[key] / max(tempo, 0.3)
        weights.append(wdur + pause * 0.85)
    total = sum(weights)
    scale = total_dur / total if total > 0 else 0
    t = 0.0
    out = []
    for (word, pause), w in zip(tokens, weights):
        wd = w * scale
        pause_scaled = (pause * 0.85) * scale
        s = t
        e = t + wd - pause_scaled
        if e <= s:
            e = s + max(wd * 0.3, 0.04)
        out.append({"w": word, "start": round(s, 3), "end": round(min(e, total_dur), 3), "vis": visemes_for_word(word)})
        t += wd
    return out


def align_words_heuristic(text, total_dur, speech_start, speech_end):
    """Provider-agnostic word timing from syllable counts, fitted to the speech span.
    Not a forced alignment: punctuation pauses are heuristic and word boundaries are
    approximate (documented in docs/SYSTEM_PLAN.md and docs/RESEARCH.md L8)."""
    tokens = _tokens(text)
    if not tokens:
        return []
    sp0 = max(0.0, float(speech_start))
    sp1 = min(float(total_dur), max(sp0 + 0.05, float(speech_end)))
    weights = []
    for word, pause in tokens:
        syl = max(1, len(re.findall(r"[aeiouy]+", word.lower())))
        weights.append(syl + 0.4 + pause * 2.2)
    total = sum(weights)
    span = sp1 - sp0
    scale = span / total if total > 0 else 0
    t = sp0
    out = []
    for (word, pause), w in zip(tokens, weights):
        wd = w * scale
        s = t
        e = min(sp1, t + wd - (pause * 2.2) * scale)
        if e <= s:
            e = min(sp1, s + max(wd * 0.3, 0.04))
        out.append({"w": word, "start": round(s, 3), "end": round(e, 3), "vis": visemes_for_word(word)})
        t += wd
    return out


# ------------------------------------------------------------------ chain resolution / processing
def resolve_chain(prof, voice_cfg=None):
    """Return a chain dict {pitch, tempo, formant, filters, dsp} or None."""
    voice_cfg = voice_cfg or {}
    custom = voice_cfg.get('chains') or {}
    chain = prof.get('chain')
    if chain is None:
        return None
    if isinstance(chain, str):
        preset = custom.get(chain) or BUILTIN_CHAINS.get(chain)
        if preset is None:
            raise VoiceError(f"unknown voice chain '{chain}' (built-in: {', '.join(BUILTIN_CHAINS)}; or define audio.voice.chains.{chain})")
        out = dict(preset)
    elif isinstance(chain, dict):
        out = dict(chain)
    else:
        raise VoiceError(f'invalid chain in cast entry: {chain!r}')
    if 'pitch' in prof:
        out['pitch'] = prof['pitch']
    if 'tempo' in prof:
        out['tempo'] = prof['tempo']
    return out


def process_line(raw_path, prof, chain, workdir):
    """Apply a character chain to a raw provider WAV. Returns mono float array at 48 kHz."""
    if chain is None:
        x, sr = read_wav(raw_path)
        if sr != SR:
            fixed = os.path.join(workdir, 'proc_resampled.wav')
            to_pcm16_mono(raw_path, fixed, SR)
            x, sr = read_wav(fixed)
        return x
    pitch = chain.get('pitch', 1.0)
    tempo = chain.get('tempo', 1.0)
    formant = chain.get('formant', 'preserved' if chain.get('preserveFormants') else 'shifted')
    filters = []
    if pitch != 1.0 or tempo != 1.0 or chain.get('rubberband', True):
        filters.append(f"rubberband=pitch={pitch}:tempo={tempo}:formant={formant}:pitchq=quality")
    filters += list(chain.get('filters') or [])
    out = os.path.join(workdir, 'proc.wav')
    if filters:
        run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', raw_path, '-af', ','.join(filters),
             '-ar', str(SR), '-ac', '1', '-c:a', 'pcm_s16le', out])
    else:
        to_pcm16_mono(raw_path, out, SR)
    x, sr = read_wav(out)
    assert sr == SR
    for name in chain.get('dsp') or []:
        if name not in DSP:
            raise VoiceError(f"unknown DSP module '{name}' (registered: {', '.join(DSP)})")
        x = DSP[name](x, SR)
    return x


def resolve_voice_mix(prof, voice_cfg=None):
    """Mixer-side casting preset + per-cast overrides -> {highpass, shelfHi, shelfLo, gain, reverb}."""
    presets = VOICE_MIX_PRESETS
    if voice_cfg and voice_cfg.get('mixPresets'):
        presets = {**VOICE_MIX_PRESETS, **voice_cfg['mixPresets']}
    chain = prof.get('chain')
    base = presets.get(chain if isinstance(chain, str) else None, DEFAULT_VOICE_MIX)
    mix = {k: (dict(v) if isinstance(v, dict) else (list(v) if isinstance(v, list) else v)) for k, v in base.items()}
    rev = mix['reverb']
    if 'reverb' in prof and isinstance(prof['reverb'], (int, float)):
        rev['wet'] = float(prof['reverb'])
    if isinstance(prof.get('reverb'), dict):
        rev.update(prof['reverb'])
    if isinstance(prof.get('mix'), dict):
        for k, v in prof['mix'].items():
            if k == 'reverb' and isinstance(v, dict):
                rev.update(v)
            else:
                mix[k] = v
    return mix


# ------------------------------------------------------------------ builder
def cache_key_for(cue, spec, chain, prof):
    payload = {
        'v': 2, 'text': cue['text'], 'voice': spec,
        'chain': chain, 'tempo': (chain or {}).get('tempo', 1.0),
        'trim': 'v1',
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


def build(timeline, out_dir, cfg, only=None, force=False):
    t0 = time.time()
    slug = timeline.get('meta', {}).get('slug', 'film')
    audio_cfg = cfg.get('audio', cfg)
    voice_cfg = audio_cfg.get('voice', {})
    ctx = runtime_ctx({**cfg.get('tts', {}), **voice_cfg.get('runtime', {})})
    cast = timeline['cast']
    voice_dir = os.path.join(out_dir, 'audio', 'voice')
    os.makedirs(voice_dir, exist_ok=True)
    manifest_path = os.path.join(out_dir, 'audio', 'voice_manifest.json')
    meta_path = os.path.join(out_dir, 'audio', 'voice_meta.json')
    cache_path = os.path.join(out_dir, 'audio', 'voice_cache.json')

    old_manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {'cues': {}}
    cache = json.load(open(cache_path)) if os.path.exists(cache_path) else {}
    manifest = {
        'generatedBy': 'lumen/audio/voice.py (provider registry + chains)',
        'cues': {},
        'cast': {k: {kk: vv for kk, vv in v.items() if kk != 'voice'} for k, v in cast.items()},
    }
    meta = {'generatedBy': 'lumen/audio/voice.py', 'providers': {}, 'cues': {}}
    word_cache = {}
    clips = []
    n_synth = 0
    n_cached = 0
    with tempfile.TemporaryDirectory(prefix='lumen_voice_') as tmp:
        for cue in timeline['cues']:
            if only and cue['id'] not in only:
                prev_entry = old_manifest.get('cues', {}).get(cue['id'])
                if prev_entry is not None:
                    prof = cast.get(cue['speaker'], {})
                    manifest['cues'][cue['id']] = prev_entry
                    meta['cues'][cue['id']] = cache.get(cue['id'], {})
                    meta['providers'][cue['speaker']] = normalize_voice_spec(prof).get('provider', 'flite')
                    clips.append((cue, prev_entry['duration']))
                continue
            prof = cast.get(cue['speaker'], {})
            if prof.get('silent'):
                print(f"skip silent cue {cue['id']}")
                continue
            spec = normalize_voice_spec(prof)
            provider = get_provider(spec)
            chain = resolve_chain(prof, voice_cfg)
            tempo = (chain or {}).get('tempo', 1.0)
            key = cache_key_for(cue, spec, chain, prof)
            rel = f'audio/voice/{cue["id"]}.wav'
            wav_path = os.path.join(out_dir, rel)
            prev_entry = old_manifest.get('cues', {}).get(cue['id'])
            prev_meta = cache.get(cue['id'], {})
            reused = (not force) and os.path.exists(wav_path) and prev_meta.get('key') == key and prev_entry is not None and (only is None)
            if reused:
                manifest['cues'][cue['id']] = prev_entry
                meta['cues'][cue['id']] = prev_meta
                meta['providers'][cue['speaker']] = spec['provider']
                clips.append((cue, prev_entry['duration']))
                n_cached += 1
                continue
            raw = os.path.join(tmp, f'{cue["id"]}_raw.wav')
            info = provider.synthesize(cue['text'], spec, raw, sr=SR, ctx=ctx, workdir=tmp, tag=cue['id'])
            x = process_line(raw, prof, chain, tmp)
            y = trim_and_normalize(x)
            write_wav16(wav_path, y, SR)
            dur = len(y) / SR
            env = envelope_30hz(y)
            arr = np.array(env)
            idx = np.where(arr > 0.12)[0]
            sp0 = float(idx[0] / ENV_RATE) if len(idx) else 0.0
            sp1 = float((idx[-1] + 1) / ENV_RATE) if len(idx) else dur
            align = voice_cfg.get('alignment', 'auto')
            if align == 'auto':
                use_synth = bool(getattr(provider, 'word_alignment', False))
            elif align == 'synthesize-words':
                use_synth = True
            elif align == 'heuristic':
                use_synth = False
            else:
                raise VoiceError(f"unknown alignment strategy '{align}'")
            if use_synth:
                words = align_words_synth(cue['text'], dur, spec, provider, tempo, ctx, tmp, word_cache, voice_cfg)
            else:
                words = align_words_heuristic(cue['text'], dur, sp0, sp1)
            manifest['cues'][cue['id']] = {
                'file': rel,
                'duration': round(dur, 4),
                'speechStart': round(sp0, 3),
                'speechEnd': round(min(sp1, dur), 3),
                'peak': round(float(np.max(np.abs(y))), 4),
                'rms': round(float(np.sqrt(np.mean(y ** 2))), 4),
                'envelope': env,
                'envRate': ENV_RATE,
                'words': words,
            }
            meta['cues'][cue['id']] = {
                'key': key, 'provider': spec['provider'], 'providerVersion': getattr(provider, 'VERSION', ''),
                'spec': spec, 'alignment': 'synthesize-words' if use_synth else 'heuristic',
                'synth_seconds': info.get('synth_seconds'),
            }
            cache[cue['id']] = meta['cues'][cue['id']]
            meta['providers'][cue['speaker']] = spec['provider']
            clips.append((cue, dur))
            n_synth += 1
            print(f"{cue['id']:>5s} {cue['speaker']:>8s} [{spec['provider']:>6s}] {dur:5.2f}s  words={len(words):2d}  \"{cue['text'][:52]}\"")
    # drop cache entries for cues that no longer exist / were re-synthesised
    for cid in list(cache):
        if cid not in manifest['cues'] and only is None:
            cache.pop(cid, None)
    for cid in list(manifest['cues']):
        cache[cid] = meta['cues'].get(cid, cache.get(cid, {}))
    if only is None:
        for cid in list(old_manifest.get('cues', {})):
            if cid not in manifest['cues'] and not cast.get(next((c['speaker'] for c in timeline['cues'] if c['id'] == cid), ''), {}).get('silent'):
                pass
    json.dump(manifest, open(manifest_path, 'w'), indent=1)
    json.dump(meta, open(meta_path, 'w'), indent=1)
    json.dump(cache, open(cache_path, 'w'), indent=1)
    total_speech = sum(d for _, d in clips)
    summary = {
        'cues': len(clips), 'speech_seconds': round(total_speech, 2), 'synthesized': n_synth, 'reused': n_cached,
        'providers': meta['providers'], 'build_seconds': round(time.time() - t0, 1),
    }
    print(f"[voice] {len(clips)} cues, {total_speech:.1f}s speech, {n_synth} synthesized + {n_cached} reused in {time.time() - t0:.1f}s")
    return summary


def main(argv=None):
    ap = argparse.ArgumentParser(description='Lumen voice builder')
    ap.add_argument('--timeline', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--config', required=True, help='JSON config (audio block + tts runtime paths)')
    ap.add_argument('--only', nargs='*', default=None)
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args(argv)
    timeline = json.load(open(a.timeline))
    cfg = json.load(open(a.config))
    build(timeline, a.out, cfg, set(a.only) if a.only else None, force=a.force)


if __name__ == '__main__':
    main()
