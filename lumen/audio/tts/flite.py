"""Flite TTS provider via ffmpeg's built-in `flite` source (zero extra dependencies)."""
import os
import time

from .common import SR, VoiceError, run

VOICES = [
    {'id': 'awb', 'name': 'AWB', 'language': 'en-GB', 'gender': 'male', 'style': 'Scottish male, clear', 'license': 'Flite (BSD-like)'},
    {'id': 'rms', 'name': 'RMS', 'language': 'en-US', 'gender': 'male', 'style': 'US male, calm', 'license': 'Flite (BSD-like)'},
    {'id': 'slt', 'name': 'SLT', 'language': 'en-US', 'gender': 'female', 'style': 'US female, clear', 'license': 'Flite (BSD-like)'},
    {'id': 'kal', 'name': 'Kal', 'language': 'en-US', 'gender': 'male', 'style': 'US male, robotic', 'license': 'Flite (BSD-like)'},
    {'id': 'kal16', 'name': 'Kal16', 'language': 'en-US', 'gender': 'male', 'style': 'US male, 16 kHz', 'license': 'Flite (BSD-like)'},
]


class FliteProvider:
    name = 'flite'
    VERSION = 'ffmpeg-flite'
    word_alignment = True  # cheap enough to synthesize each word for timing

    def voices(self):
        return list(VOICES)

    def synthesize(self, text, spec, out_path, sr=SR, ctx=None, workdir=None, tag='cue'):
        """Synthesize `text` to a 48 kHz mono 16-bit WAV at out_path. Returns metadata."""
        voice = spec.get('voice') or 'slt'
        if not isinstance(voice, str):
            raise VoiceError(f'flite voice must be a string, got {voice!r}')
        workdir = workdir or os.path.dirname(os.path.abspath(out_path))
        os.makedirs(workdir, exist_ok=True)
        txt = os.path.join(workdir, f'{tag}.txt')
        raw = os.path.join(workdir, f'{tag}_raw.wav')
        with open(txt, 'w') as fh:
            fh.write(text)
        t0 = time.time()
        run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i',
             f'flite=textfile={txt}:voice={voice}', '-ar', str(sr), '-ac', '1', '-c:a', 'pcm_s16le', raw])
        os.replace(raw, out_path)
        return {'synth_seconds': round(time.time() - t0, 3), 'sample_rate': sr}

    def synthesize_word(self, word, spec, out_path, workdir, tag='w'):
        return self.synthesize(word, spec, out_path, workdir=workdir, tag=tag)
