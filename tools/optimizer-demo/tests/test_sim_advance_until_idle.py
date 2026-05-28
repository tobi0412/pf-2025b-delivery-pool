"""Reloj simulado termina al completar entregas activas."""

from __future__ import annotations

from scenario_builder import ScenarioDef
from scenario_simulator import TripPhase, build_sim_world
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


def test_advance_until_deliveries_complete_stops_at_delivery():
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
        riders=[SnapshotRider("r1", 1, -34.6, -58.4, 0, 500_000)],
        orders=[
            SnapshotOrder(
                "o1", "b1", 1, -34.61, -58.41, -34.62, -58.42, 100, "CARD", 30, 0, 10
            ),
        ],
    )
    from conftest import mock_geoapify_router

    world = build_sim_world(snap, scenario, mock_geoapify_router())
    world.mark_ready("o1")
    world.register_assignment("o1", 1, order_id=10)
    assert world.has_active_deliveries()

    end = world.advance_until_deliveries_complete(step_min=1.0, max_extra_min=60.0)
    assert not world.has_active_deliveries()
    assert world.orders["o1"].status == "DELIVERED"
    assert world.orders["o1"].delivered_at_sim_min is not None
    assert end == world.orders["o1"].delivered_at_sim_min
    assert end < 87.0 + 120.0
