"""Greedy: rider elegible más cercano al pickup."""

from __future__ import annotations

from typing import List

from baselines.eligibility import OrderState, PoolContext, RiderState, distance_meters, reject_reason
from baselines.random_assigner import Assignment, RandomAssignResult


def assign_nearest(
    orders: List[OrderState],
    riders: List[RiderState],
    pool: PoolContext,
    max_active_orders: int,
) -> RandomAssignResult:
    loads = {r.rider_id: r.active_load for r in riders}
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

        rider_by_id = {r.rider_id: r for r in riders}
        chosen = min(
            eligible,
            key=lambda rid: distance_meters(
                rider_by_id[rid].latitude,
                rider_by_id[rid].longitude,
                order.pickup_latitude,
                order.pickup_longitude,
            ),
        )
        result.assignments.append(Assignment(order.order_key, chosen))
        loads[chosen] += 1

    return result
