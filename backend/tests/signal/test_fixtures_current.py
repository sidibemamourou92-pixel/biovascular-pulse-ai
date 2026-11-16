"""The browser engine is cross-validated against `reference.json`; that file must match the Python engine.

If this fails after a change to `app/signal`, run `make fixtures` and re-run the frontend tests.
"""

import importlib.util
import json
import math
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "generate_signal_fixtures.py"


def _load_generator():
    spec = importlib.util.spec_from_file_location("generate_signal_fixtures", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _assert_close(expected, actual, path="$"):
    if isinstance(expected, dict):
        assert isinstance(actual, dict), path
        assert expected.keys() == actual.keys(), f"{path}: keys differ"
        for key in expected:
            _assert_close(expected[key], actual[key], f"{path}.{key}")
    elif isinstance(expected, list):
        assert isinstance(actual, list), path
        assert len(expected) == len(actual), f"{path}: length {len(expected)} != {len(actual)}"
        for i, (e, a) in enumerate(zip(expected, actual, strict=True)):
            _assert_close(e, a, f"{path}[{i}]")
    elif isinstance(expected, float) and not isinstance(actual, bool):
        # Tolerance only for BLAS/LAPACK round-off differences between machines.
        assert math.isclose(expected, actual, rel_tol=1e-9, abs_tol=1e-9), f"{path}: {expected} != {actual}"
    else:
        assert expected == actual, f"{path}: {expected!r} != {actual!r}"


def test_committed_fixtures_match_current_engine():
    generator = _load_generator()
    if not generator.OUT.exists():
        pytest.skip("frontend fixtures not present (backend-only checkout)")
    committed = json.loads(generator.OUT.read_text())
    _assert_close(committed, json.loads(json.dumps(generator.build_fixtures())))
