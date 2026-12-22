"""TTS provider registry. Every provider exposes the same tiny contract:

    name, VERSION, word_alignment
    synthesize(text, spec, out_path, sr=48000, ctx=..., workdir=..., tag=...) -> dict
    voices(ctx) -> list[dict]         # catalog entries
    pull(ctx, voice) -> path          # optional model fetch

New providers (cloud, cloning, local engines) are added by registering an object with
this shape in PROVIDERS; the voice pipeline never imports a specific engine.
"""
from .common import VoiceError, run, read_wav, write_wav16, to_pcm16_mono, runtime_ctx, SR, REPO_ROOT
from .flite import FliteProvider
from .piper import PiperProvider
from .kokoro import KokoroProvider

PROVIDERS = {p.name: p for p in (FliteProvider(), PiperProvider(), KokoroProvider())}


def normalize_voice_spec(prof):
    """Turn a cast entry's `voice` field into a canonical provider spec dict.

    Accepted forms:
      voice: 'slt'                                                  -> flite
      voice: { provider: 'piper', voice: 'en_US-lessac-high', ... } -> as given
      provider: 'kokoro', voice: 'af_heart'                         -> top-level shorthand
    """
    v = prof.get('voice')
    if isinstance(v, dict):
        spec = dict(v)
        if 'provider' not in spec:
            spec['provider'] = 'flite'
        return spec
    prov = prof.get('provider') or 'flite'
    spec = {'provider': prov, 'voice': v}
    for k in ('speed', 'lengthScale', 'noiseScale', 'noiseWScale', 'speaker', 'lang', 'sentenceSilence'):
        if k in prof:
            spec[k] = prof[k]
    return spec


def get_provider(spec):
    name = spec.get('provider', 'flite')
    if name not in PROVIDERS:
        raise VoiceError(f"unknown TTS provider '{name}' (available: {', '.join(sorted(PROVIDERS))})")
    return PROVIDERS[name]


def catalog(provider_name=None, ctx=None):
    ctx = runtime_ctx(ctx)
    out = {}
    for name, prov in PROVIDERS.items():
        if provider_name and name != provider_name:
            continue
        if name == 'flite':
            out[name] = prov.voices()
        elif name == 'kokoro':
            out[name] = prov.voices(ctx)
        elif name == 'piper':
            out[name] = _piper_catalog(ctx)
    return out


def _piper_catalog(ctx):
    """Read the cached Piper voices.json (download once, ~189 voices / 63 languages)."""
    import json
    import os
    from .piper import CATALOG_URL
    path = os.path.join(ctx['piperDir'], 'voices.json')
    if not os.path.exists(path):
        os.makedirs(ctx['piperDir'], exist_ok=True)
        try:
            run(['curl', '-sL', '-o', path, CATALOG_URL], timeout=120)
        except Exception:
            return []
    try:
        data = json.load(open(path))
    except Exception:
        return []
    rows = []
    for key, v in data.items():
        lang = v.get('language', {})
        rows.append({
            'id': key, 'language': lang.get('code', ''), 'family': lang.get('family', ''),
            'quality': v.get('quality', ''), 'speakers': v.get('num_speakers', 1),
            'installed': os.path.exists(os.path.join(ctx['piperDir'], key + '.onnx')),
            'license': 'see MODEL_CARD (varies by dataset)',
        })
    return rows
