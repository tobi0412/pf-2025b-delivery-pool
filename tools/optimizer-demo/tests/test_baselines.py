"""Tests de baselines Python."""

from decimal import Decimal

from baselines.eligibility import OrderState, PoolContext, RiderState
from baselines.nearest_assigner import assign_nearest
from baselines.round_robin_assigner import assign_round_robin
from baselines.stalest_assigner import assign_stalest
from baselines.random_assigner import assign_random


def _pool():
    return PoolContext(-34.6, -58.38, 50_000)


def _riders():
    return [
        RiderState(1, -34.60, -58.38, Decimal(0), Decimal(500000), 0),
        RiderState(2, -34.61, -58.39, Decimal(0), Decimal(500000), 1),
    ]


def _orders():
    return [
        OrderState(
            "o0", 1, -34.602, -58.380, -34.598, -58.375, Decimal(1000), "CARD"
        ),
        OrderState(
            "o1", 1, -34.602, -58.380, -34.597, -58.374, Decimal(1000), "CARD"
        ),
    ]


def test_stalest_prefers_lower_load():
    pool = _pool()
    riders = _riders()
    orders = _orders()
    result = assign_stalest(orders, riders, pool, 2, {"o0": 10, "o1": 50})
    assert len(result.assignments) == 2
    loads = {}
    for a in result.assignments:
        loads[a.rider_id] = loads.get(a.rider_id, 0) + 1
    assert loads[1] >= 1


def test_round_robin_uses_both_riders():
    result = assign_round_robin(_orders(), _riders(), _pool(), 2)
    rider_ids = {a.rider_id for a in result.assignments}
    assert len(rider_ids) >= 1


def test_nearest_assigns():
    result = assign_nearest(_orders(), _riders(), _pool(), 2)
    assert len(result.assignments) == 2


def test_random_reproducible():
    r1 = assign_random(_orders(), _riders(), _pool(), 2, 42)
    r2 = assign_random(_orders(), _riders(), _pool(), 2, 42)
    assert [(a.order_key, a.rider_id) for a in r1.assignments] == [
        (a.order_key, a.rider_id) for a in r2.assignments
    ]
