#!/usr/bin/env python3
"""Generic soundtrack builder (Lumen v2).

Stages
  1. voice stems  : TTS + character chains (lumen.audio.voice; reused if manifest exists)
  2. music stem   : project score pack (audio.score.pack -> build_score(tl, cfg))
  3. ambience stem: per-scene weather/room beds with crossfades
  4. sfx stem     : every cue from the compiled screenplay via the SFX registry
  5. mix          : bus balance + dialogue-keyed auto-ducking + premix
  6. master       : two-pass EBU R128 loudnorm via ffmpeg to project targets
  7. report       : measurements, loudness curve, waveform, sfx schedule

Run as a module:
  python3 -m lumen.audio.build --timeline T --out DIR --config C [--use-cache] [--force-voice] [--no-voice]

Stem caches are stored as float64 (`audio/stems/cache_*.npy`) so a cached rebuild is
bit-identical to a fresh build on the same inputs.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

if __package__ in (None, ''):
    sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
    import lumen.audio  # noqa: F401  (puts lumen/audio/dsp on sys.path)

from synth import (SR, sec, Track, read_track, write_track, make_ir, add_reverb, convolve_reverb,
                   lowpass, highpass, bandpass, shelf_hi, shelf_lo, rms, peak, to_db, db, fade_edges, norm)
from .ambience import build_ambience_stem
from .mixer import build_voice_stem, mix_stems, deep_merge, DEFAULT_MIX
from .scorepack import resolve_score_pack, call_score_pack
from .sfxevents import resolve_registry, build_sfx_stem
from .master import master_ffmpeg, measure_ebur128, loudness_series, write_waveform_json


def log(*a):
    print('[audio]', *a, flush=True)


def load_json(p):
    with open(p, 'r') as f:
        return json.load(f)


def build(cfg, timeline_path, out_dir, use_cache=False, force_voice=False, no_voice=False, log=log):
    t_start = time.time()
    audio_cfg = cfg.get('audio', cfg)
    project_dir = cfg.get('projectDir') or os.getcwd()
    audio_dir = os.path.join(out_dir, 'audio')
    stems_dir = os.path.join(audio_dir, 'stems')
    os.makedirs(stems_dir, exist_ok=True)

    base_tl = load_json(timeline_path)
    slug = cfg.get('slug') or base_tl.get('meta', {}).get('slug') or 'film'
    tl = base_tl
    dur = float(tl['duration'])
    mix_cfg = deep_merge(DEFAULT_MIX, audio_cfg.get('mix') or {})

    # --- stage 1: voices (content-cached; built only when missing or forced)
    vm_path = os.path.join(audio_dir, 'voice_manifest.json')
    if not no_voice and (force_voice or not os.path.exists(vm_path)):
        from . import voice as voice_mod
        voice_mod.build(base_tl, out_dir, cfg, force=force_voice)
    elif not os.path.exists(vm_path):
        raise RuntimeError(f'voice manifest missing: {vm_path} (run without --no-voice)')
    vm = load_json(vm_path)
    shots_by_id = {s['id']: s for sc in tl['scenes'] for s in sc['shots']}
    for cue in tl['cues']:
        m = vm['cues'].get(cue['id'])
        if m is None:
            # silent speaker / cue with no voice stem
            continue
        cue['audio'] = m['file']
        cue['duration'] = m['duration']
        cue['end'] = cue['start'] + m['duration']
        sh = shots_by_id.get(cue.get('shotId'))
        if sh and cue['end'] > sh['end']:
            log(f"WARNING: cue {cue['id']} overruns its shot by {cue['end'] - sh['end']:.2f}s")
    log(f'timeline {dur:.2f}s, {len(tl["cues"])} cues, {len(tl["sfx"])} sfx')

    # --- stems (fresh or float64 cache)
    def cache(name):
        return os.path.join(stems_dir, f'cache_{name}.npy')

    def load_or_build(name, fn):
        if use_cache and os.path.exists(cache(name)):
            log(f'loading cached {name} stem')
            return np.load(cache(name)).astype(np.float64)
        t0 = time.time()
        tr = fn()
        buf = tr.buf if hasattr(tr, 'buf') else np.asarray(tr, dtype=np.float64)
        np.save(cache(name), buf.astype(np.float64))
        return buf

    voice_target_db = mix_cfg['ducking'].get('voiceTargetDb', -17.0)
    voice_b = load_or_build('voice', lambda: build_voice_stem(
        tl, dur, out_dir, audio_cfg.get('voice'), voice_target_db, log).buf)
    log(f'voice stem ready in {time.time() - t_start:.1f}s')

    score_fn, score_opts = resolve_score_pack(audio_cfg.get('score'), project_dir)

    def build_music():
        if score_fn is None:
            return np.zeros((2, sec(dur)), dtype=np.float64)
        t0 = time.time()
        tr = call_score_pack(score_fn, tl, score_opts)
        buf = tr.buf if hasattr(tr, 'buf') else np.asarray(tr, dtype=np.float64)
        log(f'music stem built in {time.time() - t0:.1f}s (peak {peak(buf):.2f})')
        return buf

    music_b = load_or_build('music', build_music)
    log(f'music stem ready in {time.time() - t_start:.1f}s')

    amb_targets = audio_cfg.get('ambienceTargets')

    def build_amb():
        tr, _info = build_ambience_stem(tl, dur, amb_targets, log)
        return tr.buf

    amb_raw = load_or_build('ambience', build_amb)

    sfx_cfg = dict(audio_cfg.get('sfx') or {})
    if 'impacts' not in sfx_cfg and audio_cfg.get('impacts') is not None:
        sfx_cfg['impacts'] = audio_cfg.get('impacts')
    registry = resolve_registry(sfx_cfg, project_dir)
    sfx_events_file = os.path.join(audio_dir, 'sfx_schedule.json')
    if use_cache and os.path.exists(cache('sfx')) and os.path.exists(cache('sfx_impacts')) and os.path.exists(sfx_events_file):
        log('loading cached sfx stem')
        sfx_b = np.load(cache('sfx')).astype(np.float64)
        imp_b = np.load(cache('sfx_impacts')).astype(np.float64)
        sfx_events = load_json(sfx_events_file)
    else:
        sfx_tr, sfx_events, imp_tr = build_sfx_stem(tl, dur, registry, log)
        sfx_b = sfx_tr.buf
        imp_b = imp_tr.buf
        np.save(cache('sfx'), sfx_b.astype(np.float64))
        np.save(cache('sfx_impacts'), imp_b.astype(np.float64))
        with open(sfx_events_file, 'w') as f:
            json.dump(sfx_events, f, indent=1)
    log(f'all stems ready in {time.time() - t_start:.1f}s')

    # --- mix
    res = mix_stems(tl, dur, {
        'voice': voice_b, 'music': music_b, 'ambience': amb_raw, 'sfx': sfx_b, 'sfx_impacts': imp_b,
    }, mix_cfg, log)
    voice_b, music_b = res['voice'], res['music_raw']
    music_d, amb_d, sfx_d = res['music'], res['ambience'], res['sfx']
    bed_d, premix, active, n = res['bed'], res['premix'], res['active'], res['n']
    g_m = res['g_music']

    premaster_path = os.path.join(audio_dir, 'premaster.wav')
    write_track(premaster_path, premix, dither=False, bits=24)

    # save stems for transparency
    for name, b in [('voice', voice_b), ('music_ducked', music_d), ('ambience_ducked', amb_d),
                    ('sfx_ducked', sfx_d), ('music_raw_bus', music_b)]:
        write_track(os.path.join(stems_dir, f'{name}.wav'), np.clip(b, -1, 1) * 0.9, dither=False)

    # --- master
    master_path = os.path.join(audio_dir, f'{slug}_master.wav')
    tgt = res['config']['targets']
    ln1, ln2 = master_ffmpeg(premaster_path, master_path, tgt.get('lufs', -16.0), tgt.get('tp', -1.5),
                             tgt.get('lra', 11), log)
    final = measure_ebur128(master_path)
    log('final ebur128:', final)

    ts, ms = loudness_series(master_path)
    with open(os.path.join(audio_dir, 'loudness_curve.json'), 'w') as f:
        json.dump({'t': ts, 'M': ms}, f)
    write_waveform_json(master_path, os.path.join(audio_dir, 'waveform.json'))

    # --- report
    secs = []
    for sc in tl['scenes']:
        a, b = sec(sc['start']), sec(min(dur, sc['end']))

        def r_db(buf):
            return round(to_db(rms(buf[:, a:b])), 2)

        sgd = []
        for cue in tl['cues']:
            if cue['sceneId'] != sc['id'] or 'end' not in cue or cue.get('audio') is None:
                continue
            ca = sec(cue['start'] + 0.08)
            cb = sec(min(dur, cue['end'] - 0.05))
            if cb <= ca:
                continue
            sgd.append({
                'id': cue['id'], 'speaker': cue['speaker'], 'start': round(cue['start'], 2), 'end': round(cue['end'], 2),
                'voice_db': round(to_db(rms(voice_b[:, ca:cb])), 1),
                'bed_db': round(to_db(rms(bed_d[:, ca:cb])), 1),
                'snr_db': round(to_db(rms(voice_b[:, ca:cb])) - to_db(rms(bed_d[:, ca:cb])), 1),
            })
        secs.append({
            'id': sc['id'], 'start': sc['start'], 'end': sc['end'],
            'voice_db': r_db(voice_b), 'music_db': r_db(music_d), 'ambience_db': r_db(amb_d), 'sfx_db': r_db(sfx_d),
            'duck_mean_music_db': round(to_db(float(np.mean(g_m[a:b]))), 2), 'dialogue': sgd,
        })
    snr_vals = [d['snr_db'] for s in secs for d in s['dialogue']]
    mean_snr = float(np.mean(snr_vals)) if snr_vals else 0.0
    report = {
        'generatedBy': 'lumen/audio/build.py',
        'duration': dur, 'sampleRate': SR, 'channels': 2,
        'targets': {'integrated_lufs': tgt.get('lufs', -16.0), 'true_peak_dbfs': tgt.get('tp', -1.5)},
        'loudnorm_pass1': ln1, 'loudnorm_pass2': ln2, 'final_ebur128': final,
        'premix_peak': round(peak(premix), 3),
        'mean_dialogue_snr_db': round(mean_snr, 1),
        'scenes': secs, 'sfx_events': sfx_events,
        'build_seconds': round(time.time() - t_start, 1),
    }
    with open(os.path.join(audio_dir, 'audio_report.json'), 'w') as f:
        json.dump(report, f, indent=1)
    with open(sfx_events_file, 'w') as f:
        json.dump(sfx_events, f, indent=1)
    log(f'done in {time.time() - t_start:.1f}s -> {master_path}')
    for s in secs:
        log(f"  {s['id']:9s} voice {s['voice_db']:6.1f}  music {s['music_db']:6.1f}  amb {s['ambience_db']:6.1f}  sfx {s['sfx_db']:6.1f}")
    log(f"  mean dialogue SNR: {mean_snr:+.1f} dB")
    return {'master': master_path, 'report': report, 'duration': dur}


def main(argv=None):
    ap = argparse.ArgumentParser(description='Lumen soundtrack builder')
    ap.add_argument('--timeline', required=True, help='compiled timeline.base.json')
    ap.add_argument('--out', required=True, help='output directory (project audio goes in <out>/audio)')
    ap.add_argument('--config', required=True, help='JSON config: {slug, projectDir, audio, tts}')
    ap.add_argument('--use-cache', action='store_true', help='reuse float64 stem caches in <out>/audio/stems')
    ap.add_argument('--force-voice', action='store_true', help='re-synthesize all voice cues')
    ap.add_argument('--no-voice', action='store_true', help='fail if voice manifest is missing instead of building it')
    a = ap.parse_args(argv)
    cfg = load_json(a.config)
    out_dir = os.path.abspath(a.out)
    build(cfg, os.path.abspath(a.timeline), out_dir, use_cache=a.use_cache,
          force_voice=a.force_voice, no_voice=a.no_voice)


if __name__ == '__main__':
    main()
