"""Tests del generador de demanda Poisson + hora pico."""

from __future__ import annotations

from demand_poisson import BusinessDemand, PeakWindow, generate_poisson_orders
from scenario_builder import BusinessSpec


def _three_businesses() -> list[BusinessSpec]:
    return [
        BusinessSpec(key="b0", name="Comercio 0", lat=-34.60, lon=-58.38),
        BusinessSpec(key="b1", name="Comercio 1", lat=-34.61, lon=-58.39),
        BusinessSpec(key="b2", name="Comercio 2", lat=-34.59, lon=-58.37),
    ]


def test_reproducible_by_seed() -> None:
    businesses = _three_businesses()
    demands = [BusinessDemand(lambda_per_min=0.3) for _ in businesses]
    kwargs = dict(window_minutes=120.0, spread_km=4.0)

    a = generate_poisson_orders(businesses, demands, seed=7, **kwargs)
    b = generate_poisson_orders(businesses, demands, seed=7, **kwargs)
    c = generate_poisson_orders(businesses, demands, seed=8, **kwargs)

    assert [(o.key, o.business_index, o.ready_at_minutes) for o in a] == [
        (o.key, o.business_index, o.ready_at_minutes) for o in b
    ]
    # Distinta seed -> resultado distinto (con alta probabilidad)
    assert [(o.business_index, o.ready_at_minutes) for o in a] != [
        (o.business_index, o.ready_at_minutes) for o in c
    ]


def test_unbalanced_demand_hot_business_dominates() -> None:
    businesses = _three_businesses()
    demands = [
        BusinessDemand(lambda_per_min=1.2),  # caliente
        BusinessDemand(lambda_per_min=0.1),
        BusinessDemand(lambda_per_min=0.1),
    ]
    orders = generate_poisson_orders(
        businesses, demands, seed=3, window_minutes=180.0, spread_km=4.0
    )
    counts = {0: 0, 1: 0, 2: 0}
    for o in orders:
        counts[o.business_index] += 1
    assert counts[0] > counts[1] + counts[2]


def test_peak_window_increases_density() -> None:
    businesses = _three_businesses()[:1]
    peak = PeakWindow(start_min=60.0, end_min=120.0)
    demands = [BusinessDemand(lambda_per_min=0.2, peak_multiplier=8.0)]
    orders = generate_poisson_orders(
        businesses, demands, seed=11, window_minutes=180.0, spread_km=3.0, peak=peak
    )
    in_peak = sum(1 for o in orders if 60.0 <= o.ready_at_minutes <= 120.0)
    out_peak = sum(1 for o in orders if o.ready_at_minutes < 60.0 or o.ready_at_minutes > 120.0)
    # La ventana de pico (60 min) concentra mucho más que las 120 min restantes
    assert in_peak > out_peak


def test_orders_placed_around_given_center() -> None:
    from geo_utils import distance_meters

    businesses = _three_businesses()[:1]
    demands = [BusinessDemand(lambda_per_min=0.5)]
    center_lat, center_lon = -34.6180, -58.4430
    orders = generate_poisson_orders(
        businesses, demands, seed=2, window_minutes=120.0, spread_km=3.0,
        pool_lat=center_lat, pool_lon=center_lon,
    )
    assert orders
    for o in orders:
        d_km = distance_meters(center_lat, center_lon, o.dest_lat, o.dest_lon) / 1000.0
        assert d_km <= 3.2, f"destino a {d_km:.2f} km del centro (esperado <= ~3 km)"


def test_orders_sorted_and_keyed_in_time_order() -> None:
    businesses = _three_businesses()
    demands = [BusinessDemand(lambda_per_min=0.4) for _ in businesses]
    orders = generate_poisson_orders(
        businesses, demands, seed=5, window_minutes=120.0, spread_km=4.0
    )
    times = [o.ready_at_minutes for o in orders]
    assert times == sorted(times)
    assert [o.key for o in orders] == [f"o{i}" for i in range(len(orders))]
    assert all(0 <= o.ready_at_minutes <= 120 for o in orders)
