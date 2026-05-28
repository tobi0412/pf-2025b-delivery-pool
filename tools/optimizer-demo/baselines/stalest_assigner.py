"""Asignación al rider elegible con menor carga (proxy de más idle)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List

from baselines.eligibility import OrderState, PoolContext, RiderState, reject_reason
from baselines.random_assigner import Assignment, RandomAssignResult


def assign_stalest(
    orders: List[OrderState],
    riders: List[RiderState],
    pool: PoolContext,
    max_active_orders: int,
    wait_minutes_by_key: Dict[str, int],
) -> RandomAssignResult:
    loads = {r.rider_id: r.active_load for r in riders}
    rider_by_id = {r.rider_id: r for r in riders}
    result = RandomAssignResult()

    ordered = sorted(
        orders,
        key=lambda o: (-wait_minutes_by_key.get(o.order_key, 0), o.order_key),
    )

    for order in ordered:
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

        chosen = min(eligible, key=lambda rid: (loads[rid], rid))
        result.assignments.append(Assignment(order.order_key, chosen))
        loads[chosen] += 1

    return result
