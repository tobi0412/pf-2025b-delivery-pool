"""Kilómetros enrutados encadenados (rider→pickup→dest), comparables entre estrategias."""

from __future__ import annotations

from typing import Dict, List, Optional, Tuple

from baselines.random_assigner import Assignment
from geoapify_routing import RouteProvider, trip_km_routed
from snapshot import ScenarioSnapshot


def chained_routed_km(
    snapshot: ScenarioSnapshot,
    assignments: List[Assignment],
    router: RouteProvider,
) -> Tuple[float, Dict[str, float]]:
    """
    Suma rider→pickup→dest encadenando la posición del rider tras cada entrega.
    Misma lógica que delivery_timeline (no reinicia GPS del snapshot en cada pedido).
    """
    order_by_key = {o.spec_key: o for o in snapshot.orders}
    rider_starts = {r.rider_id: (r.lat, r.lon) for r in snapshot.riders}
    rider_cursor: Dict[int, Tuple[float, float]] = dict(rider_starts)
    per_key: Dict[str, float] = {}
    total = 0.0

    for assign in assignments:
        order = order_by_key.get(assign.order_key)
        if order is None:
            continue
        start = rider_cursor.get(assign.rider_id, rider_starts.get(assign.rider_id, (0.0, 0.0)))
        km = trip_km_routed(
            router,
            start[0],
            start[1],
            order.pickup_lat,
            order.pickup_lon,
            order.dest_lat,
            order.dest_lon,
        )
        per_key[assign.order_key] = round(km, 2)
        total += km
        rider_cursor[assign.rider_id] = (order.dest_lat, order.dest_lon)

    return round(total, 2), per_key


def km_from_sim_world(world) -> Tuple[float, Dict[str, float]]:
    """Km medidos en el simulador (rutas Geoapify del viaje real)."""
    per_key = dict(world.routed_km_by_spec)
    total = round(sum(per_key.values()), 2)
    return total, per_key
