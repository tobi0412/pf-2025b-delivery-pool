"""Seed de escenario vía REST."""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Dict, List

from api_client import ApiClient
from scenario_builder import OrderSpec, ScenarioDef
from scenario_timeline import (
    apply_order_bench_timestamps,
    assert_pool_clean,
    order_create_body,
    scenario_clock_from,
)


@dataclass
class SeedResult:
    pool_id: int
    business_ids: Dict[str, int]
    rider_ids: Dict[str, int]
    order_ids: List[int]
    orders_api: List[dict]


def _unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@optimizer-demo.local"


def _service_date_utc() -> str:
    """Misma fecha calendario que usa el backend en Docker (UTC)."""
    return datetime.now(timezone.utc).date().isoformat()


def _max_business_id(api: ApiClient) -> int:
    """Máximo id visible en el listado (cap 100) o 0 si está vacío."""
    listed = api.list_businesses()
    return max((int(b["id"]) for b in listed), default=0)


def _find_business_by_email(api: ApiClient, email: str, *, min_id: int = 0) -> dict:
    """Resuelve un comercio recién creado por email.

    GET /api/businesses devuelve como máximo 100 filas (orden ASC por id); en experimentos
    largos el comercio nuevo puede quedar fuera de esa ventana. Si se pasa ``min_id``
    (id máximo conocido *antes* del create), se busca solo ids mayores.
    """
    for b in api.list_businesses():
        if b.get("email") == email:
            return b
    start = max(min_id, _max_business_id(api)) + 1
    misses = 0
    for bid in range(start, start + 2000):
        try:
            b = api.get_json(f"/api/businesses/{bid}")
        except RuntimeError:
            misses += 1
            if misses >= 30:
                break
            continue
        misses = 0
        if b.get("email") == email:
            return b
    raise RuntimeError(f"No se encontró comercio creado ({email})")


def _ensure_checked_in(api: ApiClient, reservation: dict) -> None:
    """El backend suele auto check-in al reservar turnos 00:00–23:59 en curso."""
    if reservation.get("checked_in") or reservation.get("checked_in_at"):
        return
    rid = int(reservation["id"])
    r = api.post(f"/api/shift-reservations/{rid}/check-in")
    if r.status_code == 409:
        return
    r.raise_for_status()


def seed_scenario(api: ApiClient, scenario: ScenarioDef) -> SeedResult:
    clock = scenario_clock_from(scenario)
    business_ids: Dict[str, int] = {}
    for b in scenario.businesses:
        email = _unique_email(f"biz-{b.key}")
        before_id = _max_business_id(api)
        api.create_business(
            {
                "name": b.name,
                "address": f"Demo {b.name}",
                "email": email,
                "phone": "1100000000",
                "active": True,
                "latitude": b.lat,
                "longitude": b.lon,
            }
        )
        time.sleep(0.05)
        business_ids[b.key] = int(_find_business_by_email(api, email, min_id=before_id)["id"])

    admin_id = business_ids[scenario.businesses[0].key]
    pool = api.create_pool(
        {
            "name": f"Optimizer Demo {scenario.name}",
            "admin_business_id": admin_id,
            "cash_limit_default": 500000,
            "operation_radius_meters": scenario.operation_radius_meters,
            "active": True,
            "hourly_rate": 1000,
            "cost_equal_share_ratio": 0.5,
            "settlement_grace_hours": 24,
            "open_for_requests": True,
            "max_riders": max(10, len(scenario.riders) + 2),
            "max_businesses": max(10, len(scenario.businesses) + 2),
        }
    )
    pool_id = int(pool["id"])

    for b in scenario.businesses:
        if business_ids[b.key] != admin_id:
            api.add_business_to_pool(pool_id, business_ids[b.key])

    rider_ids: Dict[str, int] = {}
    today = _service_date_utc()
    slot = api.create_shift_slot(
        pool_id,
        {
            "local_date": today,
            "start_time": "00:00:00",
            "end_time": "23:59:00",
            "label": "Demo slot",
            "max_motorcycles": max(5, len(scenario.riders)),
            "active": True,
        },
    )
    slot_id = int(slot["id"])

    for r in scenario.riders:
        email = _unique_email(f"rider-{r.key}")
        created = api.create_rider(
            {
                "first_name": "Demo",
                "surname": r.key,
                "email": email,
                "phone": "2200000000",
                "identification": f"DEMO-{r.key}",
                "type": "BIKE",
                "license_plate": f"DMO{r.key}",
                "active": True,
                "latitude": r.lat,
                "longitude": r.lon,
                "pool_id": pool_id,
                "current_cash_amount": r.current_cash,
                "cash_limit": r.cash_limit,
            }
        )
        rider_id = int(created["id"])
        rider_ids[r.key] = rider_id
        api.add_rider_to_pool(pool_id, rider_id)
        api.patch_rider_location(rider_id, r.lat, r.lon)
        res = api.create_shift_reservation(
            pool_id,
            {"rider_id": rider_id, "slot_id": slot_id, "service_date": today},
        )
        _ensure_checked_in(api, res)

    order_ids: List[int] = []
    orders_api: List[dict] = []
    for o in scenario.orders:
        bkey = scenario.businesses[o.business_index].key
        body = order_create_body(o, business_ids[bkey], reset=False, clock=clock)
        created = api.create_order(body)
        oid = int(created["id"])
        apply_order_bench_timestamps(api, oid, clock, o)
        order_ids.append(oid)
        orders_api.append(created)

    from snapshot import ScenarioSnapshot, capture_from_seed_result

    snap = capture_from_seed_result(scenario, pool_id, business_ids, rider_ids, orders_api)
    assert_pool_clean(
        api,
        snap,
        pending=len(scenario.orders),
        ready=0,
        assigned=0,
        in_travel=0,
    )

    return SeedResult(pool_id, business_ids, rider_ids, order_ids, orders_api)
