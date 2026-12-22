"""SFX event registry.

A screenplay's `sfx` list holds declarative events: { type, at, intensity?, duration?, seed?, pitch? }.
Each type maps to a builder `fn(sfx, ev, i, seed, dur) -> ndarray` (mono or stereo) in a
registry. Built-in types cover the reference film's sound design; projects can extend the
registry from a Python pack (`audio.sfx.pack`) that exposes:

    def register(registry):        # registry.add(type, fn, gain=1.0, impact=False)
        registry.add('my_sound', lambda sfx, ev, i, seed, dd: sfx.chime(880, 0.5))
"""
import time

import numpy as np

import sfx as sfx_mod
from synth import SR, Track, peak, rms, to_db
from .scorepack import load_module


class SfxRegistry:
    def __init__(self):
        self.bindings = {}

    def add(self, typ, fn, gain=1.0, impact=False):
        if not callable(fn):
            raise TypeError(f'sfx builder for "{typ}" must be callable')
        self.bindings[typ] = {'fn': fn, 'gain': gain, 'impact': bool(impact)}
        return self

    def get(self, typ):
        return self.bindings.get(typ)

    def names(self):
        return sorted(self.bindings)

    def copy(self):
        r = SfxRegistry()
        r.bindings = {k: dict(v) for k, v in self.bindings.items()}
        return r


def _inten(ev):
    return ev.get('intensity', 0.6)


def default_registry():
    reg = SfxRegistry()
    reg.add('thunder', lambda s, ev, i, seed, dd: s.thunder(4.6, _inten(ev), seed=100 + i))
    reg.add('title_boom', lambda s, ev, i, seed, dd: s.title_boom(_inten(ev)), impact=True)
    reg.add('beep', lambda s, ev, i, seed, dd: s.beep(ev.get('pitch', 880), _inten(ev)), gain=2.4)
    reg.add('luma_enter', lambda s, ev, i, seed, dd: s.luma_enter(dd or 1.6, _inten(ev)))
    reg.add('chime', lambda s, ev, i, seed, dd: s.chime(ev.get('pitch', 1318), _inten(ev)))
    reg.add('soft_chime', lambda s, ev, i, seed, dd: s.soft_chime(ev.get('pitch', 1318), _inten(ev)))
    reg.add('sparkle', lambda s, ev, i, seed, dd: s.sparkle(_inten(ev), seed=seed + i))
    reg.add('wind_gust', lambda s, ev, i, seed, dd: s.wind_gust(dd or 1.3, _inten(ev), seed=seed + i))
    reg.add('riser', lambda s, ev, i, seed, dd: s.riser(dd or 2.8, _inten(ev), seed=seed + i))
    reg.add('ignition_boom', lambda s, ev, i, seed, dd: s.ignition_boom(_inten(ev)), impact=True)
    reg.add('beam_ignite', lambda s, ev, i, seed, dd: s.beam_ignite(dd or 2.6, _inten(ev)))
    reg.add('clouds_part', lambda s, ev, i, seed, dd: s.clouds_part(dd or 4.2, _inten(ev)))
    reg.add('whale_enter', lambda s, ev, i, seed, dd: s.whale_enter(dd or 2.2, _inten(ev)))
    reg.add('whale_song', lambda s, ev, i, seed, dd: s.whale_song(dd or 4.0, _inten(ev), seed=seed))
    reg.add('whale_chirp', lambda s, ev, i, seed, dd: s.whale_chirp(dd or 1.4, _inten(ev), seed=seed))
    reg.add('magic_shimmer', lambda s, ev, i, seed, dd: s.magic_shimmer(_inten(ev), dd or 1.8, seed=seed + i))
    return reg


def resolve_registry(sfx_cfg, project_dir):
    """Built-in registry + project pack extension + configured impact list."""
    sfx_cfg = sfx_cfg or {}
    reg = default_registry()
    pack = sfx_cfg.get('pack')
    if pack:
        path = pack if isinstance(pack, str) else pack.get('pack')
        if path and not isinstance(path, str) and hasattr(path, 'register'):
            path.register(reg)
        elif path:
            full = path if isinstance(path, str) and __import__('os').path.isabs(path) else __import__('os').path.join(project_dir, path)
            mod = load_module(full)
            if not hasattr(mod, 'register'):
                raise AttributeError(f'sfx pack {full} must define register(registry)')
            mod.register(reg)
    for typ in sfx_cfg.get('impacts') or []:
        b = reg.get(typ)
        if b is None:
            raise KeyError(f'audio.sfx.impacts references unknown sfx type "{typ}"')
        b['impact'] = True
    return reg


def build_sfx_stem(tl, dur, registry=None, log=print):
    registry = registry or default_registry()
    tr = Track(dur, 'sfx')
    imp = Track(dur, 'sfx_impacts')
    events = []
    for i, ev in enumerate(tl['sfx']):
        typ = ev['type']
        binding = registry.get(typ)
        if binding is None:
            raise RuntimeError(f'unknown sfx type: {typ} (registered: {", ".join(registry.names())})')
        inten = _inten(ev)
        dd = ev.get('duration', None)
        t = ev['at']
        seed = ev.get('seed', i + 1)
        t0 = time.time()
        sig = binding['fn'](sfx_mod, ev, i, seed, dd)
        gain = binding.get('gain', 1.0)
        if binding.get('impact'):
            imp.add(sig, t, gain, 0.0)
        else:
            tr.add(sig, t, gain, 0.0)
        events.append({'i': i, 'type': typ, 'at': round(t, 3), 'duration': round(sig.shape[1] / SR, 2),
                       'peak': round(peak(sig), 3), 'rms': round(rms(sig), 4), 'gen_s': round(time.time() - t0, 2)})
    log(f'sfx stem: {len(events)} events, RMS {to_db(rms(tr.buf)):+.1f} dBFS peak {peak(tr.buf):.2f}')
    return tr, events, imp
