from pathlib import Path

from optimizer_bench.profiles import load_profile, load_profiles_file, load_sweep


def test_load_sweep():
    root = Path(__file__).resolve().parents[1]
    profiles = load_sweep(root / "profiles" / "sweep.yaml", root / "profiles")
    names = {p.name for p in profiles}
    assert "balanceado" in names
    assert "sla_agresivo" in names


def test_load_single_profile_file():
    root = Path(__file__).resolve().parents[1]
    profiles = load_profiles_file(root / "profiles" / "balanceado.yaml")
    assert len(profiles) == 1
    assert profiles[0].name == "balanceado"


def test_profile_overrides():
    root = Path(__file__).resolve().parents[1]
    p = load_profile(root / "profiles" / "sla_agresivo.yaml")
    assert p.overrides.get("weightSla") == 4.0
