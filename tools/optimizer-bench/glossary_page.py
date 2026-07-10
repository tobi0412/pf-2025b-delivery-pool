"""Página 0 del PDF: glosario para que el resto se lea sin jerga de simulación.

Uso:
    python glossary_page.py [out_png]
"""

from __future__ import annotations

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

TEAL = "#0E8C7F"
TEAL_DK = "#0a5d54"
ORANGE = "#E8843C"
INK = "#1f2d3d"
GREY = "#6b7785"
CARD_BG = "#f4f7f6"

OUT_DEFAULT = Path(__file__).resolve().parent / "reports" / "_composed" / "glossary.png"


def build(out: Path) -> Path:
    out.parent.mkdir(parents=True, exist_ok=True)
    fig = plt.figure(figsize=(11.7, 8.27))
    fig.patch.set_facecolor("white")

    head = fig.add_axes([0, 0.88, 1, 0.12])
    head.axis("off")
    head.add_patch(plt.Rectangle((0, 0), 1, 1, color=TEAL))
    head.text(0.04, 0.62, "DeliveryPool", fontsize=22, fontweight="bold", color="white", va="center")
    head.text(
        0.04,
        0.28,
        "Cómo leer este reporte — glosario de términos",
        fontsize=13,
        color="#e8f6f3",
        va="center",
    )

    body = fig.add_axes([0.04, 0.08, 0.92, 0.76])
    body.axis("off")
    body.set_xlim(0, 1)
    body.set_ylim(0, 1)

    sections = [
        (
            "Qué comparamos",
            [
                ("Pool compartido", "Varios comercios comparten la misma flota de repartidores."),
                ("Silo / comercios aislados", "Cada comercio tiene su propia flota fija (mismo total de riders que el pool)."),
                ("% de mejora", "Cuánto mejora el pool respecto del silo. Positivo = el pool es mejor."),
            ],
        ),
        (
            "Escenarios de demanda",
            [
                ("Desbalanceado", "Un comercio concentra la mayoría de pedidos y tiene hora pico (caso favorable al pool)."),
                ("Neutro", "Todos los comercios reciben la misma demanda, sin pico (comparación honesta / control)."),
            ],
        ),
        (
            "Niveles de carga (eje de los gráficos)",
            [
                ("Carga ajustada", "Pocos repartidores para la demanda (flota justa / apretada)."),
                ("Carga media", "Más repartidores: la flota está más holgada."),
                ("Carga holgada / saturada", "Extremos: muchos riders o muy pocos (solo en perfiles full)."),
            ],
        ),
        (
            "Métricas",
            [
                ("Tiempo de entrega", "Minutos desde que se crea el pedido hasta que se entrega (menor = mejor)."),
                ("Espera a asignación", "Minutos desde que el pedido está listo hasta que se asigna un rider (menor = mejor)."),
                ("Km / costo", "Kilómetros totales recorridos por la flota (proxy de costo operativo)."),
                ("Utilización", "% del tiempo que los riders están ocupados (no idle). Más alto = flota mejor aprovechada."),
            ],
        ),
    ]

    y = 0.98
    for title, items in sections:
        body.text(0.0, y, title, fontsize=11, fontweight="bold", color=TEAL_DK, va="top")
        y -= 0.042
        for term, expl in items:
            body.add_patch(
                FancyBboxPatch(
                    (0.0, y - 0.048),
                    0.99,
                    0.052,
                    boxstyle="round,pad=0.008,rounding_size=0.012",
                    facecolor=CARD_BG,
                    edgecolor="#d5e3df",
                    linewidth=0.8,
                )
            )
            body.text(
                0.015,
                y - 0.008,
                term,
                fontsize=9,
                fontweight="bold",
                color=ORANGE if "Silo" in term else TEAL,
                va="top",
            )
            body.text(0.28, y - 0.008, expl, fontsize=8.5, color=INK, va="top")
            y -= 0.058
        y -= 0.012

    foot = fig.add_axes([0, 0, 1, 0.06])
    foot.axis("off")
    foot.text(
        0.5,
        0.5,
        "Las páginas siguientes muestran un escenario por hoja. Los gráficos usan estos mismos términos.",
        fontsize=8,
        color=GREY,
        ha="center",
        va="center",
    )

    fig.savefig(out, dpi=200, format="png", facecolor="white")
    plt.close(fig)
    return out


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT_DEFAULT
    print(build(path))
