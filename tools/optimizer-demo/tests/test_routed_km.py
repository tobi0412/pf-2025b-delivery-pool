"""Km encadenados vs GPS fijo del snapshot."""

from __future__ import annotations

from baselines.random_assigner import Assignment
from baselines.routed_km import chained_routed_km
from conftest import mock_geoapify_router
from geoapify_routing import trip_km_routed
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


def _snap_two_orders_same_rider():
    return ScenarioSnapshot(
        snapshot_id="x",
        scenario_name="t",
        pool_id=1,
        pool_center_lat=-34.6,
        pool_center_lon=-58.4,
        operation_radius_meters=50000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b1", 1, -34.6, -58.4)],
        riders=[SnapshotRider("r1", 1, -34.60, -58.40, 0, 500_000)],
        orders=[
            SnapshotOrder(
                "o1", "b1", 1, -34.61, -58.41, -34.62, -58.42, 100, "CARD", 30, 0, 1
            ),
            SnapshotOrder(
                "o2", "b1", 1, -34.63, -58.43, -34.64, -58.44, 100, "CARD", 30, 0, 2
            ),
        ],
    )


def test_chained_second_leg_starts_from_previous_dest(monkeypatch):
    snap = _snap_two_orders_same_rider()
    router = mock_geoapify_router()
    starts: list[tuple[float, float]] = []

    def _capture_trip(_router, rlat, rlon, _plat, _plon, _dlat, _dlon):
        starts.append((rlat, rlon))
        return 1.0

    monkeypatch.setattr("baselines.routed_km.trip_km_routed", _capture_trip)
    chained_routed_km(
        snap,
        [Assignment("o1", 1), Assignment("o2", 1)],
        router,
    )
    o1 = snap.orders[0]
    assert starts[0] == (snap.riders[0].lat, snap.riders[0].lon)
    assert starts[1] == (o1.dest_lat, o1.dest_lon)
