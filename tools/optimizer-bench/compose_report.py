"""Reporte COMPUESTO: combina varias corridas (reports) y resume las métricas.

Uso:
    python compose_report.py                      # toma todas las corridas limpias en reports/
    python compose_report.py reports/A reports/B  # corridas específicas

Para cada corrida calcula la mejora del pool vs. silo en las 4 métricas (promediada
sobre escenarios/cargas/seeds) y un "Índice de beneficio del pool" (promedio de las 4).
Sale: composed_summary.csv + composed.png/pdf en reports/_composed/.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

REPORTS = Path(__file__).resolve().parent / "reports"
OUT_DIR = REPORTS / "_composed"

# métrica -> (etiqueta corta, más_alto_es_mejor)
METRICS = {
    "mean_creation_to_delivered_min": ("Tiempo entrega\n(menor = mejor)", False),
    "total_routed_km": ("Km / costo\n(menor = mejor)", False),
    "mean_rider_utilization": ("Utilización riders\n(% tiempo ocupados)", True),
    "mean_ready_to_assigned_min": ("Espera a asignar\n(menor = mejor)", False),
}
TEAL = "#0E8C7F"
ORANGE = "#E8843C"
INK = "#1f2d3d"


def _imp(pool, silo, higher):
    if silo == 0 or np.isnan(pool) or np.isnan(silo):
        return np.nan
    return ((pool - silo) if higher else (silo - pool)) / abs(silo) * 100


def discover_runs() -> list[Path]:
    runs = []
    for d in sorted(REPORTS.glob("*-experiment-*")):
        rec = d / "records.json"
        man = d / "manifest.json"
        if not rec.exists() or not man.exists():
            continue
        m = json.loads(man.read_text(encoding="utf-8"))
        total = m.get("records") or 0
        errs = m.get("error_records") or 0
        if total and errs / total < 0.2:  # solo corridas mayormente limpias
            runs.append(d)
    return runs


def run_label(d: Path) -> str:
    man = json.loads((d / "manifest.json").read_text(encoding="utf-8"))
    name = man.get("name", d.name)
    n_seeds = len(man.get("seeds", []))
    n_scen = len(man.get("scenarios", []))
    # id corto desde el timestamp de la carpeta (YYYYMMDDTHHMMSS-...) para distinguir corridas
    stamp = d.name.split("-")[0]
    short = f"{stamp[6:8]}/{stamp[9:11]}:{stamp[11:13]}" if len(stamp) >= 13 else d.name[:8]
    return f"{name} ({short})\n{n_scen} esc · {n_seeds} seeds"


def run_improvements(d: Path) -> dict:
    """Mejora % del pool por métrica (promedio sobre celdas) para una corrida."""
    recs = json.loads((d / "records.json").read_text(encoding="utf-8"))
    df = pd.DataFrame([r for r in recs if not r.get("error")])
    a = df[df.experiment == "A_pool_vs_silo"].copy()
    for c in METRICS:
        a[c] = pd.to_numeric(a[c], errors="coerce")
    out = {}
    for m, (_, higher) in METRICS.items():
        cells = a[["scenario", "load"]].drop_duplicates().itertuples(index=False)
        imps = []
        for sc, ld in cells:
            p = a[(a.scenario == sc) & (a.load == ld) & (a.key == "pool")][m].mean()
            s = a[(a.scenario == sc) & (a.load == ld) & (a.key == "silo")][m].mean()
            imps.append(_imp(p, s, higher))
        out[m] = float(np.nanmean(imps)) if imps else np.nan
    out["indice"] = float(np.nanmean([out[m] for m in METRICS]))
    return out


def build(runs: list[Path]) -> tuple[Path, Path, Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rows = []
    labels, indices, by_metric = [], [], {m: [] for m in METRICS}
    for d in runs:
        imp = run_improvements(d)
        labels.append(run_label(d))
        indices.append(imp["indice"])
        for m in METRICS:
            by_metric[m].append(imp[m])
        rows.append({
            "run": d.name,
            **{f"mejora_{METRICS[m][0]}_%": round(imp[m], 1) for m in METRICS},
            "indice_beneficio_%": round(imp["indice"], 1),
        })

    csv_path = OUT_DIR / "composed_summary.csv"
    pd.DataFrame(rows).to_csv(csv_path, index=False)

    fig = plt.figure(figsize=(13, 8))
    fig.patch.set_facecolor("white")
    fig.suptitle("DeliveryPool — Beneficio del pool compuesto entre corridas",
                 fontsize=17, fontweight="bold", color=INK, y=0.97)
    fig.text(0.5, 0.925, "Mejora del pool vs. comercios aislados (mayor = mejor) · promedio por corrida",
             ha="center", fontsize=11, color="#6b7785")

    # Panel 1: índice de beneficio por corrida
    ax1 = fig.add_axes([0.30, 0.55, 0.62, 0.33])
    y = np.arange(len(labels))
    bars = ax1.barh(y, indices, color=TEAL)
    ax1.set_yticks(y); ax1.set_yticklabels(labels, fontsize=9)
    ax1.invert_yaxis()
    ax1.set_title("Índice de beneficio del pool (promedio de las 4 métricas)", fontsize=12, fontweight="bold", color=INK)
    ax1.set_xlabel("% de mejora", fontsize=9, color="#6b7785")
    for sp in ["top", "right"]:
        ax1.spines[sp].set_visible(False)
    for yi, v in zip(y, indices):
        ax1.text(v + max(indices) * 0.01, yi, f"{v:+.0f}%", va="center", fontsize=10, fontweight="bold", color=TEAL)
    ax1.set_xlim(0, max(indices) * 1.2 if indices else 1)

    # Panel 2: mejora por métrica, agrupada por corrida
    ax2 = fig.add_axes([0.08, 0.14, 0.85, 0.30])
    metrics = list(METRICS)
    x = np.arange(len(metrics))
    n = len(runs)
    w = 0.8 / max(n, 1)
    cmap = plt.get_cmap("viridis")
    for j, d in enumerate(runs):
        vals = [by_metric[m][j] for m in metrics]
        ax2.bar(x + (j - n / 2) * w + w / 2, vals, w,
                label=run_label(d).replace("\n", " · "), color=cmap(0.15 + 0.7 * j / max(n - 1, 1)))
    ax2.set_xticks(x)
    ax2.set_xticklabels([METRICS[m][0] for m in metrics], fontsize=9)
    ax2.set_ylabel("% de mejora del pool", fontsize=9, color="#6b7785")
    ax2.set_title("Mejora del pool por métrica", fontsize=12, fontweight="bold", color=INK)
    ax2.axhline(0, color="#999", linewidth=0.8)
    for sp in ["top", "right"]:
        ax2.spines[sp].set_visible(False)
    ax2.grid(axis="y", alpha=0.3)
    ax2.legend(fontsize=8, ncol=min(n, 3), loc="upper center", bbox_to_anchor=(0.5, -0.18))
    fig.text(
        0.5, 0.02,
        "Utilización = % del tiempo que los riders están ocupados (no idle).  ·  "
        "Barras = mejora del pool vs. silo (positivo = el pool es mejor).",
        ha="center", fontsize=8, color="#6b7785",
    )

    png = OUT_DIR / "composed.png"
    pdf = OUT_DIR / "composed.pdf"
    fig.savefig(png, dpi=200, facecolor="white")
    fig.savefig(pdf, facecolor="white")
    plt.close(fig)
    return csv_path, png, pdf


if __name__ == "__main__":
    runs = [Path(p) for p in sys.argv[1:]] if len(sys.argv) > 1 else discover_runs()
    if not runs:
        raise SystemExit("No hay corridas limpias para componer en reports/")
    print(f"Componiendo {len(runs)} corrida(s):")
    for r in runs:
        print(f"  - {r.name}")
    csv_path, png, pdf = build(runs)
    print(csv_path)
    print(png)
    print(pdf)
