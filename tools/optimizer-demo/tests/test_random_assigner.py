from decimal import Decimal

from baselines.eligibility import OrderState, PoolContext, RiderState
from baselines.random_assigner import assign_random


def test_assign_respects_capacity():
    pool = PoolContext(-34.6037, -58.3816, 50000)
    riders = [RiderState(1, -34.604, -58.382, Decimal(0), Decimal(500000), 0)]
    orders = [
        OrderState(f"o{i}", 1, -34.604, -58.382, -34.605 - i * 0.001, -58.383, Decimal(100), "CARD")
        for i in range(5)
    ]
    result = assign_random(orders, riders, pool, max_active_orders=2, seed=1)
    assert len(result.assignments) == 2
    assert len(result.unassigned) == 3
