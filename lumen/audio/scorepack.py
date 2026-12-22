"""Score-pack loader.

A score pack is a plain Python module that exposes:

    build_score(tl, cfg) -> Track | ndarray (2, n)

`tl` is the compiled timeline dict (duration, scenes, cues, sfx, cast, ...) and `cfg` is
the project's `audio.score.config` object. A module whose `build_score` only takes a
duration (`build_score(dur)`) is also accepted for backwards compatibility.

Packs are loaded by path relative to the project directory, so a project owns its music
and the engine never imports a project module by name. Built-in presets are addressed as
`preset:<name>` and resolved from lumen/audio/presets/<name>.py.
"""
import importlib.util
import inspect
import os

PRESETS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'presets')
PRESETS = ('anime',)


def load_module(path, name=None):
    path = os.path.abspath(path)
    name = name or ('lumen_pack_' + os.path.splitext(os.path.basename(path))[0])
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise ImportError(f'cannot load module: {path}')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def resolve_score_pack(score_cfg, project_dir):
    """Return (callable_or_None, config_dict) for `audio.score` config."""
    if score_cfg is None:
        return None, {}
    if callable(score_cfg):
        return score_cfg, {}
    if isinstance(score_cfg, str):
        pack, opts = score_cfg, {}
    else:
        pack = score_cfg.get('pack')
        opts = dict(score_cfg.get('config') or {})
    if not pack:
        return None, opts
    if isinstance(pack, str) and pack.startswith('preset:'):
        name = pack.split(':', 1)[1]
        if name not in PRESETS:
            raise ValueError(f'unknown score preset "{name}" (built-in: {", ".join(PRESETS)})')
        path = os.path.join(PRESETS_DIR, f'{name}.py')
    elif os.path.isabs(pack):
        path = pack
    else:
        path = os.path.normpath(os.path.join(project_dir, pack))
    if not os.path.exists(path):
        raise FileNotFoundError(f'score pack not found: {path}')
    mod = load_module(path, name=f"lumen_score_{os.path.splitext(os.path.basename(path))[0]}")
    fn = getattr(mod, 'build_score', None)
    if not callable(fn):
        raise AttributeError(f'score pack {path} does not define build_score(tl, cfg)')
    return fn, opts


def call_score_pack(fn, tl, cfg=None):
    """Call a score pack with the richest signature it supports."""
    cfg = cfg or {}
    try:
        params = [p for p in inspect.signature(fn).parameters.values()
                  if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)]
    except (TypeError, ValueError):
        return fn(tl, cfg)
    if len(params) >= 2:
        return fn(tl, cfg)
    if len(params) == 1:
        name = params[0].name.lower()
        if name in ('dur', 'duration', 'seconds'):
            return fn(float(tl['duration']))
        return fn(tl)
    return fn()
