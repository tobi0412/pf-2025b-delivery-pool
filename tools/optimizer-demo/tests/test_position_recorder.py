import json
from pathlib import Path

import pytest

from conftest import mock_geoapify_router
from position_recorder import PositionRecorder
from scenario_builder import BusinessSpec, OrderSpec, RiderSpec, ScenarioDef
from scenario_simulator import build_sim_world
from scenario_timeline import scenario_clock_from
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


@pytest.fixture
def mini_world(tmp_path):
    scenario = ScenarioDef(
        name="mini",
        businesses=[BusinessSpec("b0", "B", -34.602, -58.38)],
        riders=[RiderSpec("r0", -34.604, -58.382, 0)],
        orders=[
            OrderSpec("o0", 0, -34.60, -58.377, 1000, "CARD", 10, ready_at_minutes=0),
        ],
        position_sample_interval_sim_min=0.25,
    )
    snap = ScenarioSnapshot(
        snapshot_id="s1",
        scenario_name="mini",
        pool_id=1,
        pool_center_lat=-34.6037,
        pool_center_lon=-58.3816,
        operation_radius_meters=50_000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b0", 1, -34.602, -58.38)],
        riders=[SnapshotRider("r0", 1, -34.604, -58.382, 0, 500_000)],
        orders=[
            SnapshotOrder("o0", "b0", 1, -34.602, -58.38, -34.60, -58.377, 1000, "CARD", 10),
        ],
    )
    router = mock_geoapify_router()
    world = build_sim_world(snap, scenario, router)
    clock = scenario_clock_from(scenario)
    out = tmp_path / "local"
    rec = PositionRecorder(
        out, strategy="local", scenario=scenario, snapshot=snap, clock=clock
    )
    rec.attach(world)
    return world, rec, out


def test_records_frame_on_advance(mini_world):
    world, rec, out = mini_world
    world.advance_to(0.25)
    rec.close(world)
    frames_path = out / "frames.jsonl"
    assert frames_path.is_file()
    lines = frames_path.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) >= 1
    row = json.loads(lines[0])
    assert row["sim_min"] == 0.25
    assert "riders" in row and "orders" in row
    meta = json.loads((out / "meta.json").read_text(encoding="utf-8"))
    assert meta["schema_version"] == 1
    assert meta["strategy"] == "local"
    assert meta["frame_count"] == len(lines)


def test_two_frames_for_half_minute(mini_world):
    world, rec, out = mini_world
    world.advance_to(0.5)
    rec.close(world)
    lines = (out / "frames.jsonl").read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) == 2
    assert json.loads(lines[0])["sim_min"] == 0.25
    assert json.loads(lines[1])["sim_min"] == 0.5
