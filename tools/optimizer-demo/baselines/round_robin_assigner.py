"""Reparto circular entre riders elegibles."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import List

from baselines.eligibility import OrderState, PoolContext, RiderState, reject_reason
from baselines.random_assigner import Assignment, RandomAssignResult


def assign_round_robin(
    orders: List[OrderState],
    riders: List[RiderState],
    pool: PoolContext,
    max_active_orders: int,
) -> RandomAssignResult:
    loads = {r.rider_id: r.active_load for r in riders}
    sorted_rider_ids = sorted(r.rider_id for r in riders)
    rr_index = 0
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

        eligible_sorted = sorted(eligible)
        chosen = eligible_sorted[rr_index % len(eligible_sorted)]
        rr_index += 1
        result.assignments.append(Assignment(order.order_key, chosen))
        loads[chosen] += 1

    return result
