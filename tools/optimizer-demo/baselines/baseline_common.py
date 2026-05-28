"""Helpers compartidos para construir StrategyResult desde baselines Python."""

from __future__ import annotations

from decimal import Decimal
from typing import Dict, List, Optional

from baselines.eligibility import OrderState, PoolContext, RiderState
from baselines.random_assigner import RandomAssignResult
from baselines.routed_km import chained_routed_km, km_from_sim_world
from geoapify_routing import RouteProvider, create_router
from metrics import StrategyResult
from snapshot import ScenarioSnapshot


def snapshot_pool_and_agents(snapshot: ScenarioSnapshot):
    pool = PoolContext(
        center_latitude=snapshot.pool_center_lat,
        center_longitude=snapshot.pool_center_lon,
        operation_radius_meters=snapshot.operation_radius_meters,
    )
    riders = [
        RiderState(
            rider_id=r.rider_id,
            latitude=r.lat,
            longitude=r.lon,
            current_cash=Decimal(str(r.current_cash)),
            cash_limit=Decimal(str(r.cash_limit)),
            active_load=r.active_load,
        )
        for r in snapshot.riders
    ]
    orders = [
        OrderState(
            order_key=o.spec_key,
            business_id=o.business_id,
            pickup_latitude=o.pickup_lat,
            pickup_longitude=o.pickup_lon,
            destination_latitude=o.dest_lat,
            destination_longitude=o.dest_lon,
            amount=Decimal(str(o.amount)),
            payment_method=o.payment_method,
        )
        for o in snapshot.orders
    ]
    wait_by_key = {o.spec_key: o.wait_minutes for o in snapshot.orders}
    return pool, riders, orders, wait_by_key


def result_from_assignments(
    strategy: str,
    snapshot: ScenarioSnapshot,
    assign_result: RandomAssignResult,
    router: Optional[RouteProvider] = None,
    *,
    world=None,
) -> StrategyResult:
    router = router or create_router()
    rider_lookup = {r.rider_id: r for r in snapshot.riders}
    rows: List[Dict] = []
    waits = [float(o.wait_minutes) for o in snapshot.orders]
    loads: Dict[int, int] = {}

    if world is not None and world.routed_km_by_spec:
        total_km, km_by_key = km_from_sim_world(world)
    else:
        total_km, km_by_key = chained_routed_km(
            snapshot, assign_result.assignments, router
        )

    for a in assign_result.assignments:
        order = next(x for x in snapshot.orders if x.spec_key == a.order_key)
        rider = rider_lookup[a.rider_id]
        km = km_by_key.get(a.order_key, 0.0)
        loads[a.rider_id] = loads.get(a.rider_id, 0) + 1
        rows.append(
            {
                "order_id": a.order_key,
                "business": order.business_key,
                "rider_id": a.rider_id,
                "rider_name": rider.spec_key,
                "distance_km": km,
                "status": "SIMULATED",
            }
        )

    metrics = {
        "assign_count": len(rows),
        "unassigned_count": len(assign_result.unassigned),
        "total_routed_km": round(total_km, 2),
        "max_rider_load": max(loads.values()) if loads else 0,
        "mean_wait_minutes": round(sum(waits) / len(waits), 1) if waits else 0.0,
        "reject_counts": assign_result.reject_counts,
        "routed_km_source": "sim" if world is not None and world.routed_km_by_spec else "chained",
    }
    return StrategyResult(strategy=strategy, assignments=rows, metrics=metrics)
