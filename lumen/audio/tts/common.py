"""Shared helpers for TTS providers (WAV I/O, ffmpeg resampling, runtime paths)."""
import os
import subprocess
import wave

import numpy as np

SR = 48000
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))


class VoiceError(RuntimeError):
    pass


def runtime_ctx(cfg=None):
    """Resolve tool/runtime paths from explicit config, env or repo defaults."""
    cfg = cfg or {}
    tools_dir = cfg.get('toolsDir') or os.environ.get('LUMEN_TOOLS_DIR') or os.path.join(REPO_ROOT, '.tools')
    voices_dir = cfg.get('voicesDir') or os.path.join(tools_dir, 'voices')
    return {
        'toolsDir': tools_dir,
        'voicesDir': voices_dir,
        'piperPython': cfg.get('piperPython') or os.path.join(tools_dir, 'py314', 'bin', 'python'),
        'kokoroPython': cfg.get('kokoroPython') or os.path.join(tools_dir, 'py310', 'bin', 'python'),
        'whisperPython': cfg.get('whisperPython') or os.path.join(tools_dir, 'py310', 'bin', 'python'),
        'piperDir': cfg.get('piperDir') or os.path.join(voices_dir, 'piper'),
        'kokoroModel': cfg.get('kokoroModel') or os.path.join(voices_dir, 'kokoro', 'kokoro-v1.0.onnx'),
        'kokoroVoices': cfg.get('kokoroVoices') or os.path.join(voices_dir, 'kokoro', 'voices-v1.0.bin'),
        'allowDownload': cfg.get('allowDownload', True),
    }


def run(cmd, stdin_text=None, timeout=600):
    p = subprocess.run(cmd, input=stdin_text, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)
    if p.returncode != 0:
        raise VoiceError(f"command failed ({p.returncode}): {' '.join(cmd[:6])}...\n{p.stderr[-800:]}")
    return p


def read_wav(path):
    with wave.open(path, 'rb') as w:
        sr, ch, sw, n = w.getframerate(), w.getnchannels(), w.getsampwidth(), w.getnframes()
        raw = w.readframes(n)
    if sw == 2:
        x = np.frombuffer(raw, dtype='<i2').astype(np.float64) / 32768.0
    elif sw == 4:
        x = np.frombuffer(raw, dtype='<i4').astype(np.float64) / 2147483648.0
    else:
        raise VoiceError(f'unsupported wav sample width {sw} in {path}')
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    return x, sr


def write_wav16(path, x, sr=SR):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    x = np.asarray(x, dtype=np.float64)
    pcm = (np.clip(x, -1.0, 1.0) * 32767.0).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def to_pcm16_mono(src, dst, sr=SR):
    """Resample/convert any audio file to 48 kHz mono 16-bit PCM via ffmpeg."""
    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', src,
         '-ar', str(sr), '-ac', '1', '-c:a', 'pcm_s16le', dst])
    return dst
