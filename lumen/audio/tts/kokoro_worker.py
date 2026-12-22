#!/usr/bin/env python3
"""Subprocess worker that runs inside the kokoro-onnx runtime (Python 3.10).
usage: kokoro_worker.py --model M --voices V --voice af_heart[:0.6,am_michael:0.4] --lang en-us --speed 1.0 --text-file T --out O
"""
import argparse
import sys
import wave

import numpy as np


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True)
    ap.add_argument('--voices', required=True)
    ap.add_argument('--voice', required=True)
    ap.add_argument('--lang', default='en-us')
    ap.add_argument('--speed', type=float, default=1.0)
    ap.add_argument('--text-file', required=True)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    # Silence phonemizer/espeak logs on stdout
    from kokoro_onnx import Kokoro
    k = Kokoro(a.model, a.voices)
    text = open(a.text_file, encoding='utf-8').read().strip()
    parts = [p.strip() for p in a.voice.split(',') if p.strip()]
    if len(parts) == 1 and ':' not in parts[0]:
        voice = parts[0]
    else:
        style = None
        total = 0.0
        for p in parts:
            name, _, w = p.partition(':')
            w = float(w) if w else 1.0
            s = k.get_voice_style(name.strip())
            style = s * w if style is None else style + s * w
            total += w
        if total <= 0:
            raise SystemExit('empty voice blend')
        voice = style / total
    samples, sr = k.create(text, voice=voice, speed=a.speed, lang=a.lang)
    if sr != 24000:
        pass
    pcm = (np.clip(np.asarray(samples), -1.0, 1.0) * 32767.0).astype('<i2')
    with wave.open(a.out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sr))
        w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(f'kokoro_worker error: {type(e).__name__}: {e}', file=sys.stderr)
        sys.exit(1)
