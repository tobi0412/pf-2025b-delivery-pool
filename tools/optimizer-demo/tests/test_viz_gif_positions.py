import json
from pathlib import Path

from viz_gif import interpolate_frames, load_position_frames


def _write_fixture(tmp_path: Path) -> Path:
    d = tmp_path / "local"
    d.mkdir()
    meta = {
        "schema_version": 1,
        "strategy": "local",
        "bounds": {
            "min_lat": -34.62,
            "max_lat": -34.59,
            "min_lon": -58.40,
            "max_lon": -58.37,
        },
    }
    (d / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    lines = [
        {
            "sim_min": 0.0,
            "riders": [{"rider_id": 1, "spec_key": "r0", "lat": -34.604, "lon": -58.382, "active_load": 0, "phase": "idle"}],
            "orders": [],
            "events": [],
        },
        {
            "sim_min": 0.25,
            "riders": [{"rider_id": 1, "spec_key": "r0", "lat": -34.603, "lon": -58.381, "active_load": 0, "phase": "idle"}],
            "orders": [],
            "events": [],
        },
    ]
    with (d / "frames.jsonl").open("w", encoding="utf-8") as fh:
        for row in lines:
            fh.write(json.dumps(row) + "\n")
    return d


def test_load_position_frames(tmp_path):
    d = _write_fixture(tmp_path)
    meta, frames = load_position_frames(d)
    assert meta["strategy"] == "local"
    assert len(frames) == 2


def test_interpolate_frames(tmp_path):
    d = _write_fixture(tmp_path)
    meta, frames = load_position_frames(d)
    dense = interpolate_frames(meta, frames, fps=5, watch_sec=2.0)
    assert len(dense) == 10
    mid = dense[5]["riders"][0]
    assert -34.604 < mid["lat"] < -34.603
