"""One-pager ejecutivo (PNG + PDF) por escenario, en lenguaje de negocio.

Uso:
    python executive_onepager.py [report_dir]

Genera un PDF/PNG por escenario presente en el reporte (p. ej. onepager-desbalanceado.pdf).
Cada página es autocontenida: explica qué es el escenario, el setup de la simulación
y los resultados pool vs. silo para ese caso.
"""

from __future__ import annotations

import json
import sys
import textwrap
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import yaml
from matplotlib.patches import FancyBboxPatch

REPORTS = Path(__file__).resolve().parent / "reports"
BENCH = Path(__file__).resolve().parent

TEAL = "#0E8C7F"
TEAL_DK = "#0a5d54"
ORANGE = "#E8843C"
INK = "#1f2d3d"
GREY = "#6b7785"
CARD_BG = "#f4f7f6"
CONTEXT_BG = "#eef5f3"

LOAD_LABEL = {
    "ajustado": "Carga ajustada",
    "medio": "Carga media",
    "holgado": "Carga holgada",
    "saturado": "Carga saturada",
}

# Etiquetas de eje X: nombre + qué significa (para no depender del glosario).
LOAD_AXIS = {
    "ajustado": "Ajustada\n(pocos riders)",
    "medio": "Media\n(más riders)",
    "holgado": "Holgada\n(muchos riders)",
    "saturado": "Saturada\n(muy pocos riders)",
}

CHART_FOOTNOTES = {
    "mean_creation_to_delivered_min": "",
    "mean_ready_to_assigned_min": "",
}

SCENARIO_META: dict[str, dict[str, str]] = {
    "desbalanceado": {
        "title": "Demanda despareja con hora pico",
        "tagline": "Un comercio concentra la mayoría de los pedidos y tiene un pico a la hora del almuerzo.",
        "purpose": "Donde el pool aporta más: riders ociosos de comercios tranquilos cubren el pico del comercio caliente.",
        "compare_note": "Mismo total de repartidores; en silo cada comercio tiene flota fija (reparto equitativo).",
    },
    "neutro": {
        "title": "Demanda pareja entre comercios",
        "tagline": "Misma tasa de pedidos por comercio, sin multiplicador de hora pico.",
        "purpose": "Control honesto: el pool no tiene ventaja artificial por desbalance de demanda.",
        "compare_note": "Mismo total de repartidores; en silo cada comercio opera con flota propia aislada.",
    },
}


def _latest_report() -> Path:
    dirs = sorted(REPORTS.glob("*-experiment-*"), key=lambda p: p.stat().st_mtime, reverse=True)
    for d in dirs:
        if (d / "records.json").exists():
            return d
    raise SystemExit("No hay reportes con records.json en reports/")


def _load_config(manifest: dict) -> dict[str, Any]:
    rel = manifest.get("config_path")
    if not rel:
        return {}
    path = Path(rel)
    if not path.is_absolute():
        path = BENCH / path
    if not path.exists():
        return {}
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def _scenario_demand_summary(scenario_key: str, config: dict) -> str:
    for sc in config.get("scenarios") or []:
        if sc.get("name") != scenario_key:
            continue
        demand = sc.get("demand") or {}
        parts = []
        for biz in config.get("businesses") or []:
            key = biz.get("key")
            d = demand.get(key) or {}
            lam = d.get("lambda_per_min")
            if lam is None:
                continue
            peak = d.get("peak_multiplier")
            label = biz.get("name", key)
            if peak and float(peak) > 1:
                parts.append(f"{label}: alta (×{peak:.0f} pico)")
            else:
                parts.append(f"{label}: {float(lam):.2f}/min")
        return " · ".join(parts) if parts else ""
    return ""


def _peak_summary(config: dict, scenario_key: str) -> str:
    for sc in config.get("scenarios") or []:
        if sc.get("name") != scenario_key:
            continue
        demand = sc.get("demand") or {}
        has_peak = any((d.get("peak_multiplier") or 1) > 1 for d in demand.values())
        if not has_peak:
            return "Sin ventana de hora pico"
    peak = config.get("peak") or {}
    start, end = peak.get("start_min"), peak.get("end_min")
    if start is not None and end is not None:
        return f"Hora pico sim: min {int(start)}–{int(end)}"
    return "Con hora pico configurada"


def load(report_dir: Path):
    recs = json.loads((report_dir / "records.json").read_text(encoding="utf-8"))
    df = pd.DataFrame(recs)
    for c in [
        "mean_creation_to_delivered_min",
        "total_routed_km",
        "mean_rider_utilization",
        "mean_ready_to_assigned_min",
    ]:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    a = df[df.experiment == "A_pool_vs_silo"]
    return df, a


def _val(a: pd.DataFrame, scenario: str, load: str, key: str, col: str) -> float:
    row = a[(a.scenario == scenario) & (a.load == load) & (a.key == key)]
    return float(row[col].mean()) if len(row) else np.nan


def _imp(pool: float, silo: float, higher: bool = False) -> float:
    if silo == 0 or np.isnan(pool) or np.isnan(silo):
        return np.nan
    return ((pool - silo) if higher else (silo - pool)) / abs(silo) * 100


def kpis_for_scenario(a: pd.DataFrame, scenario: str) -> dict[str, float]:
    loads = list(dict.fromkeys(a[a.scenario == scenario]["load"]))
    t, w, k, wins = [], [], [], 0
    for ld in loads:
        p_t = _val(a, scenario, ld, "pool", "mean_creation_to_delivered_min")
        s_t = _val(a, scenario, ld, "silo", "mean_creation_to_delivered_min")
        p_w = _val(a, scenario, ld, "pool", "mean_ready_to_assigned_min")
        s_w = _val(a, scenario, ld, "silo", "mean_ready_to_assigned_min")
        p_k = _val(a, scenario, ld, "pool", "total_routed_km")
        s_k = _val(a, scenario, ld, "silo", "total_routed_km")
        it = _imp(p_t, s_t)
        t.append(it)
        w.append(_imp(p_w, s_w))
        k.append(_imp(p_k, s_k))
        if it > 0:
            wins += 1
    n = max(len(loads), 1)
    return {
        "time_avg": float(np.nanmean(t)),
        "time_max": float(np.nanmax(t)) if t else np.nan,
        "wait_avg": float(np.nanmean(w)),
        "km_avg": float(np.nanmean(k)),
        "win_pct": 100 * wins / n,
    }


def _wrap(text: str, width: int) -> str:
    return "\n".join(textwrap.wrap(text, width=width)) or text


def _card(fig, x, y, w, h, big, label, sub, color):
    """KPI card: número + una sola línea de texto (label · sub) centrada, lejos del borde."""
    ax = fig.add_axes([x, y, w, h])
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.add_patch(
        FancyBboxPatch(
            (0.05, 0.12),
            0.90,
            0.76,
            boxstyle="round,pad=0.02,rounding_size=0.04",
            facecolor=CARD_BG,
            edgecolor=color,
            linewidth=2,
            clip_on=False,
        )
    )
    caption = label if not sub else f"{label}\n{sub}"
    ax.text(0.5, 0.66, big, ha="center", va="center", fontsize=22, fontweight="bold", color=color)
    ax.text(
        0.5,
        0.34,
        caption,
        ha="center",
        va="center",
        fontsize=8.5,
        fontweight="bold",
        color=INK,
        linespacing=1.25,
    )


def _context_panel(fig, y, h, lines: list[str]):
    """Panel de contexto: bullets con espaciado uniforme y wrap por línea."""
    ax = fig.add_axes([0.035, y, 0.93, h])
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.add_patch(
        FancyBboxPatch(
            (0, 0),
            1,
            1,
            boxstyle="round,pad=0,rounding_size=0.02",
            facecolor=CONTEXT_BG,
            edgecolor=TEAL,
            linewidth=1.2,
            alpha=0.95,
        )
    )
    ax.text(0.02, 0.92, "Contexto del escenario", fontsize=10, fontweight="bold", color=TEAL_DK, va="top")

    bullets = [ln.strip() for ln in lines if ln and ln.strip()]
    if not bullets:
        return
    # Cada bullet en su propia línea (con wrap); espaciado proporcional
    top = 0.78
    bottom = 0.06
    n = len(bullets)
    step = (top - bottom) / max(n, 1)
    for i, ln in enumerate(bullets):
        yy = top - i * step
        wrapped = textwrap.fill(ln, width=112)
        ax.text(0.02, yy, "•", fontsize=8.2, color=TEAL_DK, va="top", fontweight="bold")
        ax.text(
            0.045,
            yy,
            wrapped,
            fontsize=7.6,
            color=INK,
            va="top",
            ha="left",
            linespacing=1.2,
            family="sans-serif",
        )


def _load_axis_label(load: str, config: dict) -> str:
    base = LOAD_AXIS.get(load, LOAD_LABEL.get(load, load.replace("_", " ").title()))
    riders = None
    for item in config.get("loads") or []:
        if item.get("name") == load:
            riders = item.get("riders")
            break
    if riders is not None and "\n" in base:
        first = base.split("\n", 1)[0]
        return f"{first}\n({riders} riders)"
    return base


def _bar_by_load(
    ax,
    a: pd.DataFrame,
    scenario: str,
    col: str,
    title: str,
    unit: str,
    config: dict,
    lower_better: bool = True,
):
    loads = list(dict.fromkeys(a[a.scenario == scenario]["load"]))
    x = np.arange(len(loads))
    w = 0.36
    pool = [_val(a, scenario, ld, "pool", col) for ld in loads]
    silo = [_val(a, scenario, ld, "silo", col) for ld in loads]
    ax.bar(x - w / 2, pool, w, label="Pool compartido", color=TEAL)
    ax.bar(x + w / 2, silo, w, label="Comercios aislados (silo)", color=ORANGE)
    top = max(max(pool), max(silo)) or 1
    for i, _ld in enumerate(loads):
        imp = _imp(pool[i], silo[i], higher=not lower_better)
        bar_top = max(pool[i], silo[i])
        ax.text(x[i] - w / 2, pool[i] + top * 0.015, f"{pool[i]:.0f}", ha="center", va="bottom", fontsize=7, color=GREY)
        ax.text(x[i] + w / 2, silo[i] + top * 0.015, f"{silo[i]:.0f}", ha="center", va="bottom", fontsize=7, color=GREY)
        if not np.isnan(imp):
            ax.annotate(
                f"{imp:+.0f}%",
                (x[i], bar_top + top * 0.10),
                ha="center",
                fontsize=10,
                fontweight="bold",
                color=TEAL_DK,
            )
    ax.set_title(title, fontsize=11.5, fontweight="bold", color=INK, pad=6)
    ax.set_xticks(x)
    ax.set_xticklabels([_load_axis_label(ld, config) for ld in loads], fontsize=8.5, color=INK)
    ax.set_ylabel(unit, fontsize=7.5, color=GREY)
    ax.set_ylim(0, top * 1.35)
    for sp in ["top", "right"]:
        ax.spines[sp].set_visible(False)
    ax.tick_params(left=False)
    ax.set_yticklabels([])
    note = CHART_FOOTNOTES.get(col)
    if note:
        ax.text(0.5, -0.28, note, transform=ax.transAxes, ha="center", va="top", fontsize=6.5, color=GREY)


def _context_lines(scenario: str, manifest: dict, config: dict) -> list[str]:
    meta = SCENARIO_META.get(scenario, {})
    n_biz = len(config.get("businesses") or [])
    n_seeds = len(manifest.get("seeds") or [])
    window = int(manifest.get("window_minutes") or config.get("window_minutes") or 120)
    loads = manifest.get("loads") or config.get("loads") or []
    load_txt = ", ".join(f"{LOAD_LABEL.get(l['name'], l['name'])} ({l['riders']} repart.)" for l in loads)

    load_explain = []
    for l in loads:
        name = l.get("name")
        riders = l.get("riders")
        if name == "ajustado":
            load_explain.append(f"ajustada = flota justa ({riders} riders)")
        elif name == "medio":
            load_explain.append(f"media = más holgada ({riders} riders)")
        else:
            load_explain.append(f"{LOAD_LABEL.get(name, name)} ({riders} riders)")

    lines = [
        f"Qué es: {meta.get('title', scenario)} — {meta.get('tagline', '')}",
        meta.get("purpose", ""),
        _scenario_demand_summary(scenario, config) or "Demanda Poisson con seed reproducible.",
        f"Setup: {n_biz} comercios · {window} min sim · {n_seeds} repeticiones · niveles: {load_txt}",
        "Niveles de carga: " + " · ".join(load_explain) if load_explain else "",
        _peak_summary(config, scenario),
        meta.get(
            "compare_note",
            "Pool = flota compartida vs. silo = flota propia por comercio (mismo total de repartidores).",
        ),
        "En los gráficos: verde = pool · naranja = silo · %+ = ventaja del pool · menor tiempo/espera = mejor.",
    ]
    return [ln for ln in lines if ln and ln.strip()]


def build_scenario(report_dir: Path, scenario: str) -> tuple[Path, Path]:
    _, a = load(report_dir)
    k = kpis_for_scenario(a, scenario)
    manifest = json.loads((report_dir / "manifest.json").read_text(encoding="utf-8"))
    config = _load_config(manifest)
    meta = SCENARIO_META.get(scenario, {})
    n_seeds = len(manifest.get("seeds", []))

    fig = plt.figure(figsize=(11.7, 8.27))
    fig.patch.set_facecolor("white")

    head = fig.add_axes([0, 0.91, 1, 0.09])
    head.axis("off")
    head.add_patch(plt.Rectangle((0, 0), 1, 1, color=TEAL))
    head.text(0.035, 0.68, "DeliveryPool", fontsize=20, fontweight="bold", color="white", va="center")
    head.text(
        0.035,
        0.28,
        meta.get("title", scenario.replace("_", " ").title()),
        fontsize=12.5,
        color="#e8f6f3",
        va="center",
    )
    head.text(0.965, 0.5, f"Escenario: {scenario}", fontsize=10, color="#cdebe5", va="center", ha="right")

    ctx_lines = _context_lines(scenario, manifest, config)
    _context_panel(fig, 0.70, 0.185, ctx_lines)

    y, h, w = 0.48, 0.195, 0.29
    xs = [0.035, 0.355, 0.675]
    _card(fig, xs[0], y, w, h, f"−{k['time_avg']:.0f}%", "Entregas más rápidas", "vs. silos", TEAL)
    _card(fig, xs[1], y, w, h, f"−{k['wait_avg']:.0f}%", "Menos espera", "hasta asignar", TEAL)
    _card(fig, xs[2], y, w, h, f"−{k['km_avg']:.0f}%", "Menos km", "menor costo", ORANGE)

    # Charts más arriba; leyenda debajo sin notas que se pisen
    ax1 = fig.add_axes([0.06, 0.14, 0.40, 0.28])
    _bar_by_load(
        ax1, a, scenario, "mean_creation_to_delivered_min",
        "Tiempo de entrega", "min (menor = mejor)", config,
    )
    ax2 = fig.add_axes([0.56, 0.14, 0.40, 0.28])
    _bar_by_load(
        ax2, a, scenario, "mean_ready_to_assigned_min",
        "Espera hasta asignar repartidor", "min (menor = mejor)", config,
    )

    handles, labels = ax1.get_legend_handles_labels()
    fig.legend(
        handles,
        labels,
        loc="lower center",
        bbox_to_anchor=(0.5, 0.045),
        ncol=2,
        fontsize=9,
        frameon=False,
        columnspacing=1.8,
    )

    foot = fig.add_axes([0, 0, 1, 0.04])
    foot.axis("off")
    foot.text(
        0.5,
        0.4,
        f"Simulación CABA · rutas reales · optimizador del proyecto vs. silos · "
        f"{n_seeds} repeticiones (promedio) · perfil {manifest.get('name', '')}",
        fontsize=7.5,
        color=GREY,
        va="center",
        ha="center",
    )

    out_png = report_dir / f"onepager-{scenario}.png"
    out_pdf = report_dir / f"onepager-{scenario}.pdf"
    fig.savefig(out_png, dpi=200, format="png", facecolor="white")
    fig.savefig(out_pdf, format="pdf", facecolor="white")
    plt.close(fig)
    return out_png, out_pdf


def build_all(report_dir: Path) -> list[tuple[Path, Path]]:
    manifest = json.loads((report_dir / "manifest.json").read_text(encoding="utf-8"))
    scenarios = manifest.get("scenarios") or []
    if not scenarios:
        _, a = load(report_dir)
        scenarios = list(dict.fromkeys(a["scenario"]))
    outputs = []
    for sc in scenarios:
        outputs.append(build_scenario(report_dir, sc))
    return outputs


if __name__ == "__main__":
    rd = Path(sys.argv[1]) if len(sys.argv) > 1 else _latest_report()
    for png, pdf in build_all(rd):
        print(png)
        print(pdf)
