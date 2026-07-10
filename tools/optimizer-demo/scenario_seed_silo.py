"""Seed de N pools (modo silo): 1 comercio + sus riders dedicados por pool.

Reutiliza `seed_scenario` con un sub-escenario por comercio. Cada pool queda con un solo
comercio, una partición equitativa de los riders y únicamente los pedidos de ese comercio.
Esto garantiza estructuralmente el aislamiento (un rider de un silo nunca puede servir a otro
comercio porque no comparte pool).
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import List, Optional

from api_client import ApiClient
from scenario_builder import OrderSpec, RiderSpec, ScenarioDef
from scenario_seed import SeedResult, seed_scenario
from snapshot import ScenarioSnapshot, capture_from_seed_result


@dataclass
class SiloPool:
    business_key: str
    rider_keys: List[str]
    seed_result: SeedResult
    snapshot: ScenarioSnapshot
    scenario: ScenarioDef

    @property
    def pool_id(self) -> int:
        return self.seed_result.pool_id


@dataclass
class SiloSeedResult:
    pools: List[SiloPool]

    @property
    def pool_ids(self) -> List[int]:
        return [p.pool_id for p in self.pools]


def partition_riders(riders: List[RiderSpec], n: int) -> List[List[RiderSpec]]:
    """Reparte los riders en n grupos de tamaño equitativo (difieren en ≤1)."""
    if n <= 0:
        raise ValueError("n debe ser > 0")
    groups: List[List[RiderSpec]] = [[] for _ in range(n)]
    for i, r in enumerate(riders):
        groups[i % n].append(r)
    return groups


def seed_scenario_silo(api: Optional[ApiClient], scenario: ScenarioDef) -> SiloSeedResult:
    """Crea un pool por comercio. Devuelve un SiloPool por comercio (con snapshot propio)."""
    n = len(scenario.businesses)
    if n == 0:
        raise ValueError("El escenario no tiene comercios")
    rider_groups = partition_riders(scenario.riders, n)

    pools: List[SiloPool] = []
    for bi, business in enumerate(scenario.businesses):
        sub_orders: List[OrderSpec] = [
            replace(o, business_index=0)
            for o in scenario.orders
            if o.business_index == bi
        ]
        sub = replace(
            scenario,
            name=f"{scenario.name}-silo-{business.key}",
            businesses=[business],
            riders=rider_groups[bi],
            orders=sub_orders,
        )
        seed_res = seed_scenario(api, sub)
        snap = capture_from_seed_result(
            sub,
            seed_res.pool_id,
            seed_res.business_ids,
            seed_res.rider_ids,
            seed_res.orders_api,
        )
        pools.append(
            SiloPool(
                business_key=business.key,
                rider_keys=[r.key for r in rider_groups[bi]],
                seed_result=seed_res,
                snapshot=snap,
                scenario=sub,
            )
        )
    return SiloSeedResult(pools=pools)
