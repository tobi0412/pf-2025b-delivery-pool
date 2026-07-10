"""Generador de demanda estocástica: llegadas Poisson por comercio + ventana de hora pico.

Produce una lista de `OrderSpec` (compatible con `scenario_builder`/`scenario_simulator`),
con `ready_at_minutes` derivado de un proceso de Poisson no homogéneo (thinning), reproducible
por `seed`. La demanda se modela por comercio (lambda base) con un multiplicador opcional dentro
de una ventana de pico.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import List, Optional

from scenario_builder import (
    POOL_LAT,
    POOL_LON,
    BusinessSpec,
    OrderSpec,
)


def _offset_from(center_lat: float, center_lon: float, km: float, angle_rad: float) -> tuple[float, float]:
    """Punto a `km` del centro dado en la dirección `angle_rad` (alrededor del centro real)."""
    dlat = (km / 111.0) * math.cos(angle_rad)
    dlon = (km / (111.0 * math.cos(math.radians(center_lat)))) * math.sin(angle_rad)
    return center_lat + dlat, center_lon + dlon


@dataclass
class BusinessDemand:
    """Tasa de llegada de pedidos de un comercio (pedidos por minuto sim)."""

    lambda_per_min: float
    peak_multiplier: float = 1.0


@dataclass
class PeakWindow:
    """Ventana de hora pico [start_min, end_min] (minutos sim) con demanda aumentada."""

    start_min: float
    end_min: float

    def contains(self, t: float) -> bool:
        return self.start_min <= t <= self.end_min


def _rate_at(t: float, demand: BusinessDemand, peak: Optional[PeakWindow]) -> float:
    if peak is not None and peak.contains(t):
        return demand.lambda_per_min * demand.peak_multiplier
    return demand.lambda_per_min


def _arrival_times(
    rng: random.Random,
    demand: BusinessDemand,
    window_minutes: float,
    peak: Optional[PeakWindow],
) -> List[float]:
    """Proceso de Poisson no homogéneo por thinning (Lewis-Shedler)."""
    base = demand.lambda_per_min
    if base <= 0:
        return []
    lambda_max = base * max(1.0, demand.peak_multiplier if peak is not None else 1.0)
    if lambda_max <= 0:
        return []
    times: List[float] = []
    t = 0.0
    while True:
        t += rng.expovariate(lambda_max)
        if t > window_minutes:
            break
        if rng.random() <= _rate_at(t, demand, peak) / lambda_max:
            times.append(t)
    return times


def generate_poisson_orders(
    businesses: List[BusinessSpec],
    demands: List[BusinessDemand],
    *,
    seed: int,
    window_minutes: float,
    spread_km: float,
    peak: Optional[PeakWindow] = None,
    pool_lat: float = POOL_LAT,
    pool_lon: float = POOL_LON,
    cash_ratio: float = 0.35,
    amounts: Optional[List[float]] = None,
) -> List[OrderSpec]:
    """Genera pedidos por comercio con llegadas Poisson, ordenados por tiempo de READY.

    Las claves `o0, o1, ...` se asignan en orden temporal global.
    """
    if len(businesses) != len(demands):
        raise ValueError("businesses y demands deben tener el mismo largo")
    amounts = amounts or [1200.0, 1800.0, 2500.0, 3200.0]
    rng = random.Random(seed)

    # Tiempos de llegada por comercio (cada uno con su propia subsemilla determinista).
    arrivals: List[tuple[float, int]] = []
    for bi, demand in enumerate(demands):
        sub = random.Random(seed * 1_000_003 + bi)
        for t in _arrival_times(sub, demand, window_minutes, peak):
            arrivals.append((t, bi))

    arrivals.sort(key=lambda x: (x[0], x[1]))

    orders: List[OrderSpec] = []
    for idx, (t, bi) in enumerate(arrivals):
        # Demanda realista: los destinos pueden estar cerca entre sí (sin separación mínima),
        # colocados alrededor del centro real del escenario (para no caer en el río/agua).
        lat, lon = _offset_from(pool_lat, pool_lon, rng.uniform(0.3, spread_km), rng.uniform(0, 2 * math.pi))
        pay = "CASH" if rng.random() < cash_ratio else "CARD"
        orders.append(
            OrderSpec(
                key=f"o{idx}",
                business_index=bi,
                dest_lat=lat,
                dest_lon=lon,
                amount=float(rng.choice(amounts)),
                payment_method=pay,
                wait_minutes=int(round(t)),
                ready_at_minutes=int(round(t)),
            )
        )
    return orders
