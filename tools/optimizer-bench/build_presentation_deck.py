"""Deck de presentación en el estilo de los one-pagers (diapositivas 2–3).

Genera un PDF nuevo sin pisar presentation-stable.pdf.

Uso:
    python build_presentation_deck.py
    python build_presentation_deck.py --out reports/_composed/presentation-deck.pdf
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
from matplotlib.patches import FancyBboxPatch
from PIL import Image

BENCH = Path(__file__).resolve().parent
REPORTS = BENCH / "reports"
OUT_DIR = REPORTS / "_composed"

TEAL = "#0E8C7F"
TEAL_DK = "#0a5d54"
ORANGE = "#E8843C"
INK = "#1f2d3d"
GREY = "#6b7785"
CARD_BG = "#f4f7f6"
CONTEXT_BG = "#eef5f3"

DESB = REPORTS / "20260709T211803-experiment-stable-desbalanceado"
NEUTRO = REPORTS / "20260709T213210-experiment-stable-neutro"

METRICS = [
    ("mean_creation_to_delivered_min", "Tiempo de entrega", "min", False, "Desde crear el pedido hasta entregarlo."),
    ("total_routed_km", "Km totales", "km", False, "Kilómetros recorridos (proxy de costo)."),
    ("mean_rider_utilization", "Utilización de riders", "%", True, "% del tiempo ocupados (no idle)."),
    ("mean_ready_to_assigned_min", "Espera a asignación", "min", False, "Desde pedido listo hasta asignar rider."),
]

LOAD_AXIS = {
    "ajustado": "Ajustada\n(4 riders)",
    "medio": "Media\n(6 riders)",
}


def _wrap_header(fig, title: str, subtitle: str, right: str = ""):
    head = fig.add_axes([0, 0.91, 1, 0.09])
    head.axis("off")
    head.add_patch(plt.Rectangle((0, 0), 1, 1, color=TEAL))
    head.text(0.035, 0.68, title, fontsize=20, fontweight="bold", color="white", va="center")
    head.text(0.035, 0.28, subtitle, fontsize=12.5, color="#e8f6f3", va="center")
    if right:
        head.text(0.965, 0.5, right, fontsize=10, color="#cdebe5", va="center", ha="right")


def _context_box(fig, y: float, h: float, title: str, lines: list[str]):
    """Caja de contexto: título + bullets con espaciado uniforme."""
    ax = fig.add_axes([0.035, y, 0.93, h])
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.add_patch(
        FancyBboxPatch(
            (0, 0), 1, 1, boxstyle="round,pad=0,rounding_size=0.02",
            facecolor=CONTEXT_BG, edgecolor=TEAL, linewidth=1.2,
        )
    )
    ax.text(0.02, 0.88, title, fontsize=10, fontweight="bold", color=TEAL_DK, va="top")
    bullets = [ln.strip() for ln in lines if ln and ln.strip()]
    if not bullets:
        return
    # Espacio bajo el título → bullets; cada ítem con aire propio
    top = 0.68
    bottom = 0.10
    step = (top - bottom) / max(len(bullets), 1)
    for i, ln in enumerate(bullets):
        yy = top - i * step
        ax.text(0.02, yy, "•", fontsize=8.5, color=TEAL_DK, va="top", fontweight="bold")
        ax.text(0.045, yy, ln, fontsize=8.2, color=INK, va="top", linespacing=1.25)


def _card(fig, x, y, w, h, big, label, sub, color):
    ax = fig.add_axes([x, y, w, h])
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.add_patch(
        FancyBboxPatch(
            (0.05, 0.12), 0.90, 0.76, boxstyle="round,pad=0.02,rounding_size=0.04",
            facecolor=CARD_BG, edgecolor=color, linewidth=2, clip_on=False,
        )
    )
    ax.text(0.5, 0.66, big, ha="center", va="center", fontsize=22, fontweight="bold", color=color)
    ax.text(0.5, 0.34, f"{label}\n{sub}" if sub else label, ha="center", va="center",
            fontsize=8.5, fontweight="bold", color=INK, linespacing=1.25)


def _footer(fig, text: str):
    foot = fig.add_axes([0, 0, 1, 0.05])
    foot.axis("off")
    foot.text(0.5, 0.45, text, fontsize=7.5, color=GREY, va="center", ha="center")


def _imp(pool, silo, higher=False):
    if silo == 0 or np.isnan(pool) or np.isnan(silo):
        return np.nan
    return ((pool - silo) if higher else (silo - pool)) / abs(silo) * 100


def _load_a(report_dir: Path) -> pd.DataFrame:
    recs = json.loads((report_dir / "records.json").read_text(encoding="utf-8"))
    df = pd.DataFrame(recs)
    for m, *_ in METRICS:
        df[m] = pd.to_numeric(df[m], errors="coerce")
    return df[df.experiment == "A_pool_vs_silo"].copy()


def _val(a: pd.DataFrame, load: str, key: str, col: str) -> float:
    row = a[(a.load == load) & (a.key == key)]
    return float(row[col].mean()) if len(row) else np.nan


def _bar_pair(
    ax,
    a: pd.DataFrame,
    col: str,
    title: str,
    unit: str,
    higher: bool,
    note: str = "",
    *,
    show_note: bool = True,
    compact: bool = False,
):
    loads = list(dict.fromkeys(a["load"]))
    x = np.arange(len(loads))
    w = 0.36
    pool = [_val(a, ld, "pool", col) for ld in loads]
    silo = [_val(a, ld, "silo", col) for ld in loads]
    scale = 100.0 if col == "mean_rider_utilization" else 1.0
    pool_p = [v * scale for v in pool]
    silo_p = [v * scale for v in silo]
    ax.bar(x - w / 2, pool_p, w, label="Pool compartido", color=TEAL)
    ax.bar(x + w / 2, silo_p, w, label="Comercios aislados (silo)", color=ORANGE)
    top = max(max(pool_p), max(silo_p)) or 1
    for i, _ld in enumerate(loads):
        imp = _imp(pool[i], silo[i], higher=higher)
        bar_top = max(pool_p[i], silo_p[i])
        # Valor encima de cada barra; %+ más arriba para no pisarse
        ax.text(x[i] - w / 2, pool_p[i] + top * 0.015, f"{pool_p[i]:.0f}",
                ha="center", va="bottom", fontsize=7, color=GREY)
        ax.text(x[i] + w / 2, silo_p[i] + top * 0.015, f"{silo_p[i]:.0f}",
                ha="center", va="bottom", fontsize=7, color=GREY)
        if not np.isnan(imp):
            ax.annotate(
                f"{imp:+.0f}%",
                (x[i], bar_top + top * 0.10),
                ha="center", fontsize=9.5, fontweight="bold", color=TEAL_DK,
            )
    ax.set_title(title, fontsize=11 if compact else 11.5, fontweight="bold", color=INK, pad=4 if compact else 6)
    ax.set_xticks(x)
    tick_fs = 7.5 if compact else 8.5
    ax.set_xticklabels([LOAD_AXIS.get(ld, ld) for ld in loads], fontsize=tick_fs, color=INK)
    ax.set_ylabel(f"{unit} ({'mayor' if higher else 'menor'} = mejor)", fontsize=7, color=GREY)
    ax.set_ylim(0, top * 1.35)
    for sp in ["top", "right"]:
        ax.spines[sp].set_visible(False)
    ax.tick_params(left=False)
    ax.set_yticklabels([])
    if show_note and note:
        # Más abajo del eje X (2 líneas de label) para no chocar con ticks
        ax.text(0.5, -0.32, note + "  ·  %+ = ventaja del pool", transform=ax.transAxes,
                ha="center", va="top", fontsize=6.5, color=GREY)


def page_glossary(out: Path) -> Path:
    fig = plt.figure(figsize=(11.7, 8.27))
    fig.patch.set_facecolor("white")
    _wrap_header(fig, "DeliveryPool", "Cómo leer este reporte", "Glosario")

    sections = [
        ("Qué comparamos", [
            ("Pool compartido", "Varios comercios comparten la misma flota de repartidores."),
            ("Silo / aislados", "Cada comercio tiene su propia flota fija (mismo total de riders)."),
            ("% de mejora", "Cuánto mejora el pool vs. el silo. Positivo = el pool es mejor."),
        ]),
        ("Escenarios", [
            ("Desbalanceado", "Un comercio concentra pedidos y tiene hora pico (favorable al pool)."),
            ("Neutro", "Misma demanda en todos los comercios, sin pico (comparación honesta)."),
        ]),
        ("Niveles de carga", [
            ("Carga ajustada", "Pocos repartidores para la demanda (flota justa / apretada)."),
            ("Carga media", "Más repartidores: la flota está más holgada."),
        ]),
        ("Métricas", [
            ("Tiempo de entrega", "Minutos desde crear el pedido hasta entregarlo (menor = mejor)."),
            ("Espera a asignación", "Minutos desde pedido listo hasta asignar rider (menor = mejor)."),
            ("Km / costo", "Kilómetros totales recorridos (proxy de costo operativo)."),
            ("Utilización", "% del tiempo que los riders están ocupados. Más alto = mejor aprovechamiento."),
        ]),
    ]

    # Más aire entre título de sección y filas; cajas un poco más altas
    y = 0.84
    for title, items in sections:
        n = len(items)
        box_h = 0.052 + 0.044 * n
        ax = fig.add_axes([0.035, y - box_h, 0.93, box_h])
        ax.axis("off")
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
        ax.add_patch(
            FancyBboxPatch((0, 0), 1, 1, boxstyle="round,pad=0,rounding_size=0.02",
                           facecolor=CONTEXT_BG, edgecolor=TEAL, linewidth=1.0)
        )
        ax.text(0.02, 0.90, title, fontsize=9.5, fontweight="bold", color=TEAL_DK, va="top")
        top = 0.68
        bottom = 0.10
        step = (top - bottom) / max(n, 1)
        for i, (term, expl) in enumerate(items):
            yy = top - i * step
            ax.text(0.03, yy, term, fontsize=8.2, fontweight="bold",
                    color=ORANGE if "Silo" in term else TEAL, va="top")
            ax.text(0.28, yy, expl, fontsize=8.0, color=INK, va="top")
        y -= box_h + 0.020

    _footer(fig, "Las páginas siguientes usan estos mismos términos · estilo one-pager")
    fig.savefig(out, dpi=200, facecolor="white")
    plt.close(fig)
    return out


def page_detail(report_dir: Path, scenario_title: str, scenario_tag: str, out: Path) -> Path:
    """Detalle: las 4 métricas en 2×2, mismo estilo one-pager (sin solapes)."""
    a = _load_a(report_dir)
    manifest = json.loads((report_dir / "manifest.json").read_text(encoding="utf-8"))
    n_seeds = len(manifest.get("seeds", []))

    fig = plt.figure(figsize=(11.7, 8.27))
    fig.patch.set_facecolor("white")
    _wrap_header(fig, "DeliveryPool", scenario_title, f"4 métricas · {scenario_tag}")
    _context_box(
        fig, 0.78, 0.11,
        "Detalle Pool vs Silo",
        [
            "Verde = pool compartido · naranja = comercios aislados (silo).",
            "%+ = ventaja del pool respecto al silo (positivo = pool mejor).",
            f"Carga ajustada = 4 riders · media = 6 · {n_seeds} repeticiones.",
        ],
    )

    # 2×2 con hueco vertical amplio entre filas (labels X de arriba no tocan títulos de abajo)
    positions = [
        [0.07, 0.48, 0.39, 0.24],
        [0.56, 0.48, 0.39, 0.24],
        [0.07, 0.12, 0.39, 0.24],
        [0.56, 0.12, 0.39, 0.24],
    ]
    for pos, (col, title, unit, higher, _note) in zip(positions, METRICS):
        ax = fig.add_axes(pos)
        _bar_pair(ax, a, col, title, unit, higher, show_note=False, compact=True)

    # Leyenda en una sola línea bajo los charts, sin pisar labels X
    handles = [
        plt.Rectangle((0, 0), 1, 1, color=TEAL),
        plt.Rectangle((0, 0), 1, 1, color=ORANGE),
    ]
    fig.legend(
        handles,
        ["Pool compartido", "Comercios aislados (silo)"],
        loc="lower center",
        bbox_to_anchor=(0.5, 0.035),
        ncol=2,
        fontsize=8,
        frameon=False,
        columnspacing=1.5,
    )
    _footer(fig, f"Simulación CABA · {n_seeds} repeticiones · {manifest.get('name', '')}")
    fig.savefig(out, dpi=200, facecolor="white")
    plt.close(fig)
    return out


def page_extra_metrics(report_dir: Path, scenario_title: str, scenario_tag: str, out: Path) -> Path:
    """Página: km + utilización (mismo estilo)."""
    a = _load_a(report_dir)
    manifest = json.loads((report_dir / "manifest.json").read_text(encoding="utf-8"))
    n_seeds = len(manifest.get("seeds", []))

    km_imp = float(np.nanmean([
        _imp(_val(a, ld, "pool", "total_routed_km"), _val(a, ld, "silo", "total_routed_km"))
        for ld in dict.fromkeys(a["load"])
    ]))
    util_imp = float(np.nanmean([
        _imp(_val(a, ld, "pool", "mean_rider_utilization"), _val(a, ld, "silo", "mean_rider_utilization"), higher=True)
        for ld in dict.fromkeys(a["load"])
    ]))

    fig = plt.figure(figsize=(11.7, 8.27))
    fig.patch.set_facecolor("white")
    _wrap_header(fig, "DeliveryPool", scenario_title, f"Km y utilización · {scenario_tag}")
    _context_box(
        fig, 0.74, 0.14,
        "Costo operativo y aprovechamiento de flota",
        [
            "Km totales ≈ costo de combustible / desgaste · menor = mejor.",
            "Utilización = % del tiempo ocupados (no idle) · mayor = mejor.",
            "En demanda pareja (neutro) la utilización casi no cambia: no hay idle que reasignar.",
        ],
    )
    _card(fig, 0.12, 0.545, 0.35, 0.17, f"−{km_imp:.0f}%", "Menos km", "menor costo", ORANGE)
    util_big = f"+{util_imp:.0f}%" if util_imp >= 0 else f"{util_imp:.0f}%"
    _card(fig, 0.53, 0.545, 0.35, 0.17, util_big, "Utilización", "vs. silos", TEAL)

    ax1 = fig.add_axes([0.06, 0.16, 0.40, 0.30])
    _bar_pair(ax1, a, "total_routed_km", "Km totales", "km", False,
              "Kilómetros recorridos por la flota.", show_note=True)
    ax2 = fig.add_axes([0.56, 0.16, 0.40, 0.30])
    _bar_pair(ax2, a, "mean_rider_utilization", "Utilización de riders", "%", True,
              "% del tiempo ocupados (no idle).", show_note=True)
    handles, labels = ax1.get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", bbox_to_anchor=(0.5, 0.04), ncol=2, fontsize=9, frameon=False)
    _footer(fig, f"Simulación CABA · {n_seeds} repeticiones · {manifest.get('name', '')}")
    fig.savefig(out, dpi=200, facecolor="white")
    plt.close(fig)
    return out


def page_composed(desb: Path, neutro: Path, out: Path) -> Path:
    """Resumen compuesto en estilo one-pager."""
    rows = []
    for d, name in [(desb, "Desbalanceado"), (neutro, "Neutro")]:
        a = _load_a(d)
        row = {"name": name}
        for col, _t, _u, higher, _n in METRICS:
            vals = [
                _imp(_val(a, ld, "pool", col), _val(a, ld, "silo", col), higher=higher)
                for ld in dict.fromkeys(a["load"])
            ]
            row[col] = float(np.nanmean(vals))
        row["indice"] = float(np.nanmean([row[c] for c, *_ in METRICS]))
        rows.append(row)

    fig = plt.figure(figsize=(11.7, 8.27))
    fig.patch.set_facecolor("white")
    _wrap_header(fig, "DeliveryPool", "Resumen entre escenarios", "Compuesto")
    _context_box(
        fig, 0.74, 0.14,
        "Qué es esta página",
        [
            "Promedio de la mejora del pool vs. silo en cada escenario (8 repeticiones c/u).",
            "Índice = promedio de las 4 métricas · positivo = el pool es mejor.",
            "Desbalanceado = demanda despareja con pico · Neutro = demanda pareja (control).",
            "Barras = % de mejora del pool vs. silo en cada métrica.",
        ],
    )

    _card(fig, 0.12, 0.545, 0.35, 0.17, f"+{rows[0]['indice']:.0f}%", "Índice desbalanceado", "beneficio del pool", TEAL)
    _card(fig, 0.53, 0.545, 0.35, 0.17, f"+{rows[1]['indice']:.0f}%", "Índice neutro", "beneficio del pool", TEAL)

    ax = fig.add_axes([0.10, 0.16, 0.80, 0.32])
    labels = ["Tiempo\nentrega", "Km /\ncosto", "Utilización\nriders", "Espera\nasignación"]
    cols = [m[0] for m in METRICS]
    x = np.arange(len(cols))
    w = 0.35
    v0 = [rows[0][c] for c in cols]
    v1 = [rows[1][c] for c in cols]
    ax.bar(x - w / 2, v0, w, label="Desbalanceado (demanda despareja)", color=TEAL)
    ax.bar(x + w / 2, v1, w, label="Neutro (demanda pareja)", color=ORANGE)
    ax.axhline(0, color="#999", linewidth=0.8)
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontsize=9, color=INK)
    ax.set_ylabel("% de mejora del pool", fontsize=9, color=GREY)
    ax.set_title("Mejora del pool por métrica", fontsize=12, fontweight="bold", color=INK, pad=8)
    for sp in ["top", "right"]:
        ax.spines[sp].set_visible(False)
    ax.grid(axis="y", alpha=0.3)
    ax.legend(fontsize=9, loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=2, frameon=False)

    _footer(fig, "Promedio de 8 seeds por escenario · mismo total de riders en pool y silo")
    fig.savefig(out, dpi=200, facecolor="white")
    plt.close(fig)
    return out


def _rgb(path: Path) -> Image.Image:
    img = Image.open(path)
    if img.mode in ("RGBA", "P"):
        bg = Image.new("RGB", img.size, "white")
        if img.mode == "P":
            img = img.convert("RGBA")
        bg.paste(img, mask=img.split()[-1] if img.mode == "RGBA" else None)
        return bg
    return img.convert("RGB")


def build(out_pdf: Path) -> Path:
    staging = OUT_DIR / "_deck_pages"
    staging.mkdir(parents=True, exist_ok=True)

    pages: list[Path] = [
        page_glossary(staging / "00-glossary.png"),
        DESB / "onepager-desbalanceado.png",
        NEUTRO / "onepager-neutro.png",
        page_detail(DESB, "Demanda despareja con hora pico", "desbalanceado", staging / "03-detail-desb.png"),
        page_detail(NEUTRO, "Demanda pareja entre comercios", "neutro", staging / "04-detail-neutro.png"),
        page_composed(DESB, NEUTRO, staging / "05-composed.png"),
    ]

    imgs = [_rgb(p) for p in pages if p.exists()]
    if not imgs:
        raise SystemExit("No hay páginas para el deck")
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    imgs[0].save(out_pdf, "PDF", resolution=200, save_all=True, append_images=imgs[1:])
    return out_pdf


if __name__ == "__main__":
    out = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else OUT_DIR / "presentation-deck.pdf"
    if out.name == "presentation-stable.pdf":
        out = OUT_DIR / "presentation-deck.pdf"
    print(build(out))
