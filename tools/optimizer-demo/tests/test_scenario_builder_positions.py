from pathlib import Path

from scenario_builder import _from_dict, load_scenario


def test_default_position_sample_interval():
    path = Path(__file__).resolve().parents[1] / "scenarios" / "caba-small.yaml"
    scenario = load_scenario(path)
    assert scenario.position_sample_interval_sim_min == 0.25


def test_yaml_override():
    raw = {
        "name": "t",
        "position_sample_interval_sim_min": 0.5,
        "businesses": [],
        "riders": [],
        "orders": [],
    }
    scenario = _from_dict(raw)
    assert scenario.position_sample_interval_sim_min == 0.5
