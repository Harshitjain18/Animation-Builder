#!/usr/bin/env python3
"""ASR worker for the voice bake-off. Runs inside the faster-whisper runtime
(`.tools/py310/bin/python`, where faster-whisper 1.2.1 + onnxruntime are installed).

usage: voice_bakeoff_asr.py request.json response.json

request : {"model": "base.en", "downloadRoot": "...", "cpuThreads": 6,
           "items": [{"id": "...", "file": "/abs/path.wav"}, ...]}
response: {"model": ..., "load_seconds": ..., "items": {id: {text, duration,
           transcribe_seconds, rtf, avg_logprob, no_speech_prob, segments}}}

The model is loaded once (offline: HF_HUB_OFFLINE=1, cached under
`<repo>/.tools/voices/whisper`) and every file is transcribed greedily-decoded with
beam_size=5, language='en', vad_filter=False so that silences/reverb tails are not
silently trimmed and WER reflects the actual stem.
"""
import json
import os
import sys
import time


def main():
    os.environ.setdefault('HF_HUB_OFFLINE', '1')
    req_path, out_path = sys.argv[1], sys.argv[2]
    req = json.load(open(req_path, encoding='utf-8'))
    from faster_whisper import WhisperModel

    t0 = time.time()
    model = WhisperModel(
        req.get('model', 'base.en'),
        device=req.get('device', 'cpu'),
        compute_type=req.get('computeType', 'int8'),
        download_root=req['downloadRoot'],
        cpu_threads=int(req.get('cpuThreads', 6)),
    )
    load_s = time.time() - t0
    items = {}
    for it in req['items']:
        ts = time.time()
        segments, info = model.transcribe(
            it['file'], beam_size=int(req.get('beamSize', 5)), language=req.get('language', 'en'),
            vad_filter=False,
        )
        segs = list(segments)
        elapsed = time.time() - ts
        dur = float(info.duration) if info is not None else None
        text = ' '.join(s.text.strip() for s in segs).strip()
        items[it['id']] = {
            'text': text,
            'duration': round(dur, 3) if dur is not None else None,
            'transcribe_seconds': round(elapsed, 3),
            'rtf': round(elapsed / dur, 4) if dur else None,
            'avg_logprob': round(float(sum(s.avg_logprob for s in segs) / max(1, len(segs))), 4),
            'no_speech_prob': round(float(max((s.no_speech_prob for s in segs), default=0.0)), 4),
            'segments': [
                {'start': round(float(s.start), 2), 'end': round(float(s.end), 2), 'text': s.text.strip()}
                for s in segs
            ],
        }
    json.dump({'model': req.get('model', 'base.en'), 'load_seconds': round(load_s, 2), 'items': items},
              open(out_path, 'w', encoding='utf-8'), indent=1)


if __name__ == '__main__':
    main()
