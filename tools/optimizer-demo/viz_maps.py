"""Mapas estáticos para comparación."""

from __future__ import annotations

from typing import Any, Dict

import pandas as pd
import streamlit as st

from geoapify_routing import RouteProvider
from metrics import StrategyResult
from snapshot import ScenarioSnapshot
from viz_animation import build_plotly_delivery_map, shared_map_view
from viz_labels import STRATEGY_LABELS, strategy_caption, strategy_heading


def metrics_comparison_table(results: Dict[str, StrategyResult]) -> pd.DataFrame:
    rows = []
    for key in ("local", "fifo", "random"):
        info = STRATEGY_LABELS.get(key, {})
        r = results.get(key)
        if not r or r.error:
            rows.append(
                {
                    "estrategia": info.get("titulo", key),
                    "asignados": None,
                    "error": r.error if r else "sin datos",
                }
            )
            continue
        m = r.metrics
        rows.append(
            {
                "estrategia": info.get("titulo", key),
                "asignados": m.get("assign_count"),
                "sin asignar": m.get("unassigned_count", 0),
                "km total (Geoapify)": m.get("total_routed_km"),
                "carga máx por rider": m.get("max_rider_load"),
                "espera media (min)": m.get("mean_wait_minutes"),
            }
        )
    return pd.DataFrame(rows)


def render_strategy_map(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    map_view: Dict[str, Any],
    router: RouteProvider | None = None,
) -> None:
    if result.error:
        st.error(result.error)
        return
    st.caption(strategy_caption(result.strategy))
    fig, err = build_plotly_delivery_map(
        snapshot, result, map_view=map_view, n_frames=1, frame_ms=0, router=router
    )
    if err or fig is None:
        st.warning(err or "Sin mapa.")
        return
    st.plotly_chart(fig, use_container_width=True, key=f"static_map_{result.strategy}_{snapshot.snapshot_id}")
    st.caption(
        f"Asignados: {result.metrics.get('assign_count', 0)} · "
        f"Km estimados: {result.metrics.get('total_routed_km', 0)}"
    )
