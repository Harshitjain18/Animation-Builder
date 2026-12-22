"""Built-in score presets, resolved as `audio.score.pack = "preset:<name>"`.

Presets are ordinary score packs living in this directory: `<name>.py` exposing
`build_score(tl, cfg)`. Add a preset by dropping a module here and listing it in
`PRESETS` in lumen/audio/scorepack.py (a registry line, never a core edit).
"""
