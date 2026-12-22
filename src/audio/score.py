"""Compatibility shim: the film's score pack lives in projects/the_last_light/score.py."""
import importlib.util
import pathlib

_p = pathlib.Path(__file__).resolve().parents[2] / "projects" / "the_last_light" / "score.py"
_spec = importlib.util.spec_from_file_location("lumen_project_the_last_light_score", _p)
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)

build_score = _mod.build_score
DUR = _mod.DUR
BEAT = _mod.BEAT
