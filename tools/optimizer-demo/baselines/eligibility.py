"""Reglas duras alineadas a PlanningPairEligibilityChecker (sin grace settlement)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from decimal import Decimal
from typing import Optional


@dataclass(frozen=True)
class PoolContext:
    center_latitude: float
    center_longitude: float
    operation_radius_meters: int
    has_geofence: bool = True


@dataclass(frozen=True)
class RiderState:
    rider_id: int
    latitude: float
    longitude: float
    current_cash: Decimal
    cash_limit: Decimal
    active_load: int = 0


@dataclass(frozen=True)
class OrderState:
    order_key: str
    business_id: int
    pickup_latitude: float
    pickup_longitude: float
    destination_latitude: float
    destination_longitude: float
    amount: Decimal
    payment_method: str


def distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def inside_disk(lat: float, lon: float, center_lat: float, center_lon: float, radius_m: int) -> bool:
    return distance_meters(lat, lon, center_lat, center_lon) <= radius_m


def reject_reason(
    rider: RiderState,
    order: OrderState,
    pool: PoolContext,
    max_active_orders: int,
) -> Optional[str]:
    if rider.active_load >= max_active_orders:
        return "rider_at_capacity"

    cash_reason = _cash_reject(rider, order)
    if cash_reason:
        return cash_reason

    if pool.operation_radius_meters > 0:
        d = distance_meters(
            order.pickup_latitude,
            order.pickup_longitude,
            rider.latitude,
            rider.longitude,
        )
        if d > pool.operation_radius_meters:
            return "operation_radius"

    if pool.has_geofence:
        if not inside_disk(
            order.pickup_latitude,
            order.pickup_longitude,
            pool.center_latitude,
            pool.center_longitude,
            pool.operation_radius_meters,
        ):
            return "geofence_pickup"
        if not inside_disk(
            order.destination_latitude,
            order.destination_longitude,
            pool.center_latitude,
            pool.center_longitude,
            pool.operation_radius_meters,
        ):
            return "geofence_destination"

    return None


def _cash_reject(rider: RiderState, order: OrderState) -> Optional[str]:
    if (order.payment_method or "").upper() != "CASH":
        return None
    if rider.current_cash + order.amount > rider.cash_limit:
        return "cash_limit"
    return None
