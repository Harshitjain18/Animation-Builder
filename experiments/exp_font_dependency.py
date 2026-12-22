#!/usr/bin/env python3
"""Experiment: how much does the film depend on system-installed fonts?

The film's title card, end card and subtitles use system font stacks ('Lato', 'C059',
'Liberation Serif', 'DejaVu Sans'). This renders the same generated SVG/HTML frames in
headless Chrome under three fontconfig environments (default, fonts other than Lato/C059,
and no fonts at all) and reports pixel differences. Non-text control frame included.
Output: out/experiments/font_dependency.json (+ PNGs in out/experiments/fonts/).
usage: python3 experiments/exp_font_dependency.py
"""
import glob
import json
import os
import shutil
import subprocess
import tempfile

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'out', 'experiments')
PNG_DIR = os.path.join(OUT, 'fonts')
CHROME = '/usr/bin/google-chrome'
TIMES = [
    ('subtitle_c01', 2.5, 'subtitle text (Lato 600)'),
    ('endcard_77', 77.0, 'end-card title + credits (Lato 600 / C059 700)'),
    ('sky_control_45', 45.0, 'control: no text in frame'),
]

FONTCONF = """<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>{d}</dir>
  <cachedir>{c}</cachedir>
</fontconfig>
"""


def make_env_configs(tmp):
    # 1) typical Linux box without Lato/C059: DejaVu + Liberation Serif only
    dv = os.path.join(tmp, 'dejavu_only')
    os.makedirs(dv, exist_ok=True)
    srcs = glob.glob('/usr/share/fonts/truetype/dejavu/DejaVu*.ttf') + glob.glob('/usr/share/fonts/truetype/liberation/LiberationSerif-*.ttf')
    for s in srcs:
        os.symlink(s, os.path.join(dv, os.path.basename(s)))
    conf_dv = os.path.join(tmp, 'dejavu.conf')
    cache_dv = os.path.join(tmp, 'cache_dv')
    os.makedirs(cache_dv, exist_ok=True)
    with open(conf_dv, 'w') as fh:
        fh.write(FONTCONF.format(d=dv, c=cache_dv))

    # 2) no fonts at all
    empty = os.path.join(tmp, 'empty')
    os.makedirs(empty, exist_ok=True)
    conf_empty = os.path.join(tmp, 'empty.conf')
    cache_empty = os.path.join(tmp, 'cache_empty')
    os.makedirs(cache_empty, exist_ok=True)
    with open(conf_empty, 'w') as fh:
        fh.write(FONTCONF.format(d=empty, c=cache_empty))
    return {'no_lato_c059': conf_dv, 'no_fonts': conf_empty}


def render_html(t, path):
    code = (
        "import fs from 'fs';"
        "import { loadTimeline } from './tools/timeline.js';"
        "import { renderFrameHtml } from './src/film/render.js';"
        "const tl = loadTimeline();"
        f"fs.writeFileSync({json.dumps(path)}, renderFrameHtml({t}, tl, {{}}));"
    )
    p = subprocess.run(['node', '--input-type=module', '-e', code], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr[-1500:])


def shoot(html, png, fontconf=None):
    env = dict(os.environ)
    if fontconf:
        env['FONTCONFIG_FILE'] = fontconf
    env.pop('FONTCONFIG_PATH', None)
    cmd = [CHROME, '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars',
           '--force-color-profile=srgb', '--window-size=1920,1080', '--virtual-time-budget=1500',
           f'--screenshot={png}', 'file://' + html]
    p = subprocess.run(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=90)
    if not os.path.exists(png):
        raise RuntimeError(f'chrome produced no screenshot for {fontconf}: {p.stderr[-800:]}')


def diff(a_path, b_path):
    a = np.asarray(Image.open(a_path).convert('RGB')).astype(np.int16)
    b = np.asarray(Image.open(b_path).convert('RGB')).astype(np.int16)
    if a.shape != b.shape:
        return {'same_shape': False, 'shape_a': list(a.shape), 'shape_b': list(b.shape)}
    d = np.abs(a - b).max(axis=2)
    mask = d > 0
    ys, xs = np.where(mask)
    return {
        'same_shape': True,
        'identical_bytes': open(a_path, 'rb').read() == open(b_path, 'rb').read(),
        'differing_pixels': int(mask.sum()),
        'differing_fraction': round(float(mask.mean()), 5),
        'mean_abs_diff_all_pixels': round(float(d.mean()), 4),
        'max_channel_diff': int(d.max()),
        'diff_bbox_xyxy': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())] if len(xs) else None,
    }


def main():
    os.makedirs(PNG_DIR, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='lumen_fonts_')
    try:
        confs = make_env_configs(tmp)
        rows = []
        for label, t, desc in TIMES:
            html = os.path.join(tmp, f'{label}.html')
            render_html(t, html)
            paths = {'default': os.path.join(PNG_DIR, f'{label}_default.png')}
            shoot(html, paths['default'])
            for variant, conf in confs.items():
                p = os.path.join(PNG_DIR, f'{label}_{variant}.png')
                shoot(html, p, conf)
                paths[variant] = p
            row = {'label': label, 't': t, 'description': desc, 'variants': {}}
            for variant in confs:
                row['variants'][variant] = diff(paths['default'], paths[variant])
            rows.append(row)
            print(label, {k: (v['differing_pixels'], v['max_channel_diff']) for k, v in row['variants'].items()})

        fonts_on_system = {}
        for fam in ('Lato', 'C059', 'Liberation Serif', 'DejaVu Sans'):
            p = subprocess.run(['fc-match', '-f', '%{file}', fam], stdout=subprocess.PIPE, text=True)
            fonts_on_system[fam] = p.stdout.strip()
        result = {
            'generatedBy': 'experiments/exp_font_dependency.py',
            'note': 'Headless Chrome (--headless=new --screenshot) renders the generated HTML through three '
                    'fontconfig environments. no_lato_c059 = only DejaVu + Liberation Serif installed; '
                    'no_fonts = empty font directory. Byte differences come from text rasterisation; the '
                    'non-text control frame is identical in every environment.',
            'chrome': subprocess.run([CHROME, '--version'], stdout=subprocess.PIPE, text=True).stdout.strip(),
            'system_font_matches': fonts_on_system,
            'rows': rows,
            'summary': {
                'control_identical_no_lato_c059': rows[2]['variants']['no_lato_c059']['identical_bytes'],
                'control_identical_no_fonts': rows[2]['variants']['no_fonts']['identical_bytes'],
                'subtitle_diff_px_no_lato_c059': rows[0]['variants']['no_lato_c059']['differing_pixels'],
                'endcard_diff_px_no_lato_c059': rows[1]['variants']['no_lato_c059']['differing_pixels'],
            },
        }
        with open(os.path.join(OUT, 'font_dependency.json'), 'w') as fh:
            json.dump(result, fh, indent=1)
        print('wrote out/experiments/font_dependency.json')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
