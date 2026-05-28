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
        else:
            row["ready_to_delivered_min"] = None
            row["ready_to_delivered_label"] = "—"
        rows.append(row)

    mean_lat = sum(latencies) / len(latencies) if latencies else None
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
        "orders": rows,
    }
