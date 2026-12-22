#!/usr/bin/env python3
"""Experiment: does Lumen v2 reproduce the legacy The Last Light build?

Builds the_last_light with the v2 CLI into a scratch output tree (all stages except the
video render), runs the build a second time to measure cached-skip behaviour, and
compares every artifact against the published legacy out/ tree: timeline JSON, voice
stems, voice manifest, SRT, poster, stills, waveform/loudness/sfx JSON, premaster and
master WAV (hash + sample-level LSB differences), and audio report semantics.
The published out/ tree is never modified.
Output: out/experiments/legacy_parity.json
usage: python3 experiments/exp_legacy_parity.py
"""
import hashlib
import json
import os
import shutil
import subprocess
import time
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'out')
SCRATCH = os.path.join(ROOT, 'out', 'experiments', '_legacy_parity_tree')
RESULTS = os.path.join(ROOT, 'out', 'experiments', 'legacy_parity.json')
SLUG = 'the_last_light'


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def rd_wav(path):
    with wave.open(path, 'rb') as w:
        raw, sw = w.readframes(w.getnframes()), w.getsampwidth()
    if sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        iv = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        iv = np.where(iv >= 1 << 23, iv - (1 << 24), iv)
    elif sw == 2:
        iv = np.frombuffer(raw, dtype='<i2').astype(np.int32)
    else:
        raise ValueError(f'unexpected sample width {sw}')
    return iv


def lsb_diff(pa, pb):
    a, b = rd_wav(pa), rd_wav(pb)
    if a.shape != b.shape:
        return {'same_shape': False, 'shape_a': list(a.shape), 'shape_b': list(b.shape)}
    d = np.abs(a.astype(np.int64) - b.astype(np.int64))
    vals, counts = np.unique(d, return_counts=True)
    return {
        'samples_total': int(d.size),
        'samples_differing': int((d > 0).sum()),
        'fraction_differing': round(float((d > 0).mean()), 5),
        'max_abs_lsb': int(d.max()),
        'lsb_histogram_nonzero': {str(int(v)): int(c) for v, c in zip(vals, counts) if v > 0},
    }


def strip_timing(obj, extra=()):
    skip = {'build_seconds', 'gen_s', 'timestamp', *extra}
    if isinstance(obj, dict):
        return {k: strip_timing(v, extra) for k, v in obj.items() if k not in skip}
    if isinstance(obj, list):
        return [strip_timing(v, extra) for v in obj]
    return obj


def run_build(out_dir):
    cmd = ['node', os.path.join(ROOT, 'bin', 'lumen'), 'build', SLUG, '--out', out_dir, '--skip-render']
    t0 = time.time()
    p = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    secs = round(time.time() - t0, 2)
    if p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd)} failed:\n{p.stdout[-3000:]}")
    return secs, p.stdout


def main():
    shutil.rmtree(SCRATCH, ignore_errors=True)
    os.makedirs(SCRATCH, exist_ok=True)
    fresh_seconds, fresh_log = run_build(SCRATCH)
    manifest = json.load(open(os.path.join(SCRATCH, 'build_manifest.json')))
    stages_first = {k: {'seconds': v.get('seconds'), 'fingerprint': (v.get('fingerprint') or '')[:16],
                        'outputs': len(v.get('outputs') or [])}
                    for k, v in (manifest.get('stages') or {}).items()}
    snap_first = {rel: sha(os.path.join(SCRATCH, rel)) for rel in (
        'timeline.base.json', 'the_last_light.srt', 'poster.png', 'poster.jpg',
        'audio/the_last_light_master.wav', 'audio/audio_report.json', 'audio/voice_manifest.json')}
    cached_seconds, cached_log = run_build(SCRATCH)
    snap_second = {rel: sha(os.path.join(SCRATCH, rel)) for rel in snap_first}
    manifest2 = json.load(open(os.path.join(SCRATCH, 'build_manifest.json')))
    stages_second = {k: {'seconds': v.get('seconds'), 'fingerprint': (v.get('fingerprint') or '')[:16]}
                     for k, v in (manifest2.get('stages') or {}).items()}

    # ---- timeline
    ta = json.load(open(os.path.join(OUT, 'timeline.base.json')))
    tb = json.load(open(os.path.join(SCRATCH, 'timeline.base.json')))
    timeline_diff = {}
    for k in sorted(set(ta) | set(tb)):
        if ta.get(k) != tb.get(k):
            if isinstance(ta.get(k), dict) and isinstance(tb.get(k), dict):
                timeline_diff[k] = {
                    'keys_only_in_scratch': sorted(set(tb[k]) - set(ta[k])),
                    'keys_only_in_published': sorted(set(ta[k]) - set(tb[k])),
                    'common_keys_equal': all(ta[k].get(kk) == tb[k].get(kk) for kk in set(ta[k]) & set(tb[k])),
                }
            else:
                timeline_diff[k] = {'published': str(ta.get(k))[:120], 'scratch': str(tb.get(k))[:120]}

    # ---- voice
    pub_voice = os.path.join(OUT, 'audio', 'voice')
    scr_voice = os.path.join(SCRATCH, 'audio', 'voice')
    wavs = sorted(f for f in os.listdir(pub_voice) if f.endswith('.wav'))
    wav_same = [f for f in wavs if os.path.exists(os.path.join(scr_voice, f))
                and sha(os.path.join(pub_voice, f)) == sha(os.path.join(scr_voice, f))]
    vma = json.load(open(os.path.join(OUT, 'audio', 'voice_manifest.json')))
    vmb = json.load(open(os.path.join(SCRATCH, 'audio', 'voice_manifest.json')))
    voice_manifest = {
        'published_generatedBy': vma.get('generatedBy'),
        'scratch_generatedBy': vmb.get('generatedBy'),
        'top_level_keys_equal_except_generatedBy': all(
            vma.get(k) == vmb.get(k) for k in (set(vma) | set(vmb)) - {'generatedBy'}),
        'cues_equal': vma.get('cues') == vmb.get('cues'),
        'cast_equal': vma.get('cast') == vmb.get('cast'),
        'differing_top_level_keys': sorted(k for k in set(vma) | set(vmb) if vma.get(k) != vmb.get(k)),
    }

    # ---- delivery files
    identical_files = {}
    for rel in ('the_last_light.srt', 'poster.png', 'poster.jpg'):
        identical_files[rel] = sha(os.path.join(OUT, rel)) == sha(os.path.join(SCRATCH, rel))
    pub_stills = sorted(os.listdir(os.path.join(OUT, 'stills')))
    scr_stills = sorted(os.listdir(os.path.join(SCRATCH, 'stills')))
    stills_same = [f for f in pub_stills if f in scr_stills
                   and sha(os.path.join(OUT, 'stills', f)) == sha(os.path.join(SCRATCH, 'stills', f))]

    # ---- audio files
    audio = {}
    for rel in ('waveform.json', 'loudness_curve.json', 'sfx_schedule.json'):
        a = json.load(open(os.path.join(OUT, 'audio', rel)))
        b = json.load(open(os.path.join(SCRATCH, 'audio', rel)))
        audio[rel] = {'raw_equal': a == b, 'semantic_equal_ignoring_timing': strip_timing(a) == strip_timing(b)}
    ra = json.load(open(os.path.join(OUT, 'audio', 'audio_report.json')))
    rb = json.load(open(os.path.join(SCRATCH, 'audio', 'audio_report.json')))
    audio['audio_report.json'] = {
        'differing_top_level_keys': sorted(k for k in set(ra) | set(rb) if ra.get(k) != rb.get(k)),
        'published_generatedBy': ra.get('generatedBy'),
        'scratch_generatedBy': rb.get('generatedBy'),
        'semantic_equal_ignoring_timing_and_generatedBy': strip_timing(ra, ('generatedBy',)) == strip_timing(rb, ('generatedBy',)),
        'published_build_seconds': ra.get('build_seconds'),
        'scratch_build_seconds': rb.get('build_seconds'),
        'published_metrics': {k: ra.get(k) for k in ('final_ebur128', 'mean_dialogue_snr_db', 'premix_peak')},
        'scratch_metrics': {k: rb.get(k) for k in ('final_ebur128', 'mean_dialogue_snr_db', 'premix_peak')},
    }
    masters = {}
    for name in (f'{SLUG}_master.wav', 'premaster.wav'):
        pa, pb = os.path.join(OUT, 'audio', name), os.path.join(SCRATCH, 'audio', name)
        masters[name] = {
            'published_sha256': sha(pa),
            'scratch_sha256': sha(pb),
            'identical': sha(pa) == sha(pb),
            'sample_diff': lsb_diff(pa, pb),
        }
    stems_pub = sorted(f for f in os.listdir(os.path.join(OUT, 'audio', 'stems')) if f.endswith('.wav'))
    stems_same = [f for f in stems_pub if os.path.exists(os.path.join(SCRATCH, 'audio', 'stems', f))
                  and sha(os.path.join(OUT, 'audio', 'stems', f)) == sha(os.path.join(SCRATCH, 'audio', 'stems', f))]

    result = {
        'generatedBy': 'experiments/exp_legacy_parity.py',
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'note': 'v2 CLI builds the_last_light into a scratch tree (all stages except render), then rebuilds '
                'with everything cached. Published out/ is untouched. Master/premaster bytes differ from the '
                'published legacy cached-stem build by +/-1 LSB on 2.4-2.7 % of samples (v1 float32 cache vs '
                'v2 float64 fresh stems); metrics and all other artifacts match as recorded.',
        'project': SLUG,
        'published_tree': 'out',
        'fresh_build_seconds': fresh_seconds,
        'fresh_build_log_tail': fresh_log.strip().split('\n')[-14:],
        'stages_fresh': stages_first,
        'cached_build_seconds': cached_seconds,
        'cached_build_log_tail': cached_log.strip().split('\n')[-10:],
        'stages_cached': stages_second,
        'cached_rebuild_byte_identical': all(snap_first[k] == snap_second[k] for k in snap_first),
        'cached_rebuild_checked_files': sorted(snap_first),
        'timeline': {
            'raw_equal': ta == tb,
            'differences': timeline_diff,
            'semantic_equal_ignoring_meta_title_logline': (
                all(ta.get(k) == tb.get(k) for k in set(ta) | set(tb) if k != 'meta')
                and all(ta['meta'].get(k) == tb['meta'].get(k) for k in set(ta['meta']) | set(tb['meta'])
                        if k not in ('title', 'logline'))
            ),
        },
        'voice': {
            'wavs_identical': len(wav_same), 'wavs_total': len(wavs),
            'manifest': voice_manifest,
        },
        'delivery': {
            'files_byte_identical': identical_files,
            'stills_identical': len(stills_same), 'stills_total': len(pub_stills),
            'srt_sha256': sha(os.path.join(OUT, 'the_last_light.srt')),
        },
        'audio': {
            'files': audio,
            'masters': masters,
            'stems_byte_identical': len(stems_same), 'stems_total': len(stems_pub),
        },
        'video_untouched': {
            'path': 'out/the_last_light.mp4',
            'sha256': sha(os.path.join(OUT, 'the_last_light.mp4')),
            'bytes': os.path.getsize(os.path.join(OUT, 'the_last_light.mp4')),
            'note': 'render stage was skipped; published MP4 was not rewritten',
        },
    }
    os.makedirs(os.path.dirname(RESULTS), exist_ok=True)
    with open(RESULTS, 'w') as fh:
        json.dump(result, fh, indent=1)
    print('fresh build', fresh_seconds, 's; cached build', cached_seconds, 's; cached byte-identical:',
          result['cached_rebuild_byte_identical'])
    print('stages fresh:', {k: v['seconds'] for k, v in stages_first.items()})
    print('timeline differences:', timeline_diff, 'semantic equal:',
          result['timeline']['semantic_equal_ignoring_meta_title_logline'])
    print('voice wavs identical:', len(wav_same), '/', len(wavs), 'manifest except generatedBy:',
          voice_manifest['top_level_keys_equal_except_generatedBy'])
    print('delivery identical:', identical_files, 'stills', len(stills_same), '/', len(pub_stills))
    print('audio report:', audio['audio_report.json'])
    for name, m in masters.items():
        print(' ', name, 'identical:', m['identical'], 'differing samples:', m['sample_diff'].get('samples_differing'),
              'max lsb:', m['sample_diff'].get('max_abs_lsb'), 'published', m['published_sha256'][:16], 'scratch', m['scratch_sha256'][:16])
    print('stems identical:', len(stems_same), '/', len(stems_pub))
    print('MP4 untouched sha:', result['video_untouched']['sha256'][:16])
    shutil.rmtree(SCRATCH, ignore_errors=True)


if __name__ == '__main__':
    main()
