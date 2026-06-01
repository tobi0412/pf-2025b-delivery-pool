from delivery_timeline import (
    build_delivery_timeline,
    normalize_assignments_to_spec_keys,
    visible_orders,
)
from metrics import StrategyResult
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider
from conftest import mock_geoapify_router


def _tiny_snapshot() -> ScenarioSnapshot:
    return ScenarioSnapshot(
        snapshot_id="test",
        scenario_name="t",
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
            SnapshotOrder("o0", "b0", 1, -34.602, -58.38, -34.600, -58.377, 1000, "CARD", 10),
            SnapshotOrder("o1", "b0", 1, -34.602, -58.38, -34.610, -58.390, 1000, "CARD", 10),
        ],
    )


def test_normalize_spec_keys_after_id_change():
    snap = _tiny_snapshot()
    snap.orders[0].order_id = 42
    result = StrategyResult(
        "local",
        assignments=[{"order_id": 42, "rider_id": 1, "rider_name": "r0"}],
    )
    normalized = normalize_assignments_to_spec_keys(snap, result)
    assert normalized.assignments[0]["order_id"] == "o0"
    snap.orders[0].order_id = 999  # tras reset REST
    tl = build_delivery_timeline(
        snap, normalized, mock_geoapify_router(), duration_sec=10, fps=2
    )
    assert len(tl.legs) == 1


def test_all_assigned_legs_finish_before_gif_end():
    snap = _tiny_snapshot()
    result = StrategyResult(
        "local",
        assignments=[
            {"order_id": "o0", "rider_id": 1, "rider_name": "r0"},
            {"order_id": "o1", "rider_id": 1, "rider_name": "r0"},
        ],
    )
    tl = build_delivery_timeline(
        snap, result, mock_geoapify_router(), duration_sec=480.0
    )
    assert len(tl.legs) == 2
    for leg in tl.legs:
        assert leg.end_sec <= tl.duration_sec
    assert tl.legs[-1].end_sec < tl.duration_sec


def test_order_appear_interval():
    snap = _tiny_snapshot()
    result = StrategyResult(
        "local",
        assignments=[{"order_id": "o0", "rider_id": 1, "rider_name": "r0"}],
    )
    tl = build_delivery_timeline(
        snap, result, mock_geoapify_router(), duration_sec=60, fps=10
    )
    assert tl.orders[0].appear_at_sec == 0.0
    assert tl.orders[1].appear_at_sec == tl.order_interval_sec
    assert len(visible_orders(tl, 0.0)) == 1
    assert len(visible_orders(tl, tl.orders[1].appear_at_sec)) == 2
