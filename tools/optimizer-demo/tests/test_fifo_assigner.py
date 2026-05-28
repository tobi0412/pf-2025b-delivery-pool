"""Tests de assign_fifo."""

from __future__ import annotations

from decimal import Decimal

from baselines.eligibility import OrderState, PoolContext, RiderState
from baselines.fifo_assigner import assign_fifo


def test_fifo_oldest_first_min_load_rider():
    pool = PoolContext(-34.6037, -58.3816, 50000)
    riders = [
        RiderState(1, -34.604, -58.382, Decimal(0), Decimal(500000), 1),
        RiderState(2, -34.605, -58.383, Decimal(0), Decimal(500000), 0),
    ]
    orders = [
        OrderState("o_old", 1, -34.604, -58.382, -34.606, -58.384, Decimal(100), "CARD"),
        OrderState("o_new", 1, -34.604, -58.382, -34.607, -58.385, Decimal(100), "CARD"),
    ]
    age = {"o_old": 10.0, "o_new": 50.0}
    result = assign_fifo(orders, riders, pool, max_active_orders=2, age_minutes_by_key=age)
    assert [a.order_key for a in result.assignments] == ["o_old", "o_new"]
    assert result.assignments[0].rider_id == 2
    assert result.assignments[1].rider_id == 1
