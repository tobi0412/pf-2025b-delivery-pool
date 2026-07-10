"""Tests de las piezas puras del experimento (sin backend)."""

from __future__ import annotations

from pathlib import Path

from optimizer_bench.experiment import (
    aggregate_seeds,
    aggregate_silo_metrics,
    build_scenario_def,
    extract_metrics,
    load_experiment_config,
    parse_experiment_config,
)

PROFILES = Path(__file__).resolve().parents[1] / "profiles"

RAW = {
    "name": "exp",
    "seeds": [1, 2, 3],
    "window_minutes": 120,
    "spread_km": 4.0,
    "peak": {"start_min": 40, "end_min": 90},
    "businesses": [
        {"key": "b0", "name": "Hot", "lat": -34.60, "lon": -58.38},
        {"key": "b1", "name": "Calm1", "lat": -34.61, "lon": -58.39},
        {"key": "b2", "name": "Calm2", "lat": -34.59, "lon": -58.37},
    ],
    "scenarios": [
        {
            "name": "desbalanceado",
            "demand": {
                "b0": {"lambda_per_min": 0.6, "peak_multiplier": 4},
                "b1": {"lambda_per_min": 0.1},
                "b2": {"lambda_per_min": 0.1},
            },
        },
        {
            "name": "neutro",
            "demand": {
                "b0": {"lambda_per_min": 0.25},
                "b1": {"lambda_per_min": 0.25},
                "b2": {"lambda_per_min": 0.25},
            },
        },
    ],
    "loads": [{"name": "ajustado", "riders": 4}, {"name": "medio", "riders": 6}],
}


def test_parse_config():
    cfg = parse_experiment_config(RAW)
    assert cfg.name == "exp"
    assert cfg.seeds == [1, 2, 3]
    assert len(cfg.businesses) == 3
    assert len(cfg.scenarios) == 2
    assert cfg.peak is not None and cfg.peak.start_min == 40
    assert cfg.loads[1].riders == 6


def test_build_scenario_def_matches_load_and_has_orders():
    cfg = parse_experiment_config(RAW)
    sc = build_scenario_def(cfg, cfg.scenarios[0], cfg.loads[1], seed=7)
    assert len(sc.riders) == 6
    assert len(sc.businesses) == 3
    assert sc.orders, "deberia generar pedidos"
    assert all(o.ready_at_minutes is not None for o in sc.orders)
    # Desbalanceado: b0 (índice 0) concentra la mayoría
    counts = {0: 0, 1: 0, 2: 0}
    for o in sc.orders:
        counts[o.business_index] += 1
    assert counts[0] > counts[1] + counts[2]


def test_build_scenario_def_reproducible():
    cfg = parse_experiment_config(RAW)
    a = build_scenario_def(cfg, cfg.scenarios[0], cfg.loads[0], seed=5)
    b = build_scenario_def(cfg, cfg.scenarios[0], cfg.loads[0], seed=5)
    assert [(o.business_index, o.ready_at_minutes) for o in a.orders] == [
        (o.business_index, o.ready_at_minutes) for o in b.orders
    ]


class _Result:
    def __init__(self, metrics, error=None):
        self.metrics = metrics
        self.error = error


def test_extract_metrics():
    res = _Result(
        {
            "total_routed_km": 12.5,
            "delivery_timing": {
                "mean_creation_to_delivered_min": 30.0,
                "mean_ready_to_assigned_min": 4.0,
                "mean_rider_utilization": 0.7,
                "delivered_count": 8,
            },
        }
    )
    m = extract_metrics(res, rider_count=5)
    assert m["total_routed_km"] == 12.5
    assert m["mean_creation_to_delivered_min"] == 30.0
    assert m["rider_count"] == 5
    assert m["delivered_count"] == 8


def test_aggregate_silo_weighted():
    per_pool = [
        {
            "mean_creation_to_delivered_min": 30.0,
            "total_routed_km": 10.0,
            "mean_rider_utilization": 0.8,
            "mean_ready_to_assigned_min": 5.0,
            "delivered_count": 10,
            "rider_count": 2,
            "error": None,
        },
        {
            "mean_creation_to_delivered_min": 50.0,
            "total_routed_km": 20.0,
            "mean_rider_utilization": 0.4,
            "mean_ready_to_assigned_min": 15.0,
            "delivered_count": 10,
            "rider_count": 2,
            "error": None,
        },
    ]
    agg = aggregate_silo_metrics(per_pool)
    assert agg["total_routed_km"] == 30.0
    assert agg["mean_creation_to_delivered_min"] == 40.0  # (30*10+50*10)/20
    assert agg["mean_rider_utilization"] == 0.6  # (0.8*2+0.4*2)/4
    assert agg["delivered_count"] == 20
    assert agg["rider_count"] == 4


def test_aggregate_seeds_mean_std():
    rows = [
        {"total_routed_km": 10.0, "mean_creation_to_delivered_min": 20.0, "mean_rider_utilization": 0.5, "mean_ready_to_assigned_min": 2.0, "delivered_count": 5},
        {"total_routed_km": 12.0, "mean_creation_to_delivered_min": 24.0, "mean_rider_utilization": 0.7, "mean_ready_to_assigned_min": 4.0, "delivered_count": 7},
    ]
    agg = aggregate_seeds(rows)
    assert agg["n_seeds"] == 2
    assert agg["total_routed_km_mean"] == 11.0
    assert agg["total_routed_km_std"] is not None and agg["total_routed_km_std"] > 0
    assert agg["mean_creation_to_delivered_min_mean"] == 22.0


def test_aggregate_seeds_handles_none():
    rows = [{"total_routed_km": None, "mean_creation_to_delivered_min": None, "mean_rider_utilization": None, "mean_ready_to_assigned_min": None, "delivered_count": 0}]
    agg = aggregate_seeds(rows)
    assert agg["total_routed_km_mean"] is None


def test_real_config_files_parse_and_build():
    for name in ("experiment-quick.yaml", "experiment-full.yaml"):
        cfg = load_experiment_config(PROFILES / name)
        assert cfg.scenarios and cfg.loads and cfg.seeds
        sc = build_scenario_def(cfg, cfg.scenarios[0], cfg.loads[0], seed=cfg.seeds[0])
        assert len(sc.riders) == cfg.loads[0].riders
        assert len(sc.businesses) == len(cfg.businesses)
