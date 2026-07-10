"""Regresión: el repartidor no debe saltar al comercio tras entregar."""

from __future__ import annotations

from geo_utils import distance_meters
from delivery_timeline import build_delivery_timeline, rider_visual_at
from metrics import StrategyResult
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider
from conftest import mock_geoapify_router


def _two_order_snapshot() -> ScenarioSnapshot:
    return ScenarioSnapshot(
        snapshot_id="t",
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


def _max_frame_jump(timeline, rider_id: int, *, threshold_m: float = 200.0) -> float:
    n = timeline.frame_count
    prev = None
    worst = 0.0
    for i in range(n):
        t = (i / max(n - 1, 1)) * timeline.duration_sec
        pos = rider_visual_at(timeline, rider_id, t).position
        if prev is not None:
            worst = max(worst, distance_meters(prev[0], prev[1], pos[0], pos[1]))
        prev = pos
    return worst


def test_delivered_position_is_at_customer_not_business():
    snap = _two_order_snapshot()
    result = StrategyResult(
        "local",
        assignments=[{"order_id": "o0", "rider_id": 1, "rider_name": "r0"}],
    )
    tl = build_delivery_timeline(
        snap, result, mock_geoapify_router(), duration_sec=600, fps=30
    )
    leg = tl.legs[0]
    o0 = snap.orders[0]
    dest = (o0.dest_lat, o0.dest_lon)
    pickup = (o0.pickup_lat, o0.pickup_lon)
    # Durante la parada de entrega el repartidor debe estar en el cliente.
    t = leg.end_sec - 0.01
    pos = rider_visual_at(tl, 1, t).position
    assert distance_meters(dest[0], dest[1], pos[0], pos[1]) < 50.0
    assert distance_meters(pickup[0], pickup[1], pos[0], pos[1]) > 100.0


def test_no_teleport_between_consecutive_deliveries():
    snap = _two_order_snapshot()
    result = StrategyResult(
        "local",
        assignments=[
            {"order_id": "o0", "rider_id": 1, "rider_name": "r0"},
            {"order_id": "o1", "rider_id": 1, "rider_name": "r0"},
        ],
    )
    tl = build_delivery_timeline(
        snap, result, mock_geoapify_router(), duration_sec=600, fps=30
    )
    assert len(tl.legs) == 2
    for leg in tl.legs:
        assert leg.pickup_travel_sec > 0, f"{leg.spec_key} tiene pickup_travel_sec=0"
    jump = _max_frame_jump(tl, 1)
    assert jump < 200.0, f"salto máximo entre frames: {jump:.0f} m"
