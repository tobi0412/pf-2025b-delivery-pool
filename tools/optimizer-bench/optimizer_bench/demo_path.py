"""Añade tools/optimizer-demo al sys.path para reutilizar módulos REST."""

from __future__ import annotations

import sys
from pathlib import Path

_DEMO_ROOT = Path(__file__).resolve().parents[2] / "optimizer-demo"


def ensure_demo_on_path() -> Path:
    demo = str(_DEMO_ROOT)
    if demo not in sys.path:
        sys.path.insert(0, demo)
    return _DEMO_ROOT
