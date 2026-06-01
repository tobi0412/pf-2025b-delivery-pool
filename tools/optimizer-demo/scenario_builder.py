"""Genera definiciones de escenario (preset o custom)."""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

import yaml

from geo_utils import distance_meters

POOL_LAT = -34.6037
POOL_LON = -58.3816
MIN_DEST_DISTANCE_M = 300
MAX_PLACEMENT_ATTEMPTS = 50


@dataclass
class OrderSpec:
    key: str
    business_index: int
    dest_lat: float
    dest_lon: float
    amount: float
    payment_method: str
    wait_minutes: int
    """Antigüedad simulada para baselines stalest (minutos)."""
    ready_at_minutes: Optional[int] = None
    """Minutos desde t=0 hasta mark-ready; si es None, se usa wait_minutes."""


@dataclass
class RiderSpec:
    key: str
    lat: float
    lon: float
    current_cash: float
    cash_limit: float = 500_000.0


@dataclass
class BusinessSpec:
    key: str
    name: str
    lat: float
    lon: float


@dataclass
class ScenarioDef:
    name: str
    pool_center_lat: float = POOL_LAT
    pool_center_lon: float = POOL_LON
    operation_radius_meters: int = 50_000
    max_active_orders_per_rider: int = 2
    businesses: List[BusinessSpec] = field(default_factory=list)
    riders: List[RiderSpec] = field(default_factory=list)
    orders: List[OrderSpec] = field(default_factory=list)
    seed: int = 42
    ready_mode: str = "staggered"
    """staggered: mark-ready escalonado; immediate: todos READY al seed/reset."""
    ready_schedule: str = "gaps"
    """gaps: arma ready_at_minutes con huecos aleatorios; explicit: usa el YAML."""
    ready_gap_minutes_min: float = 5.0
    ready_gap_minutes_max: float = 15.0
    ready_interval_seconds: float = 0.0
    """Si > 0: pausa fija en segundos (debug). 0 = gaps simulados × ready_time_scale."""
    ready_time_scale: float = 0.1
    """Escala de timestamps: minuto sim = time_scale minutos en ERT / simulation_now."""
    ready_advance_mode: str = "timestamps"
    """timestamps: sin sleep (ajusta fechas); sleep: espera real comprimida."""
    rider_speed_kmh: float = 28.0
    pickup_stop_seconds: float = 40.0
    delivery_stop_seconds: float = 20.0
    position_sample_interval_sim_min: float = 0.25
    """Intervalo de muestreo para frames de animación (minutos sim)."""


def _offset_km(km: float, angle_rad: float, lat: float = POOL_LAT) -> tuple[float, float]:
    dlat = (km / 111.0) * math.cos(angle_rad)
    dlon = (km / (111.0 * math.cos(math.radians(lat)))) * math.sin(angle_rad)
    return lat + dlat, POOL_LON + dlon


def _place_dest(
    rng: random.Random,
    spread_km: float,
    placed: list[tuple[float, float]],
) -> tuple[float, float]:
    for _ in range(MAX_PLACEMENT_ATTEMPTS):
        lat, lon = _offset_km(rng.uniform(0.5, spread_km), rng.uniform(0, 2 * math.pi))
        if all(distance_meters(lat, lon, p[0], p[1]) >= MIN_DEST_DISTANCE_M for p in placed):
            return lat, lon
    raise ValueError(
        f"No se pudo colocar un destino a ≥{MIN_DEST_DISTANCE_M} m de los demás "
        f"(spread={spread_km} km). Aumentá la dispersión."
    )


def load_preset(name: str) -> ScenarioDef:
    path = Path(__file__).parent / "scenarios" / f"{name}.yaml"
    return load_scenario(path)


def load_scenario(path: Path) -> ScenarioDef:
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    return _from_dict(raw)


def build_custom(
    order_count: int,
    rider_count: int,
    spread_km: float,
    seed: int,
    business_count: int = 2,
) -> ScenarioDef:
    rng = random.Random(seed)
    businesses = []
    for i in range(business_count):
        lat, lon = _offset_km(rng.uniform(0.3, spread_km), rng.uniform(0, 2 * math.pi))
        businesses.append(BusinessSpec(key=f"b{i}", name=f"Demo Comercio {i+1}", lat=lat, lon=lon))

    riders = []
    for i in range(rider_count):
        lat, lon = _offset_km(rng.uniform(0.2, spread_km * 0.8), rng.uniform(0, 2 * math.pi))
        cash = rng.choice([0.0, 50_000.0, 200_000.0])
        riders.append(RiderSpec(key=f"r{i}", lat=lat, lon=lon, current_cash=cash))

    orders = []
    placed_dests: list[tuple[float, float]] = []
    for i in range(order_count):
        bi = rng.randrange(business_count)
        lat, lon = _place_dest(rng, spread_km, placed_dests)
        placed_dests.append((lat, lon))
        pay = "CASH" if rng.random() < 0.35 else "CARD"
        wait = int(rng.uniform(5, 90))
        ready_at = int(rng.uniform(0, 45))
        orders.append(
            OrderSpec(
                key=f"o{i}",
                business_index=bi,
                dest_lat=lat,
                dest_lon=lon,
                amount=float(rng.choice([1200, 1800, 2500, 3200])),
                payment_method=pay,
                wait_minutes=wait,
                ready_at_minutes=ready_at,
            )
        )

    orders = apply_ready_gap_schedule(
        orders,
        5.0,
        15.0,
        seed,
    )

    return ScenarioDef(
        name=f"custom-{order_count}o-{rider_count}r",
        businesses=businesses,
        riders=riders,
        orders=orders,
        seed=seed,
    )


def apply_ready_gap_schedule(
    orders: List[OrderSpec],
    gap_min: float,
    gap_max: float,
    seed: int,
) -> List[OrderSpec]:
    """Acumula ready_at_minutes con huecos aleatorios entre gap_min y gap_max (minutos sim)."""
    if not orders:
        return orders
    rng = random.Random(seed + 17_001)
    t = 0.0
    out: List[OrderSpec] = []
    for i, o in enumerate(orders):
        out.append(
            OrderSpec(
                key=o.key,
                business_index=o.business_index,
                dest_lat=o.dest_lat,
                dest_lon=o.dest_lon,
                amount=o.amount,
                payment_method=o.payment_method,
                wait_minutes=o.wait_minutes,
                ready_at_minutes=int(t),
            )
        )
        if i < len(orders) - 1:
            t += rng.uniform(gap_min, gap_max)
    return out


def _from_dict(raw: Dict[str, Any]) -> ScenarioDef:
    businesses = [
        BusinessSpec(
            key=b["key"],
            name=b["name"],
            lat=b["lat"],
            lon=b["lon"],
        )
        for b in raw.get("businesses", [])
    ]
    riders = [
        RiderSpec(
            key=r["key"],
            lat=r["lat"],
            lon=r["lon"],
            current_cash=float(r.get("current_cash", 0)),
            cash_limit=float(r.get("cash_limit", 500_000)),
        )
        for r in raw.get("riders", [])
    ]
    orders = []
    for o in raw.get("orders", []):
        wait = int(o.get("wait_minutes", 15))
        raw_ready = o.get("ready_at_minutes")
        ready_at = int(raw_ready) if raw_ready is not None else wait
        orders.append(
            OrderSpec(
                key=o["key"],
                business_index=int(o["business_index"]),
                dest_lat=o["dest_lat"],
                dest_lon=o["dest_lon"],
                amount=float(o["amount"]),
                payment_method=o.get("payment_method", "CARD"),
                wait_minutes=wait,
                ready_at_minutes=ready_at,
            )
        )
    seed = int(raw.get("seed", 42))
    ready_schedule = str(raw.get("ready_schedule", "gaps"))
    gap_min = float(raw.get("ready_gap_minutes_min", 5.0))
    gap_max = float(raw.get("ready_gap_minutes_max", 15.0))
    if ready_schedule == "gaps" and not any("ready_at_minutes" in o for o in raw.get("orders", [])):
        orders = apply_ready_gap_schedule(orders, gap_min, gap_max, seed)

    return ScenarioDef(
        name=raw.get("name", "preset"),
        pool_center_lat=float(raw.get("pool_center_lat", POOL_LAT)),
        pool_center_lon=float(raw.get("pool_center_lon", POOL_LON)),
        operation_radius_meters=int(raw.get("operation_radius_meters", 50_000)),
        max_active_orders_per_rider=int(raw.get("max_active_orders_per_rider", 2)),
        businesses=businesses,
        riders=riders,
        orders=orders,
        seed=seed,
        ready_mode=str(raw.get("ready_mode", "staggered")),
        ready_schedule=ready_schedule,
        ready_gap_minutes_min=gap_min,
        ready_gap_minutes_max=gap_max,
        ready_interval_seconds=float(raw.get("ready_interval_seconds", 0.0)),
        ready_time_scale=float(raw.get("ready_time_scale", 0.1)),
        ready_advance_mode=str(raw.get("ready_advance_mode", "timestamps")),
        rider_speed_kmh=float(raw.get("rider_speed_kmh", 28.0)),
        pickup_stop_seconds=float(raw.get("pickup_stop_seconds", 40.0)),
        delivery_stop_seconds=float(raw.get("delivery_stop_seconds", 20.0)),
        position_sample_interval_sim_min=float(
            raw.get("position_sample_interval_sim_min", 0.25)
        ),
    )
