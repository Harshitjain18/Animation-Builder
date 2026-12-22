"""Piper TTS provider (local ONNX VITS, 189 voices across 63 languages).

Runs in the isolated `piper-tts` runtime (Python 3.14 venv by default). Voice models are
downloaded on demand into `<toolsDir>/voices/piper/` from the `rhasspy/piper-voices` HF repo.
Note: with the default stochastic noise scales Piper is not byte-deterministic across runs
(fixed by the voice-content cache); set lengthScale/noiseScale/noiseWScale to pin a take.
"""
import os
import time

from .common import SR, VoiceError, run, to_pcm16_mono

CATALOG_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/voices.json'


class PiperProvider:
    name = 'piper'
    VERSION = 'piper-tts-1.9'
    word_alignment = False

    def model_path(self, ctx, voice):
        return os.path.join(ctx['piperDir'], f'{voice}.onnx')

    def ensure_voice(self, ctx, voice):
        model = self.model_path(ctx, voice)
        if os.path.exists(model) and os.path.exists(model + '.json'):
            return model
        if not ctx.get('allowDownload', True):
            raise VoiceError(f'Piper voice "{voice}" is not installed at {model}. Run: lumen voices pull piper:{voice}')
        os.makedirs(ctx['piperDir'], exist_ok=True)
        run([ctx['piperPython'], '-m', 'piper.download_voices', '--download-dir', ctx['piperDir'], voice], timeout=900)
        if not os.path.exists(model):
            raise VoiceError(f'Piper voice "{voice}" not found after download (unknown voice name?)')
        return model

    def voices(self, ctx=None):
        return []

    def synthesize(self, text, spec, out_path, sr=SR, ctx=None, workdir=None, tag='cue'):
        ctx = ctx or {}
        voice = spec.get('voice') or spec.get('id')
        if not voice:
            raise VoiceError('piper voice spec needs "voice"')
        model = self.ensure_voice(ctx, voice)
        workdir = workdir or os.path.dirname(os.path.abspath(out_path))
        os.makedirs(workdir, exist_ok=True)
        wav22 = os.path.join(workdir, f'{tag}_piper.wav')
        cmd = [ctx['piperPython'], '-m', 'piper', '-m', model, '-f', wav22,
               '--length-scale', str(spec.get('lengthScale', 1.0)),
               '--noise-scale', str(spec.get('noiseScale', 0.667)),
               '--noise-w-scale', str(spec.get('noiseWScale', 0.8)),
               '--sentence-silence', str(spec.get('sentenceSilence', 0.2))]
        if spec.get('speaker') is not None:
            cmd += ['-s', str(spec['speaker'])]
        t0 = time.time()
        run(cmd, stdin_text=text)
        to_pcm16_mono(wav22, out_path, sr)
        return {'synth_seconds': round(time.time() - t0, 3), 'sample_rate': sr, 'engine_rate': 22050}

    def pull(self, ctx, voice):
        """Download a voice model + config."""
        return self.ensure_voice(ctx, voice)
