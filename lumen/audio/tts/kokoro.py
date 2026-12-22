"""Kokoro-82M TTS provider (Apache-2.0, 54 voices, 8 languages, voice blending).

Runs in the isolated `kokoro-onnx` runtime (Python 3.10 venv by default; kokoro-onnx
requires Python < 3.14). Models are fetched on demand into `<toolsDir>/voices/kokoro/`.
Voice spec: `voice: "af_heart"` or a blend `voice: "af_heart:0.6,am_michael:0.4"`.
Synthesis is stochastic per call (no seed exposed) — the voice-content cache pins takes.
"""
import json
import os
import time

from .common import SR, VoiceError, run, to_pcm16_mono

MODEL_URL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx'
VOICES_URL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin'

# Kokoro v1.0 voice prefixes: language + gender (a=US female, b=British, etc.)
VOICES = [
    # American English (20)
    *[{'id': f'af_{n}', 'language': 'en-US', 'gender': 'female'} for n in ['alloy', 'aoede', 'bella', 'heart', 'jessica', 'kore', 'nicole', 'nova', 'river', 'sarah', 'sky']],
    *[{'id': f'am_{n}', 'language': 'en-US', 'gender': 'male'} for n in ['adam', 'echo', 'eric', 'fenrir', 'liam', 'michael', 'onyx', 'puck', 'santa']],
    # British English (8)
    *[{'id': f'bf_{n}', 'language': 'en-GB', 'gender': 'female'} for n in ['alice', 'emma', 'isabella', 'lily']],
    *[{'id': f'bm_{n}', 'language': 'en-GB', 'gender': 'male'} for n in ['daniel', 'fable', 'george', 'lewis']],
    # Spanish (3), French (1), Hindi (4), Italian (2), Japanese (5), Portuguese (3), Chinese (8) = 54 total
    *[{'id': f'ef_{n}', 'language': 'es', 'gender': 'female'} for n in ['dora']],
    *[{'id': f'em_{n}', 'language': 'es', 'gender': 'male'} for n in ['alex', 'santa']],
    *[{'id': f'ff_{n}', 'language': 'fr', 'gender': 'female'} for n in ['siwis']],
    *[{'id': f'hf_{n}', 'language': 'hi', 'gender': 'female'} for n in ['alpha', 'beta']],
    *[{'id': f'hm_{n}', 'language': 'hi', 'gender': 'male'} for n in ['omega', 'psi']],
    *[{'id': f'if_{n}', 'language': 'it', 'gender': 'female'} for n in ['sara']],
    *[{'id': f'im_{n}', 'language': 'it', 'gender': 'male'} for n in ['nicola']],
    *[{'id': f'jf_{n}', 'language': 'ja', 'gender': 'female'} for n in ['alpha', 'gongitsune', 'nezumi', 'tebukuro']],
    *[{'id': f'jm_{n}', 'language': 'ja', 'gender': 'male'} for n in ['kumo']],
    *[{'id': f'pf_{n}', 'language': 'pt-BR', 'gender': 'female'} for n in ['dora']],
    *[{'id': f'pm_{n}', 'language': 'pt-BR', 'gender': 'male'} for n in ['alex', 'santa']],
    *[{'id': f'zf_{n}', 'language': 'zh', 'gender': 'female'} for n in ['xiaobei', 'xiaoni', 'xiaoxiao', 'xiaoyi']],
    *[{'id': f'zm_{n}', 'language': 'zh', 'gender': 'male'} for n in ['yunjian', 'yunxi', 'yunxia', 'yunyang']],
]


class KokoroProvider:
    name = 'kokoro'
    VERSION = 'kokoro-onnx-0.6.1/kokoro-v1.0'
    word_alignment = False

    def ensure_model(self, ctx):
        os.makedirs(os.path.dirname(ctx['kokoroModel']), exist_ok=True)
        for path, url in [(ctx['kokoroModel'], MODEL_URL), (ctx['kokoroVoices'], VOICES_URL)]:
            if not os.path.exists(path):
                if not ctx.get('allowDownload', True):
                    raise VoiceError(f'Kokoro model file missing: {path}. Run: lumen voices pull kokoro:model')
                run(['curl', '-sL', '-o', path, url], timeout=1800)
        return ctx['kokoroModel'], ctx['kokoroVoices']

    def voices(self, ctx=None):
        return [dict(v, license='Apache-2.0 model') for v in VOICES]

    def synthesize(self, text, spec, out_path, sr=SR, ctx=None, workdir=None, tag='cue'):
        ctx = ctx or {}
        model, voices_bin = self.ensure_model(ctx)
        voice = spec.get('voice')
        if not voice:
            raise VoiceError('kokoro voice spec needs "voice"')
        if isinstance(voice, (list, tuple)):
            voice = ','.join(f'{v[0]}:{v[1]}' if isinstance(v, (list, tuple)) else str(v) for v in voice)
        workdir = workdir or os.path.dirname(os.path.abspath(out_path))
        os.makedirs(workdir, exist_ok=True)
        txt = os.path.join(workdir, f'{tag}_kokoro.txt')
        wav = os.path.join(workdir, f'{tag}_kokoro.wav')
        with open(txt, 'w') as fh:
            fh.write(text)
        worker = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kokoro_worker.py')
        t0 = time.time()
        run([ctx['kokoroPython'], worker, '--model', model, '--voices', voices_bin, '--voice', str(voice),
             '--lang', str(spec.get('lang', 'en-us')), '--speed', str(spec.get('speed', 1.0)),
             '--text-file', txt, '--out', wav], timeout=900)
        to_pcm16_mono(wav, out_path, sr)
        return {'synth_seconds': round(time.time() - t0, 3), 'sample_rate': sr, 'engine_rate': 24000}

    def pull(self, ctx, voice):
        if voice in ('model', 'all', ''):
            return self.ensure_model(ctx)
        # voices are bundled in voices-v1.0.bin; pulling 'model' fetches both
        return self.ensure_model(ctx)
