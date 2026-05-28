"""Captura y serialización de escenarios para random/reset."""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

from scenario_builder import ScenarioDef


@dataclass
class SnapshotOrder:
    spec_key: str
    business_key: str
    business_id: int
    pickup_lat: float
    pickup_lon: float
    dest_lat: float
    dest_lon: float
    amount: float
    payment_method: str
    wait_minutes: int
    ready_at_minutes: int = 0
    order_id: Optional[int] = None


@dataclass
class SnapshotRider:
    spec_key: str
    rider_id: int
    lat: float
    lon: float
    current_cash: float
    cash_limit: float
    active_load: int = 0


@dataclass
class SnapshotBusiness:
    spec_key: str
    business_id: int
    lat: float
    lon: float


@dataclass
class ScenarioSnapshot:
    snapshot_id: str
    scenario_name: str
    pool_id: int
    pool_center_lat: float
    pool_center_lon: float
    operation_radius_meters: int
    max_active_orders_per_rider: int
    seed: int
    captured_at: str
    businesses: List[SnapshotBusiness] = field(default_factory=list)
    riders: List[SnapshotRider] = field(default_factory=list)
    orders: List[SnapshotOrder] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ScenarioSnapshot":
        return cls(
            snapshot_id=data["snapshot_id"],
            scenario_name=data["scenario_name"],
            pool_id=int(data["pool_id"]),
            pool_center_lat=float(data["pool_center_lat"]),
            pool_center_lon=float(data["pool_center_lon"]),
            operation_radius_meters=int(data["operation_radius_meters"]),
            max_active_orders_per_rider=int(data["max_active_orders_per_rider"]),
            seed=int(data["seed"]),
            captured_at=data["captured_at"],
            businesses=[SnapshotBusiness(**b) for b in data.get("businesses", [])],
            riders=[SnapshotRider(**r) for r in data.get("riders", [])],
            orders=[SnapshotOrder(**o) for o in data.get("orders", [])],
        )


def build_snapshot_id(scenario: ScenarioDef, pool_id: int) -> str:
    payload = json.dumps(
        {
            "scenario": scenario.name,
            "pool_id": pool_id,
            "orders": len(scenario.orders),
            "riders": len(scenario.riders),
            "seed": scenario.seed,
        },
        sort_keys=True,
    )
    digest = hashlib.sha256(payload.encode()).hexdigest()[:12]
    ts = datetime.now(timezone.utc).strftime("%H%M%S")
    return f"{scenario.name}-{pool_id}-{digest}-{ts}"


def capture_from_seed_result(
    scenario: ScenarioDef,
    pool_id: int,
    business_ids: Dict[str, int],
    rider_ids: Dict[str, int],
    order_rows: List[Dict[str, Any]],
) -> ScenarioSnapshot:
    orders: List[SnapshotOrder] = []
    for i, spec in enumerate(scenario.orders):
        bkey = scenario.businesses[spec.business_index].key
        row = order_rows[i] if i < len(order_rows) else {}
        orders.append(
            SnapshotOrder(
                spec_key=spec.key,
                business_key=bkey,
                business_id=business_ids[bkey],
                pickup_lat=scenario.businesses[spec.business_index].lat,
                pickup_lon=scenario.businesses[spec.business_index].lon,
                dest_lat=spec.dest_lat,
                dest_lon=spec.dest_lon,
                amount=spec.amount,
                payment_method=spec.payment_method,
                wait_minutes=spec.wait_minutes,
                ready_at_minutes=spec.ready_at_minutes
                if spec.ready_at_minutes is not None
                else spec.wait_minutes,
                order_id=row.get("id"),
            )
        )

    return ScenarioSnapshot(
        snapshot_id=build_snapshot_id(scenario, pool_id),
        scenario_name=scenario.name,
        pool_id=pool_id,
        pool_center_lat=scenario.pool_center_lat,
        pool_center_lon=scenario.pool_center_lon,
        operation_radius_meters=scenario.operation_radius_meters,
        max_active_orders_per_rider=scenario.max_active_orders_per_rider,
        seed=scenario.seed,
        captured_at=datetime.now(timezone.utc).isoformat(),
        businesses=[
            SnapshotBusiness(spec_key=b.key, business_id=business_ids[b.key], lat=b.lat, lon=b.lon)
            for b in scenario.businesses
        ],
        riders=[
            SnapshotRider(
                spec_key=r.key,
                rider_id=rider_ids[r.key],
                lat=r.lat,
                lon=r.lon,
                current_cash=r.current_cash,
                cash_limit=r.cash_limit,
            )
            for r in scenario.riders
        ],
        orders=orders,
    )
