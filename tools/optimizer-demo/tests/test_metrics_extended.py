"""Tests de métricas nuevas: utilización, creación→entrega, espera-a-asignación."""

from __future__ import annotations

from scenario_builder import OrderSpec, ScenarioDef
from scenario_delivery_timing import collect_delivery_timing
from scenario_simulator import build_sim_world
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


class _FakeRouter:
    def route(self, a, b):
        return [a, b]

    def path_length_m(self, path):
        return 0.0 if len(path) < 2 else 1000.0

    def estimate_meters(self, a, b):
        return 1000.0


def _snapshot() -> ScenarioSnapshot:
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
            SnapshotOrder("o0", "b0", 10, -34.6, -58.38, -34.59, -58.37, 1000, "CARD", 30, 0, 100),
        ],
    )


def _run_world():
    scenario = ScenarioDef(name="t", orders=[OrderSpec("o0", 0, -34.59, -58.37, 1000, "CARD", 30)])
    world = build_sim_world(_snapshot(), scenario, _FakeRouter())
    world.mark_ready("o0")  # ready_at_sim_min = 0
    world.advance_to(5.0)  # 5 min idle (sin asignar)
    world.register_assignment("o0", 1)  # assigned_at_sim_min = 5
    world.advance_to(500.0)  # entrega
    return world, scenario


def test_busy_time_accumulates():
    world, _ = _run_world()
    assert world.busy_min_by_rider.get(1, 0.0) > 0.0


def test_timing_includes_new_metrics():
    world, scenario = _run_world()
    timing = collect_delivery_timing(world, scenario, wall_elapsed_sec=1.0)

    assert timing["mean_creation_to_delivered_min"] is not None
    assert timing["mean_creation_to_delivered_min"] > 0

    # ready=0, assigned=5 -> espera-a-asignación = 5 min
    assert timing["mean_ready_to_assigned_min"] == 5.0

    util = timing["mean_rider_utilization"]
    assert 0.0 < util <= 1.0
    # El rider estuvo ocioso los primeros 5 min, así que util < 1
    assert util < 1.0
