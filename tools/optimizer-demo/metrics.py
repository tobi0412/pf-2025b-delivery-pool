"""Métricas comparables entre estrategias."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional

from baselines.eligibility import OrderState, PoolContext, RiderState
from baselines.random_assigner import assign_random
from baselines.routed_km import chained_routed_km
from baselines.random_assigner import Assignment
from geoapify_routing import RouteProvider, create_router, trip_km_routed
from snapshot import ScenarioSnapshot


@dataclass
class StrategyResult:
    strategy: str
    assignments: List[Dict[str, Any]] = field(default_factory=list)
    metrics: Dict[str, Any] = field(default_factory=dict)
    backend_report: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


def _parse_dt(value: Any) -> Optional[datetime]:
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    s = str(value).replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return None


def compute_from_orders(
    strategy: str,
    orders: List[Dict[str, Any]],
    riders_by_id: Dict[int, Dict[str, Any]],
    businesses_by_id: Dict[int, Dict[str, Any]],
    now: Optional[datetime] = None,
    router: Optional[RouteProvider] = None,
    *,
    snapshot: Optional["ScenarioSnapshot"] = None,
    world=None,
) -> StrategyResult:
    now = now or datetime.now()
    router = router or create_router()
    rows: List[Dict[str, Any]] = []
    waits: List[float] = []
    loads: Dict[int, int] = {}

    assign_rows: List[tuple[Dict[str, Any], int]] = []
    for o in orders:
        rider = o.get("rider")
        if not rider or not rider.get("id"):
            continue
        rid = int(rider["id"])
        assign_rows.append((o, rid))

    km_by_key: Dict[str, float] = {}
    total_km = 0.0
    km_source = "legacy"
    if world is not None and world.routed_km_by_spec:
        from baselines.routed_km import km_from_sim_world

        total_km, km_by_key = km_from_sim_world(world)
        km_source = "sim"
    elif snapshot is not None:
        if world is not None and world.assignments:
            ordered_assigns = list(world.assignments)
        else:
            ordered_assigns = []
            id_to_spec = {o.order_id: o.spec_key for o in snapshot.orders if o.order_id is not None}
            for o, rid in sorted(assign_rows, key=lambda x: int(x[0].get("id", 0))):
                oid = int(o["id"])
                spec = id_to_spec.get(oid, str(oid))
                ordered_assigns.append(Assignment(spec, rid))
        total_km, km_by_key = chained_routed_km(snapshot, ordered_assigns, router)
        km_source = "chained"
    else:
        km_source = "legacy"

    for o, rid in assign_rows:
        biz = o.get("business") or {}
        bid = int(biz.get("id", 0))
        oid = int(o["id"])
        spec_key = None
        if snapshot is not None:
            spec_key = next(
                (s.spec_key for s in snapshot.orders if s.order_id == oid),
                None,
            )
        km = km_by_key.get(spec_key or str(oid), 0.0) if km_by_key else 0.0
        if not km_by_key:
            pickup = businesses_by_id.get(bid, {})
            pl_lat = pickup.get("latitude") or biz.get("latitude")
            pl_lon = pickup.get("longitude") or biz.get("longitude")
            d_lat = o.get("destination_latitude")
            d_lon = o.get("destination_longitude")
            rinfo = riders_by_id.get(rid, {})
            r_lat = rinfo.get("latitude")
            r_lon = rinfo.get("longitude")
            if None not in (pl_lat, pl_lon, d_lat, d_lon, r_lat, r_lon):
                km = trip_km_routed(
                    router,
                    float(r_lat),
                    float(r_lon),
                    float(pl_lat),
                    float(pl_lon),
                    float(d_lat),
                    float(d_lon),
                )
                total_km += km
        loads[rid] = loads.get(rid, 0) + 1
        created = _parse_dt(o.get("creation_date"))
        if created:
            waits.append(max(0.0, (now - created).total_seconds() / 60.0))
        rows.append(
            {
                "order_id": o.get("id"),
                "business": biz.get("name", bid),
                "rider_id": rid,
                "rider_name": rider.get("name", rid),
                "distance_km": round(km, 2),
                "status": o.get("status"),
            }
        )

    if km_by_key:
        total_km = round(sum(km_by_key.values()), 2)

    metrics = {
        "assign_count": len(rows),
        "unassigned_count": 0,
        "total_routed_km": round(total_km, 2),
        "max_rider_load": max(loads.values()) if loads else 0,
        "mean_wait_minutes": round(sum(waits) / len(waits), 1) if waits else 0.0,
        "routed_km_source": km_source,
    }
    return StrategyResult(strategy=strategy, assignments=rows, metrics=metrics)


def normalize_assignments_to_spec_keys(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
) -> StrategyResult:
    """Re-export desde delivery_timeline (evita duplicar lógica de match)."""
    from delivery_timeline import normalize_assignments_to_spec_keys as _norm

    return _norm(snapshot, result)


def compute_baseline_from_snapshot(
    snapshot: ScenarioSnapshot,
    strategy: str,
    *,
    seed: Optional[int] = None,
    router: Optional[RouteProvider] = None,
) -> StrategyResult:
    from baselines.baseline_common import result_from_assignments, snapshot_pool_and_agents
    from baselines.fifo_assigner import assign_fifo
    from baselines.nearest_assigner import assign_nearest
    from baselines.random_assigner import assign_random
    from baselines.round_robin_assigner import assign_round_robin
    from baselines.stalest_assigner import assign_stalest

    pool, riders, orders, wait_by_key = snapshot_pool_and_agents(snapshot)
    router = router or create_router()
    max_active = snapshot.max_active_orders_per_rider

    if strategy == "random":
        assign_result = assign_random(
            orders, riders, pool, max_active, seed if seed is not None else snapshot.seed
        )
    elif strategy == "stalest":
        assign_result = assign_stalest(orders, riders, pool, max_active, wait_by_key)
    elif strategy == "round_robin":
        assign_result = assign_round_robin(orders, riders, pool, max_active)
    elif strategy == "nearest":
        assign_result = assign_nearest(orders, riders, pool, max_active)
    elif strategy in ("fifo", "fifo_py"):
        assign_result = assign_fifo(
            orders,
            riders,
            pool,
            max_active,
            {k: float(v) for k, v in wait_by_key.items()},
        )
    else:
        raise ValueError(f"baseline desconocido: {strategy}")

    return result_from_assignments(strategy, snapshot, assign_result, router)


def compute_random_from_snapshot(
    snapshot: ScenarioSnapshot,
    seed: Optional[int] = None,
    router: Optional[RouteProvider] = None,
) -> StrategyResult:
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
    router = router or create_router()
    result = assign_random(
        orders,
        riders,
        pool,
        snapshot.max_active_orders_per_rider,
        seed if seed is not None else snapshot.seed,
    )

    rider_lookup = {r.rider_id: r for r in snapshot.riders}
    rows = []
    total_km = 0.0
    waits = [float(o.wait_minutes) for o in snapshot.orders]
    loads: Dict[int, int] = {}

    for a in result.assignments:
        order = next(x for x in snapshot.orders if x.spec_key == a.order_key)
        rider = rider_lookup[a.rider_id]
        km = trip_km_routed(
            router,
            rider.lat,
            rider.lon,
            order.pickup_lat,
            order.pickup_lon,
            order.dest_lat,
            order.dest_lon,
        )
        total_km += km
        loads[a.rider_id] = loads.get(a.rider_id, 0) + 1
        rows.append(
            {
                "order_id": a.order_key,
                "business": order.business_key,
                "rider_id": a.rider_id,
                "rider_name": rider.spec_key,
                "distance_km": round(km, 2),
                "status": "SIMULATED",
            }
        )

    metrics = {
        "assign_count": len(rows),
        "unassigned_count": len(result.unassigned),
        "total_routed_km": round(total_km, 2),
        "max_rider_load": max(loads.values()) if loads else 0,
        "mean_wait_minutes": round(sum(waits) / len(waits), 1) if waits else 0.0,
        "reject_counts": result.reject_counts,
    }
    return StrategyResult(strategy="random", assignments=rows, metrics=metrics)


def collect_backend_result(
    strategy: str,
    expected_optimizer: str,
    metrics_report: Dict[str, Any],
    orders: List[Dict[str, Any]],
    riders_by_id: Dict[int, Dict[str, Any]],
    businesses_by_id: Dict[int, Dict[str, Any]],
    *,
    expected_orders: Optional[int] = None,
    router: Optional[RouteProvider] = None,
    snapshot: Optional["ScenarioSnapshot"] = None,
    world=None,
) -> StrategyResult:
    used = metrics_report.get("optimizer_used", "")
    if used != expected_optimizer:
        return StrategyResult(
            strategy=strategy,
            error=f"optimizer_used={used!r}, se esperaba {expected_optimizer!r}. "
            "¿Backend actualizado? Usá POST planning/run?optimizer=… o el pipeline completo.",
            backend_report=metrics_report,
        )
    base = compute_from_orders(
        strategy,
        orders,
        riders_by_id,
        businesses_by_id,
        router=router,
        snapshot=snapshot,
        world=world,
    )
    base.backend_report = metrics_report
    base.metrics["assign_persisted"] = metrics_report.get("assign_persisted")
    base.metrics["routing_calls_used"] = metrics_report.get("routing_calls_used")
    base.metrics["pending_wait_p50_minutes"] = metrics_report.get("pending_wait_p50_minutes")
    base.metrics["pending_wait_p95_minutes"] = metrics_report.get("pending_wait_p95_minutes")
    if expected_orders is not None:
        base.metrics["expected_orders"] = expected_orders
        base.metrics["unassigned_count"] = max(0, expected_orders - base.metrics.get("assign_count", 0))
    return base
