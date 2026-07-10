"""Tests del seed de N pools (modo silo) sin backend real."""

from __future__ import annotations

import scenario_seed_silo
from scenario_builder import BusinessSpec, OrderSpec, RiderSpec, ScenarioDef
from scenario_seed import SeedResult
from scenario_seed_silo import partition_riders, seed_scenario_silo


def _scenario() -> ScenarioDef:
    businesses = [
        BusinessSpec(key="b0", name="C0", lat=-34.60, lon=-58.38),
        BusinessSpec(key="b1", name="C1", lat=-34.61, lon=-58.39),
        BusinessSpec(key="b2", name="C2", lat=-34.59, lon=-58.37),
    ]
    riders = [
        RiderSpec(key=f"r{i}", lat=-34.6, lon=-58.38, current_cash=0.0) for i in range(7)
    ]
    orders = [
        OrderSpec("o0", 0, -34.59, -58.37, 1000, "CARD", 10, ready_at_minutes=0),
        OrderSpec("o1", 0, -34.59, -58.36, 1000, "CARD", 10, ready_at_minutes=5),
        OrderSpec("o2", 1, -34.58, -58.37, 1000, "CARD", 10, ready_at_minutes=8),
        OrderSpec("o3", 2, -34.60, -58.40, 1000, "CARD", 10, ready_at_minutes=12),
    ]
    return ScenarioDef(name="t", businesses=businesses, riders=riders, orders=orders)


def test_partition_riders_equitable():
    riders = [RiderSpec(key=f"r{i}", lat=0, lon=0, current_cash=0) for i in range(7)]
    groups = partition_riders(riders, 3)
    sizes = sorted(len(g) for g in groups)
    assert sizes == [2, 2, 3]
    # Partición disjunta y cubre todos
    keys = sorted(r.key for g in groups for r in g)
    assert keys == sorted(r.key for r in riders)


def test_seed_silo_one_pool_per_business_with_subset(monkeypatch):
    captured = []
    counter = {"pool": 0, "order": 0}

    def fake_seed(api, sub_scenario):
        counter["pool"] += 1
        pid = counter["pool"]
        captured.append(sub_scenario)
        business_ids = {b.key: 100 + i for i, b in enumerate(sub_scenario.businesses)}
        rider_ids = {r.key: 200 + i for i, r in enumerate(sub_scenario.riders)}
        orders_api = []
        order_ids = []
        for o in sub_scenario.orders:
            counter["order"] += 1
            oid = counter["order"]
            order_ids.append(oid)
            orders_api.append({"id": oid})
        return SeedResult(pid, business_ids, rider_ids, order_ids, orders_api)

    monkeypatch.setattr(scenario_seed_silo, "seed_scenario", fake_seed)

    result = seed_scenario_silo(api=None, scenario=_scenario())

    # Un pool por comercio
    assert len(result.pools) == 3
    assert len(captured) == 3

    # Cada sub-escenario: exactamente 1 comercio
    for sub in captured:
        assert len(sub.businesses) == 1

    # Aislamiento estructural: los pedidos de cada pool pertenecen solo a su comercio
    b0_sub = captured[0]
    assert {o.key for o in b0_sub.orders} == {"o0", "o1"}
    assert all(o.business_index == 0 for o in b0_sub.orders)
    assert {o.key for o in captured[1].orders} == {"o2"}
    assert {o.key for o in captured[2].orders} == {"o3"}

    # Riders particionados equitativo y disjuntos (7 entre 3 -> 3,2,2)
    sizes = sorted(len(sub.riders) for sub in captured)
    assert sizes == [2, 2, 3]
    all_keys = sorted(r.key for sub in captured for r in sub.riders)
    assert all_keys == [f"r{i}" for i in range(7)]

    # Cada pool tiene snapshot con sus pedidos
    assert result.pools[0].snapshot is not None
    assert len(result.pools[0].snapshot.orders) == 2
