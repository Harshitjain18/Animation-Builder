"""Scene-driven ambience beds.

Every scene can carry an `ambience` object:
    { rain, wind, waves, seaStorm, muffle, roomTone, airy, night }
Each layer is synthesised by the DSP library, summed, normalised to the scene's design
level (`targets[sceneId]` or -30 dBFS) and cross-faded into the ambience track.
"""
import numpy as np

import sfx as sfx_mod
from synth import SR, Track, sec, rms, peak, db, to_db, fade_edges

DEFAULT_TARGETS = {'storm': -25.5, 'lamp_room': -32.0, 'gallery': -27.5, 'sky': -33.0, 'dawn': -30.5}


def build_ambience_stem(tl, dur, targets=None, log=print):
    targets = DEFAULT_TARGETS if targets is None else targets
    tr = Track(dur, 'ambience')
    info = []
    for si, scene in enumerate(tl['scenes']):
        amb = scene.get('ambience', {})
        t0 = scene['start']
        d = scene['duration']
        pad = 0.45
        dd = d + 2 * pad
        buf = np.zeros((2, sec(dd)))
        seed = 500 + si * 17
        if amb.get('rain'):
            buf += sfx_mod.amb_rain(dd, amb['rain'], seed=seed + 1, interior=bool(amb.get('muffle')))
        if amb.get('wind'):
            buf += sfx_mod.amb_wind(dd, amb['wind'], seed=seed + 2, airy=False)
        if amb.get('waves'):
            buf += sfx_mod.amb_waves(dd, amb['waves'], seed=seed + 3, storm=bool(amb.get('seaStorm')))
        if amb.get('roomTone'):
            buf += sfx_mod.amb_room(dd, amb['roomTone'], seed=seed + 4)
        if amb.get('airy'):
            buf += sfx_mod.amb_wind(dd, amb['airy'], seed=seed + 5, airy=True)
        if amb.get('night'):
            buf += sfx_mod.amb_wind(dd, 0.10, seed=seed + 6, airy=True)
        if not np.any(buf):
            # silent scene: nothing to normalise (avoids amplifying numerical zeros)
            info.append({'scene': scene['id'], 'raw_rms_db': -120.0, 'target_db': targets.get(scene['id'], -30.0), 'empty': True})
            continue
        target = targets.get(scene['id'], -30.0)
        raw = rms(buf)
        buf *= db(target) / (raw + 1e-9)
        buf = fade_edges(buf, 0.7, 0.7)
        tr.add(buf, t0 - pad, 1.0, 0.0)
        info.append({'scene': scene['id'], 'raw_rms_db': round(to_db(raw), 1), 'target_db': target})
    log(f'ambience stem: RMS {to_db(rms(tr.buf)):+.1f} dBFS peak {peak(tr.buf):.2f}')
    return tr, info
