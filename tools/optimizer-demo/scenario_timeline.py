"""Entrada temporal de pedidos READY y verificación de pool limpio (bench / demo)."""

from __future__ import annotations

import time
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from typing import Callable, Dict, List, Optional, Tuple

from api_client import ApiClient
from scenario_builder import ScenarioDef
from snapshot import ScenarioSnapshot

_CANCELABLE = {"READY", "ASSIGNED", "IN_TRAVEL", "PENDING"}


@dataclass(frozen=True)
class ScenarioClock:
    """Reloj del escenario: minutos simulados ↔ tiempo real con time_scale."""

    t0: datetime
    time_scale: float

    def estimated_ready_at(self, ready_at_minutes: float) -> datetime:
        """Hora estimada alineada al mark-ready comprimido (≈ t0 + sim×scale)."""
        return self.t0 + timedelta(minutes=ready_at_minutes * self.time_scale)

    def estimated_ready_at_for_create(self, ready_at_minutes: float) -> datetime:
        """
        ERT al crear pedidos: no debe vencer al instante o el backend hace PENDING→READY solo.
        El timeline usa mark-ready manual; margen mínimo 10 s desde t0.
        """
        due = self.estimated_ready_at(ready_at_minutes)
        floor = self.t0 + timedelta(seconds=10)
        return due if due > floor else floor

    def delay_seconds_between(self, prev_ready_at: float, next_ready_at: float) -> float:
        """Segundos reales de espera entre dos marcas (gap simulado × scale)."""
        gap_min = max(0.0, next_ready_at - prev_ready_at)
        return gap_min * 60.0 * self.time_scale

    def simulation_instant(self, ready_at_minutes: float) -> datetime:
        """Instante de reloj de escenario para planning / ERT (sin dormir en wall clock)."""
        return self.t0 + timedelta(minutes=ready_at_minutes * self.time_scale)


@dataclass(frozen=True)
class ReadyStep:
    spec_key: str
    order_id: int
    ready_at_minutes: float
    gap_minutes: float
    delay_seconds: float


def scenario_clock_from(scenario: ScenarioDef) -> ScenarioClock:
    return ScenarioClock(
        t0=datetime.now(timezone.utc),
        time_scale=float(scenario.ready_time_scale),
    )


def estimated_ready_time_iso(at: datetime) -> str:
    return at.strftime("%Y-%m-%dT%H:%M:%S.000Z")


def _ready_at_minutes(spec_order) -> float:
    ra = getattr(spec_order, "ready_at_minutes", None)
    if ra is not None:
        return float(ra)
    return float(spec_order.wait_minutes)


def order_create_body(
    spec_order,
    business_id: int,
    *,
    reset: bool,
    clock: ScenarioClock,
) -> dict:
    key = getattr(spec_order, "spec_key", getattr(spec_order, "key", "?"))
    desc = f"Demo reset {key}" if reset else f"Demo {key}"
    ready_at = _ready_at_minutes(spec_order)
    ert = clock.estimated_ready_at_for_create(ready_at)
    body = {
        "description": desc,
        "destinationAddress": f"Destino {key}",
        "destinationLatitude": spec_order.dest_lat,
        "destinationLongitude": spec_order.dest_lon,
        "businessId": business_id,
        "amount": spec_order.amount,
        "notes": "",
        "clientPhone": "1133334444",
        "paymentMethod": spec_order.payment_method,
        "estimatedReadyTime": estimated_ready_time_iso(ert),
    }
    return body


def pool_order_status_counts(api: ApiClient, pool_id: int) -> Dict[str, int]:
    from pool_orders import pool_business_ids

    biz_ids = pool_business_ids(api, pool_id)
    counts: Dict[str, int] = {}
    for order in api.list_orders():
        biz = order.get("business") or {}
        bid = biz.get("id")
        if bid is None or int(bid) not in biz_ids:
            continue
        status = (order.get("status") or "UNKNOWN").upper()
        counts[status] = counts.get(status, 0) + 1
    return counts


def purge_terminal_pool_orders(api: ApiClient, snapshot: ScenarioSnapshot) -> int:
    """Borra DELIVERED/CANCELLED del pool (bench). Devuelve cantidad purgada."""
    try:
        result = api.purge_bench_completed_orders(snapshot.pool_id)
        return int(result.get("purged_count", 0))
    except RuntimeError as ex:
        if "403" in str(ex):
            return 0
        raise


def cancel_pool_orders(api: ApiClient, snapshot: ScenarioSnapshot) -> int:
    """Cancela pedidos activos del pool demo. Devuelve cantidad cancelada."""
    biz_id_set = {b.business_id for b in snapshot.businesses}
    cancelled = 0
    for order in api.list_orders():
        biz = order.get("business") or {}
        bid = biz.get("id")
        if bid not in biz_id_set:
            continue
        status = (order.get("status") or "").upper()
        if status in _CANCELABLE:
            api.patch_order_status(int(order["id"]), "CANCELLED")
            cancelled += 1
    return cancelled


def assert_pool_clean(
    api: ApiClient,
    snapshot: ScenarioSnapshot,
    *,
    pending: Optional[int] = None,
    ready: int = 0,
    assigned: int = 0,
    in_travel: int = 0,
) -> Dict[str, int]:
    """
    Falla si el pool no está en el estado esperado (p. ej. antes/después de reset o timeline).
    """
    counts = pool_order_status_counts(api, snapshot.pool_id)
    expected = {
        "PENDING": pending,
        "READY": ready,
        "ASSIGNED": assigned,
        "IN_TRAVEL": in_travel,
        "DELIVERED": 0,
        "CANCELLED": 0,
    }
    for status, want in expected.items():
        if want is None:
            continue
        got = counts.get(status, 0)
        if got != want:
            diag = api.planning_diagnostics(snapshot.pool_id)
            raise RuntimeError(
                f"Pool {snapshot.pool_id} no limpio: {status}={got}, esperado {want}. "
                f"conteo={counts} diagnostics={diag}"
            )
    return counts


def build_ready_schedule(
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    clock: Optional[ScenarioClock] = None,
) -> List[ReadyStep]:
    """
    Orden de mark-ready por ready_at_minutes (tiempo simulado desde t0).

    Pausa real entre marcas:
    - ready_interval_seconds > 0: fijo (modo rápido/debug, ignora gaps del YAML)
    - si no: gap_simulado × 60 × ready_time_scale (p. ej. 10 min sim × 0.1 → 60 s)
    """
    clock = clock or scenario_clock_from(scenario)
    ordered = sorted(
        snapshot.orders,
        key=lambda o: (_ready_at_minutes(o), o.spec_key),
    )
    steps: List[ReadyStep] = []
    interval = float(scenario.ready_interval_seconds)
    use_sleep = getattr(scenario, "ready_advance_mode", "timestamps") == "sleep"
    prev_at = 0.0
    for o in ordered:
        oid = o.order_id
        if oid is None:
            raise RuntimeError(f"Pedido {o.spec_key} sin order_id en snapshot")
        at_min = _ready_at_minutes(o)
        gap_min = max(0.0, at_min - prev_at)
        if not use_sleep:
            delay = 0.0
        elif interval > 0:
            delay = interval if steps else 0.0
        else:
            delay = clock.delay_seconds_between(prev_at, at_min)
        prev_at = at_min
        steps.append(
            ReadyStep(
                spec_key=o.spec_key,
                order_id=int(oid),
                ready_at_minutes=at_min,
                gap_minutes=gap_min,
                delay_seconds=delay,
            )
        )
    return steps


def timeline_duration_summary(
    steps: List[ReadyStep],
    scenario: ScenarioDef,
) -> Dict[str, float]:
    """Minutos simulados totales; wall_clock solo si ready_advance_mode=sleep."""
    sim_min = steps[-1].ready_at_minutes if steps else 0.0
    real_s = sum(s.delay_seconds for s in steps)
    return {
        "simulated_span_minutes": sim_min,
        "wall_clock_seconds": real_s,
        "time_scale": float(scenario.ready_time_scale),
        "advance_mode": getattr(scenario, "ready_advance_mode", "timestamps"),
    }


def apply_order_bench_timestamps(
    api: ApiClient,
    order_id: int,
    clock: ScenarioClock,
    spec_order,
    *,
    at_ready_minutes: Optional[float] = None,
) -> None:
    """Fija creationDate / ERT para que el ranker vea el tiempo simulado (sin sleep)."""
    creation = clock.t0
    if at_ready_minutes is not None:
        due = clock.simulation_instant(at_ready_minutes) - timedelta(seconds=30)
    else:
        due = clock.estimated_ready_at_for_create(_ready_at_minutes(spec_order))
    api.patch_order_simulation_timestamps(
        order_id,
        creation_date=creation,
        estimated_ready_time=due,
    )


def replay_ready_timeline(
    api: ApiClient,
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    *,
    on_after_ready: Optional[Callable[[ReadyStep, int], None]] = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> List[dict]:
    """
    Marca pedidos READY según el schedule del escenario.
    on_after_ready(step, ready_count) — p. ej. disparar planning/run.
    """
    if scenario.ready_mode == "immediate":
        rows = []
        for o in snapshot.orders:
            if o.order_id is None:
                raise RuntimeError(f"Pedido {o.spec_key} sin order_id")
            row = api.mark_ready(int(o.order_id))
            rows.append(row)
            if on_after_ready:
                on_after_ready(
                    ReadyStep(o.spec_key, int(o.order_id), float(o.wait_minutes), 0.0, 0.0),
                    len(rows),
                )
        return rows

    clock = scenario_clock_from(scenario)
    steps = build_ready_schedule(snapshot, scenario, clock)
    rows: List[dict] = []
    for i, step in enumerate(steps):
        if step.delay_seconds > 0:
            sleep_fn(step.delay_seconds)
        row = api.mark_ready(step.order_id)
        rows.append(row)
        if on_after_ready:
            on_after_ready(step, i + 1)
    return rows


def restore_riders(api: ApiClient, snapshot: ScenarioSnapshot) -> None:
    for r in snapshot.riders:
        api.patch_rider_location(r.rider_id, r.lat, r.lon)
