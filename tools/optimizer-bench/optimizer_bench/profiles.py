"""Carga de perfiles nombrados y sweep."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List

import yaml


@dataclass
class TuningProfile:
    name: str
    description: str
    overrides: Dict[str, Any]


def load_profile(path: Path) -> TuningProfile:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    name = data.get("name") or path.stem
    return TuningProfile(
        name=name,
        description=str(data.get("description", "")),
        overrides=dict(data.get("overrides") or {}),
    )


def load_sweep(sweep_path: Path, profiles_dir: Path) -> List[TuningProfile]:
    data = yaml.safe_load(sweep_path.read_text(encoding="utf-8")) or {}
    names = data.get("profiles") or []
    profiles: List[TuningProfile] = []
    for n in names:
        p = profiles_dir / f"{n}.yaml"
        if not p.is_file():
            raise FileNotFoundError(f"perfil no encontrado: {p}")
        profiles.append(load_profile(p))
    return profiles


def _is_sweep_document(data: Any, path: Path) -> bool:
    """sweep.yaml tiene lista `profiles:`; balanceado.yaml tiene `overrides` / `name`."""
    if not isinstance(data, dict):
        return False
    if "profiles" in data and isinstance(data.get("profiles"), list):
        return True
    if "overrides" in data or ("name" in data and "profiles" not in data):
        return False
    return path.stem in ("sweep",)


def load_profiles_file(path: Path) -> List[TuningProfile]:
    """
    Acepta sweep (`profiles/sweep.yaml`) o un perfil suelto (`profiles/balanceado.yaml`).
    """
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    if _is_sweep_document(data, path):
        return load_sweep(path, path.parent)
    return [load_profile(path)]
