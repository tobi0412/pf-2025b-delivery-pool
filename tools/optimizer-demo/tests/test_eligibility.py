from decimal import Decimal

from baselines.eligibility import OrderState, PoolContext, RiderState, reject_reason


def test_geofence_rejects_far_destination():
    pool = PoolContext(-34.6037, -58.3816, 5000, has_geofence=True)
    rider = RiderState(1, -34.604, -58.382, Decimal(0), Decimal(500000), 0)
    order = OrderState(
        "o1",
        1,
        -34.604,
        -58.382,
        -34.50,
        -58.30,
        Decimal(1000),
        "CARD",
    )
    assert reject_reason(rider, order, pool, 2) == "geofence_destination"


def test_cash_limit_blocks():
    pool = PoolContext(-34.6037, -58.3816, 50000, has_geofence=False)
    rider = RiderState(1, -34.604, -58.382, Decimal(499000), Decimal(500000), 0)
    order = OrderState("o1", 1, -34.604, -58.382, -34.605, -58.383, Decimal(5000), "CASH")
    assert reject_reason(rider, order, pool, 2) == "cash_limit"


def test_eligible_pair():
    pool = PoolContext(-34.6037, -58.3816, 50000, has_geofence=True)
    rider = RiderState(1, -34.604, -58.382, Decimal(0), Decimal(500000), 0)
    order = OrderState("o1", 1, -34.604, -58.382, -34.605, -58.383, Decimal(1500), "CARD")
    assert reject_reason(rider, order, pool, 2) is None
