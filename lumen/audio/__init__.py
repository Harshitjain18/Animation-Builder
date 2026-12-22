"""Lumen audio engine.

Subsystems
  tts/       TTS provider registry (flite, piper, kokoro, ... plugin providers)
  dsp/       procedural synthesis library (synth, instruments, sfx) — pure numpy/scipy
  voice.py   voice-content builder: TTS -> character chain -> 48 kHz stems + timing manifest
  scorepack.py  loader for project score packs (audio.score.pack)
  ambience.py   scene-driven ambience beds
  sfxevents.py  event -> sound-design registry
  mixer.py   voice bus, bus balance, dialogue-keyed ducking, premix
  master.py  two-pass EBU R128 master + loudness/waveform measurements
  build.py   CLI orchestrator: stems (float64 cache) -> mix -> master -> report
"""
import os as _os
import sys as _sys

_DSP = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'dsp')
if _DSP not in _sys.path:
    _sys.path.insert(0, _DSP)
