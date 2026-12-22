#!/usr/bin/env python3
"""Build the complete soundtrack for THE LAST LIGHT.

Stages
  1. voice stem   : place TTS cue stems (from build_voice.py) with per-character EQ + reverb
  2. music stem   : procedural score (score.py)
  3. ambience stem: per-scene weather/room beds with crossfades
  4. sfx stem     : every cue from the compiled screenplay (thunder, whales, magic, ...)
  5. mix          : sidechain ducking of music/ambience/sfx under dialogue, stems balance
  6. master       : two-pass EBU R128 loudness normalisation via ffmpeg (target -16 LUFS)
  7. report       : measurements written to out/audio/audio_report.json
"""
import json
import math
import os
import re
import subprocess
import sys
import time
import wave

import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)

from synth import (SR, sec, Track, read_track, write_track, make_ir, add_reverb, convolve_reverb,
                   lowpass, highpass, bandpass, shelf_hi, shelf_lo, rms, peak, to_db, db, fade_edges, norm)
import score as score_mod
import sfx as sfx_mod

OUT = os.path.join(ROOT, 'out')
AUDIO = os.path.join(OUT, 'audio')
STEMS = os.path.join(AUDIO, 'stems')
os.makedirs(STEMS, exist_ok=True)

TARGET_LUFS = -16.0
TARGET_TP = -1.5
DUR_DEFAULT = 78.5
MUSIC_REF_DB = -18.5
SFX_GAIN = 0.78
AMB_GAIN = 1.0
CAP_MUSIC_DB = -29.4
CAP_AMB_DB = -33.0
CAP_SFX_DB = -30.0
IMPACT_TYPES = ('title_boom', 'ignition_boom')


def write_waveform_json(master_path, out_path, buckets=2400):
    """Small peak envelope for the studio timeline (decoded via ffmpeg, 8 kHz mono)."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', master_path, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'],
                         check=True, stdout=subprocess.PIPE).stdout
    x = np.frombuffer(raw, dtype='<f4').astype(np.float32)
    n = max(1, len(x) // buckets)
    usable = (len(x) // n) * n
    p = np.abs(x[:usable].reshape(-1, n)).max(axis=1)
    mx = float(p.max()) or 1.0
    p = np.sqrt(np.clip(p / mx, 0, 1))  # perceptual-ish expansion for drawing
    with open(out_path, 'w') as f:
        json.dump({'buckets': buckets, 'peaks': [round(float(v), 3) for v in p]}, f)


def log(*a):
    print('[audio]', *a, flush=True)


def smooth_gauss(x, sig_s):
    k = int(sig_s * 6 * SR) | 1
    w = signal.windows.gaussian(k, sig_s * SR)
    w /= w.sum()
    return signal.fftconvolve(x, w, mode='same')


def load_json(p):
    with open(p, 'r') as f:
        return json.load(f)


# ====================================================================== stems
def build_voice_stem(tl, dur):
    tr = Track(dur, 'voice')
    irs = {
        'narrator': make_ir(dur=2.6, decay=0.62, predelay=0.03, damp=3200, seed=301, width=0.9),
        'mira': make_ir(dur=1.3, decay=0.28, predelay=0.018, damp=4200, seed=302, width=0.85),
        'pip': make_ir(dur=1.4, decay=0.3, predelay=0.012, damp=5000, seed=303, width=0.7),
    }
    cast = tl['cast']
    for cue in tl['cues']:
        wav_path = os.path.join(OUT, cue['audio'])
        x, sr = read_track(wav_path)
        if sr != SR:
            raise RuntimeError(f'sample rate mismatch in {wav_path}: {sr}')
        if x.ndim == 2:
            x = x.mean(axis=0)
        # casting chain: high-pass, gentle presence, speaker gain
        prof = cast.get(cue['speaker'], {})
        chain = prof.get('chain', 'mira')
        if chain == 'narrator':
            y = highpass(x, 75, 2)
            y = shelf_hi(y, 3400, 1.5)
            y = shelf_lo(y, 180, 1.5)
            gain = 1.0
        elif chain == 'pip':
            y = highpass(x, 150, 2)
            y = shelf_hi(y, 4200, 2.0)
            y = shelf_lo(y, 220, -1.5)
            gain = 1.0
        else:
            y = highpass(x, 95, 2)
            y = shelf_hi(y, 3800, 2.0)
            gain = 1.05
        y = fade_edges(y, 0.004, 0.006) * gain
        # reverb send per character
        wet = prof.get('reverb', 0.08)
        if wet > 0:
            ir = irs.get(cue['speaker'], irs['mira'])
            ys = np.stack([y, y])
            w = convolve_reverb(ys, ir)[:, :len(y) + sec(1.2)]
            dry = np.zeros_like(w)
            dry[:, :len(y)] = ys
            y_out = dry + w * wet * 0.9
            # pad into track
            tr.add(y_out, cue['start'], 1.0, 0.0)
        else:
            tr.add(y, cue['start'], 1.0, 0.0)
    # normalize the dialogue bus so speech RMS sits around -17 dBFS
    active = np.zeros(tr.n, dtype=bool)
    for cue in tl['cues']:
        a = sec(cue['start'] + 0.02)
        b = sec(cue['start'] + (cue['end'] - cue['start']) - 0.02)
        active[a:b] = True
    act_rms = rms(tr.buf[:, active])
    target_rms = db(-17.0)
    g = target_rms / (act_rms + 1e-9)
    tr.buf *= g
    tr.buf = np.tanh(tr.buf * 1.02) / 1.02  # gentle safety soft-clip
    log(f'voice stem: speech RMS {to_db(rms(tr.buf[:, active])):+.1f} dBFS, peak {to_db(peak(tr.buf)):+.1f} dBFS, gain {to_db(g):+.1f} dB')
    return tr


def active_mask(tl, n):
    m = np.zeros(n, dtype=bool)
    for cue in tl['cues']:
        a = sec(cue['start'] + 0.02)
        b = min(n, sec(cue['start'] + (cue['end'] - cue['start']) - 0.02))
        if b > a:
            m[a:b] = True
    return m


def build_music_stem(dur):
    t0 = time.time()
    tr = score_mod.build_score(dur)
    log(f'music stem built in {time.time() - t0:.1f}s (peak {peak(tr.buf):.2f})')
    return tr


AMB_TARGETS = {'storm': -25.5, 'lamp_room': -32.0, 'gallery': -27.5, 'sky': -33.0, 'dawn': -30.5}


def build_ambience_stem(tl, dur):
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
        # normalise each scene bed to its design level (so storms don't swamp interiors)
        target = AMB_TARGETS.get(scene['id'], -30.0)
        raw = rms(buf)
        buf *= db(target) / (raw + 1e-9)
        buf = fade_edges(buf, 0.7, 0.7)
        tr.add(buf, t0 - pad, 1.0, 0.0)
        info.append({'scene': scene['id'], 'raw_rms_db': round(to_db(raw), 1), 'target_db': target})
    log(f'ambience stem: RMS {to_db(rms(tr.buf)):+.1f} dBFS peak {peak(tr.buf):.2f}')
    return tr, info


def build_sfx_stem(tl, dur):
    tr = Track(dur, 'sfx')
    imp = Track(dur, 'sfx_impacts')
    events = []
    for i, ev in enumerate(tl['sfx']):
        typ = ev['type']
        inten = ev.get('intensity', 0.6)
        dd = ev.get('duration', None)
        t = ev['at']
        seed = ev.get('seed', i + 1)
        t0 = time.time()
        sig = None
        gain = 1.0
        if typ == 'thunder':
            sig = sfx_mod.thunder(4.6, inten, seed=100 + i)
        elif typ == 'title_boom':
            sig = sfx_mod.title_boom(inten)
        elif typ == 'beep':
            sig = sfx_mod.beep(ev.get('pitch', 880), inten)
            gain = 2.4
        elif typ == 'luma_enter':
            sig = sfx_mod.luma_enter(dd or 1.6, inten)
        elif typ == 'chime':
            sig = sfx_mod.chime(ev.get('pitch', 1318), inten)
        elif typ == 'soft_chime':
            sig = sfx_mod.soft_chime(ev.get('pitch', 1318), inten)
        elif typ == 'sparkle':
            sig = sfx_mod.sparkle(inten, seed=seed + i)
        elif typ == 'wind_gust':
            sig = sfx_mod.wind_gust(dd or 1.3, inten, seed=seed + i)
        elif typ == 'riser':
            sig = sfx_mod.riser(dd or 2.8, inten, seed=seed + i)
            gain = 1.0
        elif typ == 'ignition_boom':
            sig = sfx_mod.ignition_boom(inten)
        elif typ == 'beam_ignite':
            sig = sfx_mod.beam_ignite(dd or 2.6, inten)
        elif typ == 'clouds_part':
            sig = sfx_mod.clouds_part(dd or 4.2, inten)
        elif typ == 'whale_enter':
            sig = sfx_mod.whale_enter(dd or 2.2, inten)
        elif typ == 'whale_song':
            sig = sfx_mod.whale_song(dd or 4.0, inten, seed=seed)
        elif typ == 'whale_chirp':
            sig = sfx_mod.whale_chirp(dd or 1.4, inten, seed=seed)
        elif typ == 'magic_shimmer':
            sig = sfx_mod.magic_shimmer(inten, dd or 1.8, seed=seed + i)
        else:
            raise RuntimeError(f'unknown sfx type: {typ}')
        if typ in IMPACT_TYPES:
            imp.add(sig, t, gain, 0.0)
        else:
            tr.add(sig, t, gain, 0.0)
        events.append({'i': i, 'type': typ, 'at': round(t, 3), 'duration': round(sig.shape[1] / SR, 2),
                       'peak': round(peak(sig), 3), 'rms': round(rms(sig), 4), 'gen_s': round(time.time() - t0, 2)})
    log(f'sfx stem: {len(events)} events, RMS {to_db(rms(tr.buf)):+.1f} dBFS peak {peak(tr.buf):.2f}')
    return tr, events, imp


# ====================================================================== mix
def normalize_bus(buf, target_rms_db, limit=0.98):
    """Scale a bus so its active RMS equals target (in dBFS)."""
    r = rms(buf)
    g = db(target_rms_db) / (r + 1e-9)
    y = buf * g
    p = peak(y)
    if p > limit:
        y = y * (limit / p)
    return y, g


def activity_envelope(active_mask, attack=0.08, release=0.45):
    """Smooth 0..1 dialogue activity envelope from a boolean mask."""
    a_att = math.exp(-1.0 / (attack * SR))
    a_rel = math.exp(-1.0 / (release * SR))
    # process in blocks for speed: max-pool then smooth
    m = active_mask.astype(np.float64)
    # max filter to bridge tiny gaps (< 0.18s) so ducking doesn't pump between words
    win = sec(0.16)
    k = np.ones(win)
    m = np.minimum(1.0, np.convolve(m, k, mode='same'))
    # one-pole asymmetric smoothing, vectorised via scipy lfilter with switching is slow;
    # approximate with symmetric low-pass (gaussian) on dilated mask + short hold
    sig = 0.12
    kk = int(sig * 6 * SR) | 1
    gk = signal.windows.gaussian(kk, sig * SR)
    gk /= gk.sum()
    env = signal.fftconvolve(m, gk, mode='same')
    return np.clip(env, 0.0, 1.0)


def master_ffmpeg(premaster_path, master_path, report_path=None):
    """Two-pass loudnorm via ffmpeg."""
    def run(cmd):
        p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        return p.returncode, p.stdout
    # pass 1: measure
    cmd1 = ['ffmpeg', '-hide_banner', '-y', '-i', premaster_path, '-af',
            f'loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:print_format=json', '-f', 'null', '-']
    rc, out = run(cmd1)
    m = re.search(r'\{[^{}]*"input_i"[^{}]*\}', out, re.S)
    if not m:
        raise RuntimeError('loudnorm pass 1 failed:\n' + out[-2000:])
    js = json.loads(m.group(0))
    log('loudnorm pass1:', {k: js[k] for k in ('input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset')})
    af2 = (f'loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:measured_I={js["input_i"]}:measured_TP={js["input_tp"]}:'
           f'measured_LRA={js["input_lra"]}:measured_thresh={js["input_thresh"]}:offset={js["target_offset"]}:linear=true:print_format=json')
    cmd2 = ['ffmpeg', '-hide_banner', '-y', '-i', premaster_path, '-af', af2, '-ar', '48000', '-ac', '2',
            '-c:a', 'pcm_s24le', master_path]
    rc, out = run(cmd2)
    if rc != 0:
        raise RuntimeError('loudnorm pass 2 failed:\n' + out[-2000:])
    m2 = re.search(r'\{[^{}]*"output_i"[^{}]*\}', out, re.S)
    js2 = json.loads(m2.group(0)) if m2 else {}
    log('loudnorm pass2:', {k: js2.get(k) for k in ('output_i', 'output_tp', 'output_lra', 'normalization_type')})
    return js, js2


def measure_ebur128(path):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'],
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    out = p.stdout
    res = {}
    summ = out[out.rfind('Summary:'):] if 'Summary:' in out else out
    for key, pat in [('I', r'I:\s+(-?[\d.]+) LUFS'), ('LRA', r'LRA:\s+(-?[\d.]+) LU'), ('TP', r'Peak:\s+(-?[\d.]+) dBFS')]:
        m = re.search(pat, summ)
        if m:
            res[key] = float(m.group(1))
    return res


def loudness_series(path):
    """Parse momentary (400ms) loudness curve from ebur128."""
    p = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-filter_complex', 'ebur128', '-f', 'null', '-'],
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    ts, ms = [], []
    for line in p.stdout.splitlines():
        if 'TARGET' in line and 'M:' in line:
            mt = re.search(r'\bt:\s*([\d.]+)', line)
            mm = re.search(r'M:\s*(-?[\d.]+)', line)
            if mt and mm:
                val = float(mm.group(1))
                if val > -100:
                    ts.append(float(mt.group(1)))
                    ms.append(val)
    return ts, ms


def main():
    t_start = time.time()
    tl = load_json(os.path.join(OUT, 'timeline.base.json'))
    vm = load_json(os.path.join(AUDIO, 'voice_manifest.json'))
    dur = float(tl['duration'])
    for cue in tl['cues']:
        m = vm['cues'][cue['id']]
        cue['audio'] = m['file']
        cue['duration'] = m['duration']
        cue['end'] = cue['start'] + m['duration']
        if cue['end'] > next(s for sc in tl['scenes'] for s in sc['shots'] if s['id'] == cue['shotId'])['end']:
            log(f"WARNING: cue {cue['id']} overruns its shot by {cue['end'] - next(s for sc in tl['scenes'] for s in sc['shots'] if s['id'] == cue['shotId'])['end']:.2f}s")
    log(f'timeline {dur:.2f}s, {len(tl["cues"])} cues, {len(tl["sfx"])} sfx')

    use_cache = '--use-cache' in sys.argv
    cache = lambda name: os.path.join(STEMS, f'cache_{name}.npy')

    def load_or_build(name, fn):
        if use_cache and os.path.exists(cache(name)):
            log(f'loading cached {name} stem')
            return np.load(cache(name)).astype(np.float64)
        t0 = time.time()
        tr = fn()
        buf = tr.buf if hasattr(tr, 'buf') else tr
        np.save(cache(name), buf.astype(np.float32))
        return buf

    # --- build or load stems
    voice_b = load_or_build('voice', lambda: build_voice_stem(tl, dur))
    log(f'voice stem ready in {time.time() - t_start:.1f}s')
    music_b = load_or_build('music', lambda: build_music_stem(dur))
    log(f'music stem ready in {time.time() - t_start:.1f}s')
    amb_raw = load_or_build('ambience', lambda: build_ambience_stem(tl, dur)[0])
    sfx_events_file = os.path.join(AUDIO, 'sfx_schedule.json')
    if use_cache and os.path.exists(cache('sfx')) and os.path.exists(sfx_events_file):
        log('loading cached sfx stem')
        sfx_b = np.load(cache('sfx')).astype(np.float64)
        imp_b = np.load(cache('sfx_impacts')).astype(np.float64)
        sfx_events = load_json(sfx_events_file)
    else:
        sfx_tr, sfx_events, imp_tr = build_sfx_stem(tl, dur)
        sfx_b = sfx_tr.buf
        imp_b = imp_tr.buf
        np.save(cache('sfx'), sfx_b.astype(np.float32))
        np.save(cache('sfx_impacts'), imp_b.astype(np.float32))
        with open(sfx_events_file, 'w') as f:
            json.dump(sfx_events, f, indent=1)
    log(f'all stems ready in {time.time() - t_start:.1f}s')

    n = sec(dur)
    def crop(b):
        return np.asarray(b)[:, :n].copy()
    voice_b = crop(voice_b)
    music_b = crop(music_b)
    amb_b = crop(amb_raw)
    sfx_b = crop(sfx_b)
    imp_b = crop(imp_b)
    active = active_mask(tl, n)

    # flush remaining time remaining for stems
    log(f'stems built in {time.time() - t_start:.1f}s')

    # --- bus balance before ducking
    # Music: normalise whole bus to a reference RMS so loud action cues (sky, dawn) sit near -17 dBFS
    # pre-duck, quiet cues (lamp room) stay gentle; then dialogue-keyed auto-ducking caps what's left.
    music_b, gm = normalize_bus(music_b, MUSIC_REF_DB, limit=0.92)
    sfx_b *= SFX_GAIN
    imp_b *= SFX_GAIN
    amb_b *= AMB_GAIN
    log(f'bus scaling: music {to_db(gm):+.1f} dB, sfx {to_db(SFX_GAIN):+.1f} dB, ambience {to_db(AMB_GAIN):+.1f} dB')

    # --- dialogue activity envelope (0..1) with pre-roll and short-gap bridging
    mask = active.astype(np.float64)
    mask = maximum_filter1d(mask, size=sec(0.26))          # bridges gaps < 0.26s, adds ~0.13s pre/post-roll
    pre = sec(0.10)
    mask = np.concatenate([mask[pre:], np.zeros(pre)])     # extra pre-roll before speech onsets
    act = smooth_gauss(mask, 0.16)
    act = np.clip(act * 1.12, 0.0, 1.0)

    # --- automatic dialogue ducking (cap the bed level while someone is speaking)
    def short_rms(buf, win=0.24):
        p = np.mean(buf ** 2, axis=0)
        k = np.ones(sec(win)) / sec(win)
        ps = signal.fftconvolve(p, k, mode='same')
        return np.sqrt(np.maximum(ps, 1e-12))

    def auto_duck(buf, name, cap_db, floor_db=-20.0, smooth=0.14, win=0.24):
        r = short_rms(buf, win)
        g_need = np.minimum(1.0, db(cap_db) / r)
        g_need = np.maximum(g_need, db(floor_db))
        g_s = smooth_gauss(g_need, smooth)
        g_s = np.clip(g_s, db(floor_db), 1.0)
        g_eff = g_s ** act
        out = buf * g_eff
        log(f'  duck[{name}]: cap {cap_db:+.1f} dBFS, mean reduction during speech {to_db(float(np.mean(g_eff[active]))):+.1f} dB, max {to_db(float(np.min(g_eff))):+.1f} dB')
        return out, g_eff

    music_d, g_m = auto_duck(music_b, 'music', CAP_MUSIC_DB)
    amb_d, g_a = auto_duck(amb_b, 'ambience', CAP_AMB_DB)
    sfx_d, g_s = auto_duck(sfx_b, 'sfx', CAP_SFX_DB, floor_db=-18.0)
    sfx_d = sfx_d + imp_b   # title / ignition impacts stay full-level (never overlap dialogue bodies)
    bed_d = music_d + amb_d + sfx_d

    # level table
    def db_at(buf, t0, t1):
        a, b = sec(t0), min(n, sec(t1))
        return to_db(rms(buf[:, a:b])) if b > a else -99.0
    log('section levels (no-dialogue / with-ducking) dBFS:')
    for sc in tl['scenes']:
        a, b = sc['start'], sc['end']
        log(f"  {sc['id']:9s} music {db_at(music_b, a, b):6.1f} -> {db_at(music_d, a, b):6.1f} | amb {db_at(amb_b, a, b):6.1f} -> {db_at(amb_d, a, b):6.1f} | sfx {db_at(sfx_b, a, b):6.1f} -> {db_at(sfx_d, a, b):6.1f}")

    # measure dialogue-to-bed ratio during speech
    v_rms = rms(voice_b[:, active])
    bed_rms = rms(bed_d[:, active])
    log(f'during dialogue: voice {to_db(v_rms):+.1f} dBFS, bed {to_db(bed_rms):+.1f} dBFS, voice-over-bed {to_db(v_rms) - to_db(bed_rms):+.1f} dB')

    premix = voice_b + bed_d
    pk = peak(premix)
    log(f'premix peak {pk:.3f} ({to_db(pk):+.1f} dBFS)')
    if pk > 0.94:
        premix *= 0.94 / pk
        log('premix scaled down to leave headroom')
    premix = fade_edges(premix, 0.12, 0.55)
    premaster_path = os.path.join(AUDIO, 'premaster.wav')
    write_track(premaster_path, premix, dither=False, bits=24)

    # save stems for transparency
    for name, b in [('voice', voice_b), ('music_ducked', music_d), ('ambience_ducked', amb_d), ('sfx_ducked', sfx_d),
                    ('music_raw_bus', music_b)]:
        write_track(os.path.join(STEMS, f'{name}.wav'), np.clip(b, -1, 1) * 0.9, dither=False)

    # --- master
    master_path = os.path.join(AUDIO, 'the_last_light_master.wav')
    ln1, ln2 = master_ffmpeg(premaster_path, master_path)
    final = measure_ebur128(master_path)
    log('final ebur128:', final)

    # loudness curve + waveform peaks for report/plot/studio
    ts, ms = loudness_series(master_path)
    with open(os.path.join(AUDIO, 'loudness_curve.json'), 'w') as f:
        json.dump({'t': ts, 'M': ms}, f)
    write_waveform_json(master_path, os.path.join(AUDIO, 'waveform.json'))

    # --- report
    secs = []
    for sc in tl['scenes']:
        a, b = sec(sc['start']), sec(min(dur, sc['end']))
        def r_db(buf):
            return round(to_db(rms(buf[:, a:b])), 2)
        sgd = []
        for cue in tl['cues']:
            if cue['sceneId'] != sc['id']:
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
    mean_snr = float(np.mean([d['snr_db'] for s in secs for d in s['dialogue']]))
    report = {
        'generatedBy': 'src/audio/build_audio.py',
        'duration': dur, 'sampleRate': SR, 'channels': 2,
        'targets': {'integrated_lufs': TARGET_LUFS, 'true_peak_dbfs': TARGET_TP},
        'loudnorm_pass1': ln1, 'loudnorm_pass2': ln2, 'final_ebur128': final,
        'premix_peak': round(peak(premix), 3),
        'mean_dialogue_snr_db': round(mean_snr, 1),
        'scenes': secs, 'sfx_events': sfx_events,
        'build_seconds': round(time.time() - t_start, 1),
    }
    with open(os.path.join(AUDIO, 'audio_report.json'), 'w') as f:
        json.dump(report, f, indent=1)
    with open(os.path.join(AUDIO, 'sfx_schedule.json'), 'w') as f:
        json.dump(sfx_events, f, indent=1)
    log(f'done in {time.time() - t_start:.1f}s -> {master_path}')
    for s in secs:
        log(f"  {s['id']:9s} voice {s['voice_db']:6.1f}  music {s['music_db']:6.1f}  amb {s['ambience_db']:6.1f}  sfx {s['sfx_db']:6.1f}")
    log(f"  mean dialogue SNR: {mean_snr:+.1f} dB")


if __name__ == '__main__':
    main()
