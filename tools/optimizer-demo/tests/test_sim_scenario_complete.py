"""Escenario simulado corre hasta DELIVERED en todos los pedidos."""

from __future__ import annotations

from scenario_builder import ScenarioDef
from scenario_simulator import build_sim_world, run_incremental_assign
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


def _mini_snap(*, riders: int = 2) -> ScenarioSnapshot:
    rs = [
        SnapshotRider(f"r{i}", i + 1, -34.604 + i * 0.001, -58.382, 100_000, 500_000)
        for i in range(riders)
    ]
    orders = [
        SnapshotOrder(
            f"o{i}",
            "b0",
            1,
            -34.602,
            -58.381,
            -34.600 + i * 0.001,
            -58.379,
            100.0,
            "CARD",
            30,
            0,
            10 + i,
        )
        for i in range(6)
    ]
    return ScenarioSnapshot(
        snapshot_id="x",
        scenario_name="t",
        pool_id=1,
        pool_center_lat=-34.6037,
        pool_center_lon=-58.3816,
        operation_radius_meters=50_000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b0", 1, -34.6025, -58.3810)],
        riders=rs,
        orders=orders,
    )


def test_advance_until_scenario_complete_assigns_backlog():
    from conftest import mock_geoapify_router

    scenario = ScenarioDef(name="t", max_active_orders_per_rider=2, rider_speed_kmh=40.0)
    world = build_sim_world(_mini_snap(), scenario, mock_geoapify_router())
    for spec_key in world.orders:
        world.mark_ready(spec_key)

    def on_step(w):
        run_incremental_assign(w, "nearest", seed=1)

    end = world.advance_until_scenario_complete(on_step=on_step, step_min=1.0, max_extra_min=180.0)
    assert world.all_orders_delivered()
    assert end > 0
    assert not world.has_ready_unassigned()
