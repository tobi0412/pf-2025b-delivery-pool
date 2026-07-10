"""Agregación multi-seed y salida en tablas (CSV + Markdown) del experimento."""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from optimizer_bench.experiment import METRIC_KEYS, ExperimentRecord, aggregate_seeds

# Nombre legible + dirección (True = más alto es mejor).
METRIC_LABELS: Dict[str, tuple[str, bool]] = {
    "mean_creation_to_delivered_min": ("T. entrega (min)", False),
    "total_routed_km": ("Km totales", False),
    "mean_rider_utilization": ("Utilización", True),
    "mean_ready_to_assigned_min": ("Espera asig. (min)", False),
}


@dataclass
class AggregatedRow:
    experiment: str
    scenario: str
    load: str
    key: str
    agg: Dict[str, Any]


def aggregate_records(records: Sequence[ExperimentRecord]) -> List[AggregatedRow]:
    """Agrupa por (experiment, scenario, load, key) y agrega los seeds (media ± desvío)."""
    groups: Dict[tuple, List[Dict[str, Any]]] = {}
    order: List[tuple] = []
    for r in records:
        k = (r.experiment, r.scenario, r.load, r.key)
        if k not in groups:
            groups[k] = []
            order.append(k)
        groups[k].append(r.metrics)
    rows: List[AggregatedRow] = []
    for k in order:
        exp, scenario, load, key = k
        rows.append(AggregatedRow(exp, scenario, load, key, aggregate_seeds(groups[k])))
    return rows


def improvement_pct(pool: Optional[float], silo: Optional[float], higher_better: bool) -> Optional[float]:
    if pool is None or silo is None or silo == 0:
        return None
    diff = (pool - silo) if higher_better else (silo - pool)
    return round(diff / abs(silo) * 100.0, 1)


def _fmt(value: Optional[float], std: Optional[float] = None) -> str:
    if value is None:
        return "—"
    if std is None:
        return f"{value:.2f}"
    return f"{value:.2f} ± {std:.2f}"


def write_summary_csv(path: Path, rows: List[AggregatedRow]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = ["experiment", "scenario", "load", "key", "n_seeds", "delivered_count_mean"]
    for m in METRIC_KEYS:
        fieldnames += [f"{m}_mean", f"{m}_std"]
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for r in rows:
            row = {
                "experiment": r.experiment,
                "scenario": r.scenario,
                "load": r.load,
                "key": r.key,
                "n_seeds": r.agg.get("n_seeds"),
                "delivered_count_mean": r.agg.get("delivered_count_mean"),
            }
            for m in METRIC_KEYS:
                row[f"{m}_mean"] = r.agg.get(f"{m}_mean")
                row[f"{m}_std"] = r.agg.get(f"{m}_std")
            w.writerow(row)


def _table_a(rows: List[AggregatedRow]) -> List[str]:
    by_cell: Dict[tuple, Dict[str, AggregatedRow]] = {}
    cells: List[tuple] = []
    for r in rows:
        if r.experiment != "A_pool_vs_silo":
            continue
        cell = (r.scenario, r.load)
        if cell not in by_cell:
            by_cell[cell] = {}
            cells.append(cell)
        by_cell[cell][r.key] = r

    lines = ["## Tabla A — Pool vs Silo (optimizador del proyecto)", ""]
    lines.append("| Escenario | Carga | Métrica | Pool | Silo | Mejora pool |")
    lines.append("|-----------|-------|---------|------|------|-------------|")
    for cell in cells:
        scenario, load = cell
        pool = by_cell[cell].get("pool")
        silo = by_cell[cell].get("silo")
        for m, (label, higher) in METRIC_LABELS.items():
            pv = pool.agg.get(f"{m}_mean") if pool else None
            ps = pool.agg.get(f"{m}_std") if pool else None
            sv = silo.agg.get(f"{m}_mean") if silo else None
            ss = silo.agg.get(f"{m}_std") if silo else None
            imp = improvement_pct(pv, sv, higher)
            imp_str = "—" if imp is None else f"{imp:+.1f}%"
            lines.append(
                f"| {scenario} | {load} | {label} | {_fmt(pv, ps)} | {_fmt(sv, ss)} | {imp_str} |"
            )
    lines.append("")
    lines.append("Mejora pool > 0 = el pool compartido es mejor que los silos.")
    lines.append("")
    return lines


def _table_b(rows: List[AggregatedRow]) -> List[str]:
    lines = ["## Tabla B — Optimizador vs baselines (modo pool)", ""]
    header = "| Escenario | Carga | Estrategia |"
    sep = "|-----------|-------|------------|"
    for label, _ in METRIC_LABELS.values():
        header += f" {label} |"
        sep += "------|"
    lines.append(header)
    lines.append(sep)
    for r in rows:
        if r.experiment != "B_opt_vs_baselines":
            continue
        line = f"| {r.scenario} | {r.load} | {r.key} |"
        for m in METRIC_LABELS:
            line += f" {_fmt(r.agg.get(f'{m}_mean'), r.agg.get(f'{m}_std'))} |"
        lines.append(line)
    lines.append("")
    return lines


def write_markdown_report(path: Path, rows: List[AggregatedRow], *, title: str = "Experimento Pool vs Silo") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [f"# {title}", ""]
    lines += _table_a(rows)
    lines += _table_b(rows)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
