#!/usr/bin/env python3
"""Genera documentacion/nfr-metricas-reporte.md desde líneas NFR_* del log de benchmark."""

from __future__ import annotations

import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path


def main() -> None:
    if len(sys.argv) != 3:
        print("Uso: generate-nfr-report.py <log> <reporte.md>", file=sys.stderr)
        sys.exit(1)

    raw_path = Path(sys.argv[1])
    report_path = Path(sys.argv[2])
    lines = [
        ln
        for ln in raw_path.read_text(encoding="utf-8", errors="replace").splitlines()
        if ln.startswith("NFR_")
    ]

    sections: list[str] = []
    notes: list[str] = []
    metrics: list[tuple[str, str, str, str, float, str]] = []
    metric_re = re.compile(
        r"NFR_METRIC category=(\S+) scenario=(\S+) endpoint=(\S+) "
        r"metric=(\S+) value=([\d.]+) unit=(\S+)"
    )

    for line in lines:
        if line.startswith("NFR_SECTION "):
            sections.append(line[len("NFR_SECTION ") :].replace("_", " "))
        elif line.startswith("NFR_NOTE "):
            notes.append(line[len("NFR_NOTE ") :].replace("_", " "))
        else:
            m = metric_re.search(line)
            if m:
                cat, scen, ep, metric, val, unit = m.groups()
                metrics.append((cat, scen, ep, metric, float(val), unit))

    grouped: dict[tuple[str, str, str], list[tuple[str, float, str]]] = defaultdict(list)
    for cat, scen, ep, metric, val, unit in metrics:
        grouped[(cat, scen, ep)].append((metric, val, unit))

    def pick(group: list[tuple[str, float, str]], metric: str) -> float | None:
        for m, v, _u in group:
            if m == metric:
                return v
        return None

    def fmt_ms(v: float | None) -> str:
        if v is None:
            return "—"
        return f"{v:.1f} ms" if v < 1000 else f"{v / 1000:.2f} s"

    def fmt_rps(v: float | None) -> str:
        if v is None:
            return "—"
        return f"{v:.0f} req/s"

    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    out: list[str] = []
    out.append("# Métricas RNF — reporte generado")
    out.append("")
    out.append(f"**Generado:** {now}  ")
    out.append("**Comando:** `./scripts/nfr-benchmark.sh`  ")
    out.append("**Log crudo:** `api/target/nfr-benchmark.log`")
    out.append("")
    out.append(
        "> Entorno: JUnit + Spring Boot embebido (HTTP real) + H2. "
        "Opcional: sección deploy si se pasó `API_BASE_URL`."
    )
    out.append("")

    if sections:
        out.append("## Secciones medidas")
        for s in sections:
            out.append(f"- {s}")
        out.append("")

    out.append("## Resumen para el informe")
    out.append("")
    out.append("| Métrica | Escenario | p50 | p95 | Promedio | RPS |")
    out.append("|---------|-----------|-----|-----|----------|-----|")

    for key in sorted(grouped.keys()):
        cat, scen, ep = key
        g = grouped[key]
        if cat == "api_latency" and scen == "sequential":
            out.append(
                f"| Latencia API `{ep}` | secuencial n=100 | "
                f"{fmt_ms(pick(g, 'p50_ms'))} | {fmt_ms(pick(g, 'p95_ms'))} | "
                f"{fmt_ms(pick(g, 'avg_ms'))} | — |"
            )

    for key in sorted(grouped.keys()):
        cat, scen, ep = key
        g = grouped[key]
        if cat == "api_rps":
            out.append(
                f"| RPS API `{ep}` | {int(pick(g, 'concurrency') or 10)} workers, "
                f"n={int(pick(g, 'total_requests') or 200)} | — | — | — | "
                f"{fmt_rps(pick(g, 'rps'))} |"
            )

    for key in sorted(grouped.keys()):
        cat, scen, ep = key
        g = grouped[key]
        if cat == "planning_algo" and ep == "LocalGreedyPickupDeliveryOptimizer" and scen == "greedy_500":
            out.append(
                f"| Algoritmo greedy | 500 pedidos / 40 riders (40 iter.) | "
                f"{fmt_ms(pick(g, 'p50_ms'))} | {fmt_ms(pick(g, 'p95_ms'))} | "
                f"{fmt_ms(pick(g, 'avg_ms'))} | — |"
            )
        if cat == "planning_e2e" and scen == "assign_single_order":
            out.append(
                f"| Asignación E2E | 1 pedido READY + BD (25 iter.) | "
                f"{fmt_ms(pick(g, 'p50_ms'))} | {fmt_ms(pick(g, 'p95_ms'))} | "
                f"{fmt_ms(pick(g, 'avg_ms'))} | — |"
            )
        if cat == "planning_e2e" and scen == "assign_high_volume":
            out.append(
                f"| Asignación E2E volumen | 100 pedidos READY | — | — | "
                f"{fmt_ms(pick(g, 'elapsed_ms'))} | — |"
            )
        if cat == "api_deploy" and scen == "hey":
            out.append(
                f"| Latencia deploy `{ep}` | hey n=100 c=10 | — | "
                f"{fmt_ms(pick(g, 'p95_ms'))} | {fmt_ms(pick(g, 'avg_ms'))} | "
                f"{fmt_rps(pick(g, 'rps'))} |"
            )

    out.append("")
    out.append("## Detalle por categoría")
    out.append("")

    for key in sorted(grouped.keys()):
        cat, scen, ep = key
        g = sorted(grouped[key], key=lambda x: x[0])
        out.append(f"### {cat} — {scen} (`{ep}`)")
        out.append("")
        out.append("| Métrica | Valor | Unidad |")
        out.append("|---------|-------|--------|")
        for metric, val, unit in g:
            if unit == "ms":
                display = f"{val:.3f}"
            elif unit == "req_per_s":
                display = f"{val:.1f}"
            else:
                display = f"{val:.3f}".rstrip("0").rstrip(".")
            out.append(f"| `{metric}` | {display} | {unit} |")
        out.append("")

    if notes:
        out.append("## Notas de entorno")
        out.append("")
        for n in notes:
            out.append(f"- {n}")
        out.append("")

    out.append("## Comparación con objetivos RNF")
    out.append("")
    out.append("| Objetivo informe | Umbral | Métrica de este reporte |")
    out.append("|------------------|--------|-------------------------|")
    out.append("| Asignación + ruta p95 | < 3 s | `planning_e2e` p95_ms (E2E) y `planning_algo` p95_ms (núcleo) |")
    out.append("| Latencia API | referencia | `api_latency` sequential p95_ms |")
    out.append("| RPS | referencia | `api_rps` rps en `/health` |")
    out.append("")

    report_path.write_text("\n".join(out), encoding="utf-8")
    print(f"Reporte escrito en {report_path}")


if __name__ == "__main__":
    main()
