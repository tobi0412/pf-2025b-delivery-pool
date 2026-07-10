"""Genera un dashboard JPG (compartible) desde un reporte de `optimizer-bench experiment`.

Uso:
    python dashboard.py [report_dir]
    # sin argumento usa el reporte experiment más reciente en reports/

Lee records.json, agrega por (experimento, escenario, carga, key) con media ± desvío
entre seeds, y dibuja:
  - Tabla A: Pool vs Silo (4 métricas) con % de mejora del pool.
  - Tabla B: tiempo de entrega por estrategia (optimizador vs baselines).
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
from matplotlib.gridspec import GridSpec

REPORTS = Path(__file__).resolve().parent / "reports"

# métrica -> (etiqueta, más_alto_es_mejor, nota bajo el gráfico)
METRICS = {
    "mean_creation_to_delivered_min": (
        "Tiempo de entrega (min)",
        False,
        "Desde crear el pedido hasta entregarlo. Menor = mejor.",
    ),
    "total_routed_km": (
        "Km totales (proxy de costo)",
        False,
        "Kilómetros recorridos por toda la flota. Menor = mejor.",
    ),
    "mean_rider_utilization": (
        "Utilización de repartidores",
        True,
        "% del tiempo que los riders están ocupados (no idle). Mayor = mejor.",
    ),
    "mean_ready_to_assigned_min": (
        "Espera a asignación (min)",
        False,
        "Desde pedido listo hasta asignar rider. Menor = mejor.",
    ),
}

SCENARIO_LABEL = {
    "desbalanceado": "Demanda despareja",
    "neutro": "Demanda pareja",
}
LOAD_LABEL = {
    "ajustado": "carga ajustada\n(pocos riders)",
    "medio": "carga media\n(más riders)",
    "holgado": "carga holgada",
    "saturado": "carga saturada",
}

POOL_COLOR = "#16a085"
SILO_COLOR = "#e67e22"
STRAT_COLOR = "#2980b9"


def _latest_report() -> Path:
    dirs = sorted(REPORTS.glob("*-experiment-*"), key=lambda p: p.stat().st_mtime, reverse=True)
    for d in dirs:
        if (d / "records.json").exists():
            return d
    raise SystemExit("No hay reportes con records.json en reports/")


def load_df(report_dir: Path) -> pd.DataFrame:
    records = json.loads((report_dir / "records.json").read_text(encoding="utf-8"))
    df = pd.DataFrame(records)
    for m in METRICS:
        df[m] = pd.to_numeric(df[m], errors="coerce")
    return df


def agg(df: pd.DataFrame) -> pd.DataFrame:
    g = df.groupby(["experiment", "scenario", "load", "key"], as_index=False)
    mean = g[list(METRICS)].mean(numeric_only=True)
    std = g[list(METRICS)].std(numeric_only=True).fillna(0.0)
    for m in METRICS:
        mean[f"{m}_std"] = std[m]
    return mean


def _cell_label(scenario: str, load: str) -> str:
    sc = SCENARIO_LABEL.get(scenario, scenario.replace("_", " ").title())
    ld = LOAD_LABEL.get(load, load.replace("_", " "))
    return f"{sc}\n{ld}"


def plot_table_a(ax, data: pd.DataFrame, metric: str) -> None:
    label, higher, note = METRICS[metric]
    a = data[data["experiment"] == "A_pool_vs_silo"]
    cells = a[["scenario", "load"]].drop_duplicates().itertuples(index=False)
    cells = list(cells)
    x = np.arange(len(cells))
    w = 0.38
    pool_v, pool_e, silo_v, silo_e, imps = [], [], [], [], []
    for sc, ld in cells:
        prow = a[(a.scenario == sc) & (a.load == ld) & (a.key == "pool")]
        srow = a[(a.scenario == sc) & (a.load == ld) & (a.key == "silo")]
        pv = float(prow[metric].iloc[0]) if len(prow) else np.nan
        sv = float(srow[metric].iloc[0]) if len(srow) else np.nan
        pool_v.append(pv)
        silo_v.append(sv)
        pool_e.append(float(prow[f"{metric}_std"].iloc[0]) if len(prow) else 0.0)
        silo_e.append(float(srow[f"{metric}_std"].iloc[0]) if len(srow) else 0.0)
        if higher:
            imp = (pv - sv) / abs(sv) * 100 if sv else np.nan
        else:
            imp = (sv - pv) / abs(sv) * 100 if sv else np.nan
        imps.append(imp)

    ax.bar(x - w / 2, pool_v, w, yerr=pool_e, capsize=3, label="Pool", color=POOL_COLOR)
    ax.bar(x + w / 2, silo_v, w, yerr=silo_e, capsize=3, label="Silo", color=SILO_COLOR)
    ax.set_title(label, fontsize=12, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels([_cell_label(sc, ld) for sc, ld in cells], fontsize=7.5)
    ax.grid(axis="y", alpha=0.3)
    top = np.nanmax([np.nanmax(pool_v), np.nanmax(silo_v)]) or 1
    for i, imp in enumerate(imps):
        if not np.isnan(imp):
            ax.annotate(
                f"{imp:+.0f}%",
                (x[i], max(pool_v[i], silo_v[i]) + top * 0.04),
                ha="center", fontsize=8, fontweight="bold",
                color="#1e8449" if imp >= 0 else "#c0392b",
            )
    ax.set_ylim(0, top * 1.2)
    ax.text(0.5, -0.28, note + "  ·  %+ = ventaja del pool", transform=ax.transAxes,
            ha="center", va="top", fontsize=7.5, color="#666")


def plot_table_b(ax, data: pd.DataFrame, metric: str = "mean_creation_to_delivered_min") -> None:
    label, _, note = METRICS[metric]
    b = data[data["experiment"] == "B_opt_vs_baselines"].copy()
    cells = list(b[["scenario", "load"]].drop_duplicates().itertuples(index=False))
    strategies = list(dict.fromkeys(b["key"]))  # preserva orden
    x = np.arange(len(cells))
    n = len(strategies)
    w = 0.8 / max(n, 1)
    cmap = plt.get_cmap("tab10")
    for j, strat in enumerate(strategies):
        vals = []
        for sc, ld in cells:
            row = b[(b.scenario == sc) & (b.load == ld) & (b.key == strat)]
            vals.append(float(row[metric].iloc[0]) if len(row) else np.nan)
        color = POOL_COLOR if strat == "local" else cmap(j % 10)
        ax.bar(x + (j - n / 2) * w + w / 2, vals, w, label=strat, color=color)
    ax.set_title(f"Optimizador vs baselines — {label} (solo modo pool)", fontsize=12, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels([_cell_label(sc, ld) for sc, ld in cells], fontsize=8)
    ax.grid(axis="y", alpha=0.3)
    ax.legend(ncol=min(n, 7), fontsize=8, loc="upper center", bbox_to_anchor=(0.5, -0.18))
    ax.text(
        0.5, -0.38,
        note + "  ·  local = optimizador del proyecto · el resto = baselines",
        transform=ax.transAxes, ha="center", va="top", fontsize=7.5, color="#666",
    )


def build(report_dir: Path) -> Path:
    df = load_df(report_dir)
    data = agg(df)
    manifest = json.loads((report_dir / "manifest.json").read_text(encoding="utf-8"))
    n_seeds = len(manifest.get("seeds", []))

    fig = plt.figure(figsize=(15, 14))
    gs = GridSpec(3, 2, figure=fig, hspace=0.55, wspace=0.22, top=0.88, bottom=0.10)

    fig.suptitle("DeliveryPool — Beneficio del pool compartido", fontsize=18, fontweight="bold", y=0.975)
    fig.text(
        0.5, 0.945,
        f"Pool vs Silo y optimizador vs baselines  ·  {manifest.get('name','')}  ·  "
        f"{n_seeds} repeticiones (media ± desvío)  ·  %+ = ventaja del pool",
        ha="center", fontsize=11, color="#555",
    )
    fig.text(
        0.5, 0.915,
        "Eje X: escenario de demanda × nivel de carga  ·  "
        "ajustada = pocos riders  ·  media = más riders  ·  "
        "Pool = flota compartida  ·  Silo = flota propia por comercio",
        ha="center", fontsize=9, color="#777",
    )

    metrics = list(METRICS)
    positions = [gs[0, 0], gs[0, 1], gs[1, 0], gs[1, 1]]
    for pos, m in zip(positions, metrics):
        plot_table_a(fig.add_subplot(pos), data, m)

    handles = [
        plt.Rectangle((0, 0), 1, 1, color=POOL_COLOR),
        plt.Rectangle((0, 0), 1, 1, color=SILO_COLOR),
    ]
    fig.legend(handles, ["Pool compartido", "Silos (1 comercio c/u)"], loc="upper right",
               bbox_to_anchor=(0.98, 0.90), fontsize=10, frameon=True)

    plot_table_b(fig.add_subplot(gs[2, :]), data)

    out = report_dir / "dashboard.jpg"
    fig.savefig(out, dpi=150, format="jpg", bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return out


if __name__ == "__main__":
    rd = Path(sys.argv[1]) if len(sys.argv) > 1 else _latest_report()
    print(build(rd))
