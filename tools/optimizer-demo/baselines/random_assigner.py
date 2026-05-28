"""Asignación aleatoria válida sobre snapshot (baseline random)."""

from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from baselines.eligibility import OrderState, PoolContext, RiderState, reject_reason


@dataclass
class Assignment:
    order_key: str
    rider_id: int


@dataclass
class RandomAssignResult:
    assignments: List[Assignment] = field(default_factory=list)
    unassigned: List[str] = field(default_factory=list)
    reject_counts: Dict[str, int] = field(default_factory=dict)


def assign_random(
    orders: List[OrderState],
    riders: List[RiderState],
    pool: PoolContext,
    max_active_orders: int,
    seed: int,
) -> RandomAssignResult:
    rng = random.Random(seed)
    loads = {r.rider_id: r.active_load for r in riders}
    rider_by_id = {r.rider_id: r for r in riders}
    result = RandomAssignResult()

    for order in sorted(orders, key=lambda o: o.order_key):
        eligible: List[int] = []
        for rider in riders:
            state = RiderState(
                rider_id=rider.rider_id,
                latitude=rider.latitude,
                longitude=rider.longitude,
                current_cash=rider.current_cash,
                cash_limit=rider.cash_limit,
                active_load=loads[rider.rider_id],
            )
            reason = reject_reason(state, order, pool, max_active_orders)
            if reason:
                result.reject_counts[reason] = result.reject_counts.get(reason, 0) + 1
            else:
                eligible.append(rider.rider_id)

        if not eligible:
            result.unassigned.append(order.order_key)
            continue

        chosen = rng.choice(eligible)
        result.assignments.append(Assignment(order.order_key, chosen))
        loads[chosen] += 1

    return result
