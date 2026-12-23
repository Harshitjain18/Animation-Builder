#!/usr/bin/env bash
# Re-run every experiment that backs the claims in docs/RESEARCH.md, docs/SYSTEM_PLAN.md
# and design_philosophy.md. Takes roughly 17-24 minutes on the reference machine
# (headless-Chrome benchmarks, the ASR bake-off, the render v2 bench and the full-video
# A/V decode dominate). Every script writes JSON only to out/experiments/;
# audio_determinism.py rebuilds out/audio three times (fresh, cached, cached) and leaves
# it on the cached-stem path, matching how the final film's audio was built (legacy v1
# experiment). audio_determinism_v2.py and exp_legacy_parity.py work in scratch trees and
# leave out/ and out/signal untouched. exp_creative_layer.mjs requires the already-built
# out/afterglow/ demo (node bin/lumen build afterglow --strict-check) and re-runs its
# cached build + strict check. exp_phase2_craft.mjs requires the already-built
# out/afterglow/ and out/paper_lanterns/ projects (both built with --strict-check);
# it re-runs Afterglow's cached build, writes an animatic preview under
# out/afterglow/animatic/, and never overwrites published legacy artifacts.
# exp_phase3_episode.mjs requires the already-built out/paper_lanterns_ep1/ pilot
# (node bin/lumen build paper_lanterns_ep1 --strict-check --workers 2 --streaming);
# it re-runs strict checks, a cached rebuild and a tiny MuxGuard mux without rewriting
# published legacy artifacts. exp_threejs_eval.mjs uses a recorded repo/skill snapshot
# plus a local headless-Chrome WebGL probe; it installs nothing.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1/18 SVG profile (Node only) =="
node experiments/exp_svg_profile.mjs > /tmp/lumen_exp_svg.log

echo "== 2/18 TTS voices + mastered stem metrics =="
python3 experiments/exp_tts_voices.py > /tmp/lumen_exp_tts.log

echo "== 3/18 dialogue ducking A/B =="
python3 experiments/exp_ducking.py > /tmp/lumen_exp_duck.log

echo "== 4/18 visual determinism across two fresh Chrome processes =="
node experiments/exp_determinism.mjs

echo "== 5/18 audio determinism: legacy full voice + soundtrack rebuild =="
python3 experiments/exp_audio_determinism.py

echo "== 6/18 system-font dependency of text frames =="
python3 experiments/exp_font_dependency.py

echo "== 7/18 render benchmark: per-shot cost, formats, effects ablation =="
node experiments/exp_render_bench.mjs

echo "== 8/18 worker scaling on skyReveal (41–43s) =="
node experiments/exp_worker_scaling.mjs

echo "== 9/18 A/V sync: decoded-frame transitions vs audio onsets =="
python3 experiments/exp_av_sync.py

echo "== 10/18 voice bake-off: Flite vs Piper vs Kokoro + ASR WER =="
python3 experiments/exp_voice_bakeoff.py

echo "== 11/18 render engine v2 vs legacy: scheduler, sinks, equivalence =="
node experiments/exp_render_v2_bench.mjs

echo "== 12/18 audio determinism v2: fresh vs float64-cached stems (Signal) =="
python3 experiments/exp_audio_determinism_v2.py

echo "== 13/18 legacy parity: v2 rebuild of The Last Light vs published out/ =="
python3 experiments/exp_legacy_parity.py

echo "== 14/18 creative layer: kit, anime pack, score preset, scaffold, Afterglow, core tests =="
node experiments/exp_creative_layer.mjs

echo "== 15/18 Phase 2 craft: timing, acting, backdrops, staging, Fountain, animatic, scores, pilot =="
node experiments/exp_phase2_craft.mjs > /tmp/lumen_exp_phase2_craft.log

echo "== 16/18 Phase 3 episode pilot: compiler, layout, MuxGuard, strict check, cached build, legacy guard =="
node experiments/exp_phase3_episode.mjs > /tmp/lumen_exp_phase3_episode.log

echo "== 17/18 Three.js viability + procedural craft/skills survey (snapshot + local WebGL probe) =="
node experiments/exp_threejs_eval.mjs > /tmp/lumen_exp_threejs_eval.log

# refresh the projection block now that out/reports/render_final.json and out/experiments/av_sync.json exist
node experiments/exp_svg_profile.mjs > /tmp/lumen_exp_svg.log

echo "== 18/18 Modularity/purity audit of anime pack (static, no build) =="
node experiments/exp_modularity_audit.mjs

echo "done -> out/experiments/"
ls -la out/experiments/
