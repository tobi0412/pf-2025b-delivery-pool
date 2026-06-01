"""Rutas al activar viajes en cola."""

from __future__ import annotations

from conftest import mock_geoapify_router
from geo_utils import distance_meters
from scenario_builder import ScenarioDef
from scenario_simulator import MotionParams, SimTrip, TripPhase, build_sim_world
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


def test_refresh_paths_from_anchors_at_rider_position():
    start = (-34.604, -58.382)
    pickup = (-34.602, -58.38)
    dest = (-34.610, -58.390)
    router = mock_geoapify_router()
    motion = MotionParams()
    trip = SimTrip(
        spec_key="o1",
        order_id=11,
        rider_id=1,
        pickup=pickup,
        dest=dest,
        pickup_path=[],
        delivery_path=[],
    )
    trip.activate_from(start, router, motion)
    assert trip.phase == TripPhase.TO_PICKUP
    assert trip.phase_elapsed_min == 0.0
    assert distance_meters(start[0], start[1], trip.pickup_path[0][0], trip.pickup_path[0][1]) <= 80.0
    assert distance_meters(start[0], start[1], trip.position()[0], trip.position()[1]) <= 80.0


def test_queued_trip_rebases_from_delivery_dest():
    """Regresión: o4 en cola mientras o6 en curso; al activar o4 arranca en dest de o6."""
    scenario = ScenarioDef(name="t", max_active_orders_per_rider=2)
    snap = ScenarioSnapshot(
        snapshot_id="q",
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
            SnapshotOrder("o0", "b0", 1, -34.602, -58.38, -34.610, -58.390, 1000, "CARD", 10),
            SnapshotOrder("o1", "b0", 1, -34.602, -58.38, -34.598, -58.375, 1000, "CARD", 10),
        ],
    )
    world = build_sim_world(snap, scenario, mock_geoapify_router())
    world.mark_ready("o0")
    world.mark_ready("o1")
    world.register_assignment("o0", 1, order_id=10)
    world.register_assignment("o1", 1, order_id=11)
    assert len(world.riders[1].trip_queue) == 1
    assert world.riders[1].trip_queue[0].pickup_path == []

    while world.orders["o0"].status != "DELIVERED":
        world.advance_to(world.sim_min + 0.25)
    dest = (world.orders["o0"].dest_lat, world.orders["o0"].dest_lon)
    assert world.riders[1].current_trip is not None
    assert world.riders[1].current_trip.spec_key == "o1"
    pos = world.riders[1].position()
    assert distance_meters(dest[0], dest[1], pos[0], pos[1]) <= 500.0
