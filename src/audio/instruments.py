"""Compatibility shim: the DSP library now lives in lumen/audio/dsp/instruments.py."""
import importlib.util as _ilu
import pathlib as _pl
_p = _pl.Path(__file__).resolve().parents[2] / "lumen" / "audio" / "dsp" / "instruments.py"
_spec = _ilu.spec_from_file_location("_lumen_dsp_instruments", _p)
_m = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_m)
globals().update({k: v for k, v in _m.__dict__.items() if not k.startswith("__")})
