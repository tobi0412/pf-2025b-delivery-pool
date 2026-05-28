"""Tests de rutas y mapa Plotly."""

from metrics import StrategyResult
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider
from conftest import mock_geoapify_router
from viz_animation import build_delivery_legs, build_plotly_delivery_map, shared_map_view


def _minimal_snapshot() -> ScenarioSnapshot:
    return ScenarioSnapshot(
        snapshot_id="test",
        scenario_name="t",
        pool_id=1,
        pool_center_lat=-34.6,
        pool_center_lon=-58.4,
        operation_radius_meters=5000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b1", 10, -34.601, -58.401)],
        riders=[SnapshotRider("r1", 1, -34.600, -58.400, 0, 50000)],
        orders=[
            SnapshotOrder("o1", "b1", 10, -34.601, -58.401, -34.602, -58.402, 1000, "CARD", 0, 100),
        ],
    )


def test_build_delivery_legs_from_assignment():
    snap = _minimal_snapshot()
    result = StrategyResult(
        strategy="local",
        assignments=[{"order_id": "o1", "rider_id": 1, "rider_name": "r1"}],
        metrics={"assign_count": 1},
    )
    legs = build_delivery_legs(snap, result, router=mock_geoapify_router())
    assert len(legs) == 1
    assert len(legs[0].waypoints) >= 3


def test_build_plotly_map_has_frames():
    snap = _minimal_snapshot()
    view = shared_map_view(snap)
    result = StrategyResult(
        strategy="local",
        assignments=[{"order_id": "o1", "rider_id": 1, "rider_name": "r1"}],
        metrics={"assign_count": 1},
    )
    fig, err = build_plotly_delivery_map(
        snap, result, map_view=view, n_frames=6, router=mock_geoapify_router()
    )
    assert err == ""
    assert fig is not None
    assert len(fig.frames) == 6
