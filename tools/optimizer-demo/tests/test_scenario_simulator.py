"""Tests del motor de simulación (sin API)."""

from __future__ import annotations

from decimal import Decimal

from scenario_builder import OrderSpec, ScenarioDef
from scenario_simulator import MotionParams, build_sim_world
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


class _FakeRouter:
    def route(self, a, b):
        return [a, b]

    def path_length_m(self, path):
        if len(path) < 2:
            return 0.0
        return 1000.0


def _minimal_snapshot() -> ScenarioSnapshot:
    return ScenarioSnapshot(
        snapshot_id="t",
        scenario_name="t",
        pool_id=1,
        pool_center_lat=-34.6,
        pool_center_lon=-58.38,
        operation_radius_meters=50_000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b0", 10, -34.6, -58.38)],
        riders=[SnapshotRider("r0", 1, -34.601, -58.381, 0, 500_000)],
        orders=[
            SnapshotOrder(
                "o0", "b0", 10, -34.6, -58.38, -34.59, -58.37, 1000, "CARD", 30, 0, 100
            ),
        ],
    )


def test_advance_trip_reaches_delivered():
    scenario = ScenarioDef(name="t", orders=[OrderSpec("o0", 0, -34.59, -58.37, 1000, "CARD", 30)])
    snap = _minimal_snapshot()
    world = build_sim_world(snap, scenario, _FakeRouter())
    world.mark_ready("o0")
    world.register_assignment("o0", 1)
    world.advance_to(500.0)
    assert world.orders["o0"].status == "DELIVERED"
    rider = world.riders[1]
    assert rider.current_trip is None


def test_motion_params_from_scenario():
    scenario = ScenarioDef(name="t", rider_speed_kmh=30, pickup_stop_seconds=60)
    m = MotionParams.from_scenario(scenario)
    assert m.rider_speed_kmh == 30
    assert m.pickup_stop_min == 1.0
