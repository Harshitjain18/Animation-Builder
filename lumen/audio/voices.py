#!/usr/bin/env python3
"""Voice catalogue / model manager CLI (Lumen v2).

Usage:
  python3 -m lumen.audio.voices providers [--json]
  python3 -m lumen.audio.voices list [--provider NAME] [--lang SUBSTR] [--installed] [--limit N] [--json]
  python3 -m lumen.audio.voices pull <provider>:<voice>      (or: pull <provider> <voice>)

The catalogue is assembled from the provider registry (`lumen.audio.tts`), so new
providers appear here automatically once registered.
"""
import argparse
import json
import os
import sys

if __package__ in (None, ''):
    sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))

from .tts import PROVIDERS, catalog, get_provider, runtime_ctx  # noqa: E402
from .tts.common import VoiceError  # noqa: E402

PROVIDER_NOTES = {
    'flite': 'built into ffmpeg; 5 small English voices; robot-like (legacy default)',
    'piper': 'local ONNX VITS; 189 voices / 63 languages; 22.05 kHz; ~270 MB RSS',
    'kokoro': 'Kokoro-82M ONNX (Apache-2.0); 54 voices / 8 languages; blends supported; 24 kHz',
}


def _piper_installed_rows(ctx):
    d = ctx['piperDir']
    rows = []
    if os.path.isdir(d):
        for fn in sorted(os.listdir(d)):
            if not fn.endswith('.onnx'):
                continue
            vid = fn[:-5]
            rows.append({
                'provider': 'piper', 'id': vid, 'voice': vid,
                'language': vid.split('-')[0] if '-' in vid else '',
                'quality': vid.split('-')[-1] if vid.count('-') >= 2 else '',
                'installed': True, 'license': 'see MODEL_CARD (varies by dataset)',
            })
    return rows


def _normalize_rows(provider_name, raw_rows):
    rows = []
    for r in raw_rows:
        vid = r.get('id') or r.get('voice') or ''
        rows.append({
            'provider': provider_name,
            'id': vid,
            'voice': vid,
            'language': r.get('language') or r.get('language_code') or '',
            'gender': r.get('gender', ''),
            'quality': r.get('quality', ''),
            'style': r.get('style', ''),
            'installed': bool(r.get('installed', provider_name == 'flite')),
            'license': r.get('license', ''),
        })
    return rows


def provider_summary(ctx):
    out = []
    piper_installed = len([f for f in os.listdir(ctx['piperDir'])
                           if f.endswith('.onnx')]) if os.path.isdir(ctx['piperDir']) else 0
    kokoro_ready = os.path.exists(ctx['kokoroModel']) and os.path.exists(ctx['kokoroVoices'])
    for name, prov in PROVIDERS.items():
        n_voices = None
        if name == 'flite':
            n_voices = len(prov.voices())
        elif name == 'kokoro':
            n_voices = len(prov.voices(ctx))
        elif name == 'piper':
            cache = os.path.join(ctx['piperDir'], 'voices.json')
            if os.path.exists(cache):
                try:
                    n_voices = len(json.load(open(cache)))
                except Exception:
                    n_voices = None
        if name == 'piper':
            installed = piper_installed
        elif name == 'kokoro':
            installed = 54 if kokoro_ready else 0
        else:
            installed = n_voices or 0
        out.append({
            'provider': name,
            'version': getattr(prov, 'VERSION', ''),
            'word_alignment': bool(getattr(prov, 'word_alignment', False)),
            'catalog_voices': n_voices,
            'installed': installed,
            'notes': PROVIDER_NOTES.get(name, ''),
        })
    return out


def cmd_providers(args):
    rows = provider_summary(runtime_ctx())
    if args.json:
        print(json.dumps(rows, indent=1))
        return 0
    print(f"{'provider':9s} {'version':29s} {'align':6s} {'voices':>8s} {'local':>6s}  notes")
    for r in rows:
        print(f"{r['provider']:9s} {r['version'][:29]:29s} {'words' if r['word_alignment'] else 'heur':6s} "
              f"{str(r['catalog_voices'] if r['catalog_voices'] is not None else '?'):>8s} {str(r['installed']):>6s}  {r['notes']}")
    return 0


def cmd_list(args):
    ctx = runtime_ctx()
    rows = []
    wanted = args.provider
    if wanted and wanted not in PROVIDERS:
        raise VoiceError(f"unknown provider '{wanted}' (available: {', '.join(PROVIDERS)})")
    cat = catalog(provider_name=wanted, ctx=ctx)
    for pname, raw in cat.items():
        rows.extend(_normalize_rows(pname, raw))
    if (not wanted or wanted == 'piper') and not [r for r in rows if r['provider'] == 'piper']:
        rows.extend(_normalize_rows('piper', _piper_installed_rows(ctx)))
    if args.lang:
        q = args.lang.lower()
        rows = [r for r in rows if q in str(r['language']).lower()]
    if args.installed:
        rows = [r for r in rows if r['installed']]
    if args.limit:
        rows = rows[: args.limit]
    if args.json:
        print(json.dumps(rows, indent=1))
        return 0
    print(f"{'provider':8s} {'voice':28s} {'language':8s} {'gender':7s} {'quality':8s} {'local':5s}")
    for r in rows:
        print(f"{r['provider']:8s} {r['voice'][:28]:28s} {str(r['language'])[:8]:8s} "
              f"{str(r['gender'])[:7]:7s} {str(r['quality'])[:8]:8s} {'yes' if r['installed'] else 'no':5s}")
    print(f"\n{len(rows)} voice(s)")
    return 0


def cmd_pull(args):
    ctx = runtime_ctx()
    spec = args.target
    if ':' in spec:
        pname, voice = spec.split(':', 1)
    elif args.voice:
        pname, voice = spec, args.voice
    else:
        raise VoiceError('usage: pull <provider>:<voice> (or: pull <provider> <voice>)')
    prov = get_provider({'provider': pname})
    if pname == 'flite':
        print('flite voices are built into ffmpeg; nothing to pull')
        return 0
    path = prov.pull(ctx, voice)
    print(f'pulled {pname}:{voice} -> {path}')
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description='Lumen voice catalogue')
    sub = ap.add_subparsers(dest='cmd')
    p = sub.add_parser('providers')
    p.add_argument('--json', action='store_true')
    l = sub.add_parser('list')
    l.add_argument('--provider')
    l.add_argument('--lang')
    l.add_argument('--installed', action='store_true')
    l.add_argument('--limit', type=int)
    l.add_argument('--json', action='store_true')
    pu = sub.add_parser('pull')
    pu.add_argument('target')
    pu.add_argument('voice', nargs='?')
    a = ap.parse_args(argv)
    try:
        if a.cmd in (None, 'providers'):
            return cmd_providers(a) if a.cmd else cmd_providers(argparse.Namespace(json=False))
        if a.cmd == 'list':
            return cmd_list(a)
        if a.cmd == 'pull':
            return cmd_pull(a)
    except VoiceError as e:
        print(f'error: {e}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
