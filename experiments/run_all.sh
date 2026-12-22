#!/usr/bin/env bash
# Re-run every experiment that backs the claims in docs/RESEARCH.md and docs/SYSTEM_PLAN.md.
# Takes roughly 16-21 minutes on the reference machine (headless-Chrome benchmarks, the
# ASR bake-off, the render v2 bench and the full-video A/V decode dominate). Every script
# writes JSON only to out/experiments/; audio_determinism.py rebuilds out/audio three
# times (fresh, cached, cached) and leaves it on the cached-stem path, matching how the
# final film's audio was built (legacy v1 experiment). audio_determinism_v2.py and
# exp_legacy_parity.py work in scratch trees and leave out/ and out/signal untouched.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1/13 SVG profile (Node only) =="
node experiments/exp_svg_profile.mjs > /tmp/lumen_exp_svg.log

echo "== 2/13 TTS voices + mastered stem metrics =="
python3 experiments/exp_tts_voices.py > /tmp/lumen_exp_tts.log

echo "== 3/13 dialogue ducking A/B =="
python3 experiments/exp_ducking.py > /tmp/lumen_exp_duck.log

echo "== 4/13 visual determinism across two fresh Chrome processes =="
node experiments/exp_determinism.mjs

echo "== 5/13 audio determinism: legacy full voice + soundtrack rebuild =="
python3 experiments/exp_audio_determinism.py

echo "== 6/13 system-font dependency of text frames =="
python3 experiments/exp_font_dependency.py

echo "== 7/13 render benchmark: per-shot cost, formats, effects ablation =="
node experiments/exp_render_bench.mjs

echo "== 8/13 worker scaling on skyReveal (41–43s) =="
node experiments/exp_worker_scaling.mjs

echo "== 9/13 A/V sync: decoded-frame transitions vs audio onsets =="
python3 experiments/exp_av_sync.py

echo "== 10/13 voice bake-off: Flite vs Piper vs Kokoro + ASR WER =="
python3 experiments/exp_voice_bakeoff.py

echo "== 11/13 render engine v2 vs legacy: scheduler, sinks, equivalence =="
node experiments/exp_render_v2_bench.mjs

echo "== 12/13 audio determinism v2: fresh vs float64-cached stems (Signal) =="
python3 experiments/exp_audio_determinism_v2.py

echo "== 13/13 legacy parity: v2 rebuild of The Last Light vs published out/ =="
python3 experiments/exp_legacy_parity.py

# refresh the projection block now that out/reports/render_final.json and out/experiments/av_sync.json exist
node experiments/exp_svg_profile.mjs > /tmp/lumen_exp_svg.log

echo "done -> out/experiments/"
ls -la out/experiments/
