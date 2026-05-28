"""Cola FIFO (Python): pedidos más antiguos primero, rider con menor carga activa.

Alineado a {@code FifoPickupDeliveryOptimizer} del backend (antigüedad + min carga).
"""

from __future__ import annotations

from typing import Dict, List

from baselines.eligibility import OrderState, PoolContext, RiderState, reject_reason
from baselines.random_assigner import Assignment, RandomAssignResult


def assign_fifo(
    orders: List[OrderState],
    riders: List[RiderState],
    pool: PoolContext,
    max_active_orders: int,
    age_minutes_by_key: Dict[str, float],
) -> RandomAssignResult:
    loads = {r.rider_id: r.active_load for r in riders}
    result = RandomAssignResult()

    ordered = sorted(
        orders,
        key=lambda o: (age_minutes_by_key.get(o.order_key, 0.0), o.order_key),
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

        chosen: int | None = None
        best_load = max_active_orders
        for rider in sorted(riders, key=lambda r: r.rider_id):
            rid = rider.rider_id
            if rid not in eligible:
                continue
            current = loads[rid]
            if current < best_load:
                best_load = current
                chosen = rid

        if chosen is None:
            result.unassigned.append(order.order_key)
            continue

        result.assignments.append(Assignment(order.order_key, chosen))
        loads[chosen] += 1

    return result
