"""Métricas de tiempo: wall clock de la corrida y entrega READY→DELIVERED en minutos de escenario."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from scenario_builder import ScenarioDef
from scenario_simulator import SimWorld


def format_duration_minutes(minutes: float) -> str:
    """Minutos de escenario como texto legible (tiempo 'real' del negocio)."""
    if minutes < 0:
        minutes = 0.0
    total_sec = int(round(minutes * 60))
    hours, rem = divmod(total_sec, 3600)
    mins, secs = divmod(rem, 60)
    if hours > 0:
        return f"{hours} h {mins} min"
    if mins > 0:
        return f"{mins} min {secs} s" if secs else f"{mins} min"
    return f"{secs} s"


def format_wall_seconds(seconds: float) -> str:
    if seconds < 60:
        return f"{seconds:.1f} s"
    mins, secs = divmod(int(round(seconds)), 60)
    if mins < 60:
        return f"{mins} min {secs} s"
    hours, mins = divmod(mins, 60)
    return f"{hours} h {mins} min"


def collect_delivery_timing(
    world: SimWorld,
    scenario: ScenarioDef,
    *,
    wall_elapsed_sec: float,
) -> Dict[str, Any]:
    """
    Tiempos de entrega por pedido y agregados.

    * **Minutos de escenario** (`ready_at_sim_min` → `delivered_at_sim_min`): tiempo como si
      el reparto hubiera ocurrido en la vida real (gaps 5–15 min, viajes a 28 km/h, etc.).
    * **Wall clock**: segundos que tardó la corrida en la máquina (compresión por timestamps).
    """
    rows: List[Dict[str, Any]] = []
    latencies: List[float] = []
    creation_latencies: List[float] = []
    ready_to_assigned: List[float] = []

    for key in sorted(world.orders.keys()):
        o = world.orders[key]
        ready_at = o.ready_at_sim_min
        delivered_at = o.delivered_at_sim_min
        if ready_at is None:
            continue
        row: Dict[str, Any] = {
            "spec_key": key,
            "order_id": o.order_id,
            "status": o.status,
            "ready_at_sim_min": round(ready_at, 2),
            "delivered_at_sim_min": round(delivered_at, 2) if delivered_at is not None else None,
        }
        if delivered_at is not None and delivered_at >= ready_at:
            latency = delivered_at - ready_at
            row["ready_to_delivered_min"] = round(latency, 2)
            row["ready_to_delivered_label"] = format_duration_minutes(latency)
            latencies.append(latency)
            # Creación → entrega: el pedido se crea en t0 (sim 0).
            row["creation_to_delivered_min"] = round(delivered_at, 2)
            creation_latencies.append(delivered_at)
        else:
            row["ready_to_delivered_min"] = None
            row["ready_to_delivered_label"] = "—"
            row["creation_to_delivered_min"] = None
        assigned_at = o.assigned_at_sim_min
        if assigned_at is not None and assigned_at >= ready_at:
            wait = assigned_at - ready_at
            row["ready_to_assigned_min"] = round(wait, 2)
            ready_to_assigned.append(wait)
        else:
            row["ready_to_assigned_min"] = None
        rows.append(row)

    mean_lat = sum(latencies) / len(latencies) if latencies else None
    mean_creation = (
        sum(creation_latencies) / len(creation_latencies) if creation_latencies else None
    )
    mean_wait_assign = (
        sum(ready_to_assigned) / len(ready_to_assigned) if ready_to_assigned else None
    )
    last_delivered = world.last_delivered_at_sim_min()
    first_ready = min(
        (o.ready_at_sim_min for o in world.orders.values() if o.ready_at_sim_min is not None),
        default=None,
    )
    scenario_span = float(last_delivered if last_delivered is not None else world.sim_min)
    makespan = (
        float(last_delivered - first_ready)
        if last_delivered is not None and first_ready is not None
        else None
    )

    busy_by_rider = getattr(world, "busy_min_by_rider", {}) or {}
    rider_ids = list(world.riders.keys())
    if rider_ids and scenario_span > 0:
        utils = [min(1.0, busy_by_rider.get(rid, 0.0) / scenario_span) for rid in rider_ids]
        mean_util = sum(utils) / len(utils)
    else:
        mean_util = None

    return {
        "wall_elapsed_sec": round(wall_elapsed_sec, 2),
        "wall_elapsed_label": format_wall_seconds(wall_elapsed_sec),
        "last_delivered_at_sim_min": round(last_delivered, 2) if last_delivered is not None else None,
        "last_delivered_label": (
            format_duration_minutes(last_delivered) if last_delivered is not None else "—"
        ),
        "makespan_sim_min": round(makespan, 2) if makespan is not None else None,
        "makespan_label": format_duration_minutes(makespan) if makespan is not None else "—",
        "scenario_span_sim_min": round(scenario_span, 2),
        "scenario_span_label": format_duration_minutes(scenario_span),
        "ready_time_scale": float(scenario.ready_time_scale),
        "delivered_count": len(latencies),
        "mean_ready_to_delivered_min": round(mean_lat, 2) if mean_lat is not None else None,
        "mean_ready_to_delivered_label": (
            format_duration_minutes(mean_lat) if mean_lat is not None else "—"
        ),
        "mean_creation_to_delivered_min": (
            round(mean_creation, 2) if mean_creation is not None else None
        ),
        "mean_creation_to_delivered_label": (
            format_duration_minutes(mean_creation) if mean_creation is not None else "—"
        ),
        "mean_ready_to_assigned_min": (
            round(mean_wait_assign, 2) if mean_wait_assign is not None else None
        ),
        "mean_rider_utilization": round(mean_util, 4) if mean_util is not None else None,
        "orders": rows,
    }
