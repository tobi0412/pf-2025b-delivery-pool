"""Tests de agregación de registros y salida en tablas."""

from __future__ import annotations

import csv

from optimizer_bench.experiment import ExperimentRecord
from optimizer_bench.experiment_report import (
    aggregate_records,
    improvement_pct,
    write_markdown_report,
    write_summary_csv,
)


def _metrics(ct, km, util, wait, delivered=8, error=None):
    return {
        "mean_creation_to_delivered_min": ct,
        "total_routed_km": km,
        "mean_rider_utilization": util,
        "mean_ready_to_assigned_min": wait,
        "delivered_count": delivered,
        "error": error,
    }


def _records():
    recs = []
    # Dos seeds de pool y silo en un escenario/carga
    for seed in (1, 2):
        recs.append(ExperimentRecord("A_pool_vs_silo", "desbal", "ajustado", "pool", seed, _metrics(30 + seed, 10, 0.8, 4)))
        recs.append(ExperimentRecord("A_pool_vs_silo", "desbal", "ajustado", "silo", seed, _metrics(50 + seed, 18, 0.4, 12)))
        recs.append(ExperimentRecord("B_opt_vs_baselines", "desbal", "ajustado", "local", seed, _metrics(30 + seed, 10, 0.8, 4)))
        recs.append(ExperimentRecord("B_opt_vs_baselines", "desbal", "ajustado", "random", seed, _metrics(60 + seed, 22, 0.3, 20)))
    return recs


def test_improvement_pct_direction():
    # menor es mejor (tiempo): pool=30, silo=50 -> +40%
    assert improvement_pct(30.0, 50.0, higher_better=False) == 40.0
    # mayor es mejor (utilización): pool=0.8, silo=0.4 -> +100%
    assert improvement_pct(0.8, 0.4, higher_better=True) == 100.0
    assert improvement_pct(None, 0.4, higher_better=True) is None


def test_aggregate_records_groups_seeds():
    rows = aggregate_records(_records())
    pool = next(r for r in rows if r.experiment == "A_pool_vs_silo" and r.key == "pool")
    assert pool.agg["n_seeds"] == 2
    assert pool.agg["total_routed_km_mean"] == 10.0


def test_write_csv_and_markdown(tmp_path):
    rows = aggregate_records(_records())
    csv_path = tmp_path / "summary.csv"
    md_path = tmp_path / "report.md"
    write_summary_csv(csv_path, rows)
    write_markdown_report(md_path, rows)

    with csv_path.open() as f:
        data = list(csv.DictReader(f))
    assert any(r["key"] == "pool" for r in data)
    assert "total_routed_km_mean" in data[0]

    md = md_path.read_text()
    assert "Tabla A — Pool vs Silo" in md
    assert "Tabla B — Optimizador vs baselines" in md
    assert "Mejora pool" in md
    # El pool debe mostrar mejora positiva en tiempo de entrega
    assert "+" in md
