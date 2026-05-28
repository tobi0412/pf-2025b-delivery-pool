"""Tests de métricas de tiempo de entrega."""

from __future__ import annotations

from scenario_builder import ScenarioDef
from scenario_delivery_timing import collect_delivery_timing, format_duration_minutes
from scenario_simulator import SimOrder, SimWorld, build_sim_world
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


def _minimal_world() -> SimWorld:
    scenario = ScenarioDef(name="t", orders=[], ready_time_scale=0.1)
    snap = ScenarioSnapshot(
        snapshot_id="x",
        scenario_name="t",
        pool_id=1,
        pool_center_lat=-34.6,
        pool_center_lon=-58.4,
        operation_radius_meters=5000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b1", 1, -34.6, -58.4)],
        riders=[SnapshotRider("r1", 1, -34.6, -58.4, 0, 500)],
        orders=[
            SnapshotOrder(
                "o1", "b1", 1, -34.61, -58.41, -34.62, -58.42, 100, "CARD", 30, 0, 10
            ),
        ],
    )
    from conftest import mock_geoapify_router

    world = build_sim_world(snap, scenario, mock_geoapify_router())
    o = world.orders["o1"]
    o.ready_at_sim_min = 10.0
    o.delivered_at_sim_min = 35.5
    o.status = "DELIVERED"
    world.sim_min = 40.0
    return world, scenario


def test_format_duration_minutes():
    assert format_duration_minutes(25.5) == "25 min 30 s"
    assert format_duration_minutes(65) == "1 h 5 min"
    assert format_duration_minutes(0.5) == "30 s"


def test_collect_delivery_timing():
    world, scenario = _minimal_world()
    timing = collect_delivery_timing(world, scenario, wall_elapsed_sec=12.3)
    assert timing["wall_elapsed_sec"] == 12.3
    assert timing["delivered_count"] == 1
    assert timing["mean_ready_to_delivered_min"] == 25.5
    assert len(timing["orders"]) == 1
    assert timing["orders"][0]["ready_to_delivered_min"] == 25.5
