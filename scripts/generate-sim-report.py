#!/usr/bin/env python3
"""Genera documentacion/simulacion-resultados.md desde líneas SIM_* del log."""

from __future__ import annotations

import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

MODEL_BUSINESS_BUCKETS = (2, 3, 5, 8)
ALGORITHM_BUSINESSES = 5
ALGORITHM_RIDERS = 2
ALGORITHM_METRICS = (
    ("total_km", "KM recorridos", "km"),
    ("avg_delivery_min", "T. medio entrega", "min"),
    ("avg_wait_business_min", "Espera comercio", "min"),
    ("delivered_count", "Entregas / día", "count"),
)


def algo_label(scenario: str) -> str:
    suffix = f"_B{ALGORITHM_BUSINESSES}_R{ALGORITHM_RIDERS}"
    if scenario.startswith("POOL_") and scenario.endswith(suffix):
        return scenario[len("POOL_") : -len(suffix)]
    return scenario


def main() -> None:
    if len(sys.argv) != 3:
        print("Uso: generate-sim-report.py <log> <reporte.md>", file=sys.stderr)
        sys.exit(1)

    raw_path = Path(sys.argv[1])
    report_path = Path(sys.argv[2])
    lines = [
        ln
        for ln in raw_path.read_text(encoding="utf-8", errors="replace").splitlines()
        if ln.startswith("SIM_")
    ]

    notes: list[str] = []
    metrics: list[tuple[str, str, str, float, str]] = []
    metric_re = re.compile(
        r"SIM_METRIC category=(\S+) scenario=(\S+) metric=(\S+) value=([\d.+-eE]+) unit=(\S+)"
    )

    for line in lines:
        if line.startswith("SIM_NOTE "):
            notes.append(line[len("SIM_NOTE ") :].replace("_", " "))
        else:
            m = metric_re.search(line)
            if m:
                cat, scen, metric, val, unit = m.groups()
                metrics.append((cat, scen, metric, float(val), unit))

    grouped: dict[str, dict[str, float]] = defaultdict(dict)
    model: dict[str, dict[str, float]] = defaultdict(dict)
    for cat, scen, metric, val, _unit in metrics:
        if cat == "sim":
            grouped[scen][metric] = val
        elif cat == "model":
            model[scen][metric] = val

    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    out: list[str] = []
    out.append("# Simulación comparativa — resultados")
    out.append("")
    out.append(f"**Generado:** {now}  ")
    out.append("**Comando:** `./scripts/planning-comparison.sh`  ")
    out.append(f"**Log:** `{raw_path}`")
    out.append("")
    out.append(
        "> Franja almuerzo 12:00–15:00 (180 min), λ=6 pedidos/h/comercio, prep=5 min, replan=2 min."
    )
    out.append("")

    if notes:
        out.append("## Notas")
        for n in notes:
            out.append(f"- {n}")
        out.append("")

    out.append("## Comparación de algoritmos (pool cooperativo, media sobre N corridas)")
    out.append("")
    out.append(
        f"Escenario fijo: **B={ALGORITHM_BUSINESSES} comercios**, **R={ALGORITHM_RIDERS} repartidores**."
    )
    out.append("")
    out.append(
        "| Algoritmo | KM recorridos | T. medio entrega (min) | Espera comercio (min) | Entregas / día |"
    )
    out.append(
        "|-----------|---------------|------------------------|------------------------|----------------|"
    )

    def algo_row(scenario: str) -> None:
        g = grouped.get(scenario, {})
        if not g:
            return
        out.append(
            f"| {algo_label(scenario)} | "
            f"{g.get('total_km_mean', 0):.1f} | "
            f"{g.get('avg_delivery_min_mean', 0):.1f} | "
            f"{g.get('avg_wait_business_min_mean', 0):.1f} | "
            f"{g.get('delivered_count_mean', 0):.0f} |"
        )

    for scen in sorted(grouped.keys()):
        if scen.startswith("POOL_") and f"_B{ALGORITHM_BUSINESSES}_R{ALGORITHM_RIDERS}" in scen:
            algo_row(scen)

    out.append("")
    out.append("## Modelo cooperativo vs repartidor dedicado por comercio")
    out.append("")
    out.append(
        "Comparación con algoritmo **LOCAL**, **mismas semillas** por corrida, **R = B** repartidores "
        "y **media sobre 20 corridas**."
    )
    out.append("")
    out.append(
        "*Entregas a tiempo:* pedidos entregados dentro de la franja simulada (12:00–15:00)."
    )
    out.append("")
    out.append(
        "| B | Pool dist. (km) | Dedic. dist. (km) | Pool entregas a tiempo | Dedic. entregas a tiempo | "
        "Pool espera (min) | Dedic. espera (min) | Pool ocioso (min/rider) | Dedic. ocioso (min/rider) |"
    )
    out.append(
        "|---|-----------------|-------------------|------------------------|--------------------------|"
        "-----------------|---------------------|-------------------------|---------------------------|"
    )
    for b in MODEL_BUSINESS_BUCKETS:
        key = f"B{b}_misma_flota"
        m = model.get(key, {})
        if not m:
            continue
        pool_r, ded_r = b, b
        pool_km = m.get(f"POOL_R{pool_r}_km_mean", 0)
        ded_km = m.get(f"DEDICATED_R{ded_r}_km_mean", 0)
        pool_del = m.get(f"POOL_R{pool_r}_delivered_mean", 0)
        ded_del = m.get(f"DEDICATED_R{ded_r}_delivered_mean", 0)
        pool_wait = m.get(f"POOL_R{pool_r}_wait_min_mean", 0)
        ded_wait = m.get(f"DEDICATED_R{ded_r}_wait_min_mean", 0)
        pool_idle = m.get(f"POOL_R{pool_r}_idle_min_mean", 0)
        ded_idle = m.get(f"DEDICATED_R{ded_r}_idle_min_mean", 0)
        out.append(
            f"| {b} | {pool_km:.1f} | {ded_km:.1f} | {pool_del:.0f} | {ded_del:.0f} | "
            f"{pool_wait:.1f} | {ded_wait:.1f} | {pool_idle:.1f} | {ded_idle:.1f} |"
        )
    out.append("")
    out.append("## Detalle completo (algoritmos)")
    out.append("")
    for scen in sorted(grouped.keys()):
        if not (scen.startswith("POOL_") and f"_B{ALGORITHM_BUSINESSES}_R{ALGORITHM_RIDERS}" in scen):
            continue
        out.append(f"### {algo_label(scen)}")
        out.append("")
        out.append("| Métrica | Media | Desvío std |")
        out.append("|---------|-------|------------|")
        g = grouped[scen]
        for key, label, _unit in ALGORITHM_METRICS:
            mean = g.get(f"{key}_mean")
            std = g.get(f"{key}_std")
            if mean is not None:
                fmt = f"{mean:.0f}" if key == "delivered_count" else f"{mean:.3f}"
                std_fmt = f"{std:.3f}" if std is not None else "—"
                out.append(f"| {label} | {fmt} | {std_fmt} |")
        out.append("")

    report_path.write_text("\n".join(out), encoding="utf-8")
    print(f"Reporte escrito en {report_path}")


if __name__ == "__main__":
    main()
