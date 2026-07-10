"""Componentes Streamlit: mapas, tabla y métricas comparativas."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from geoapify_routing import RouteProvider, create_router
from metrics import StrategyResult
from snapshot import ScenarioSnapshot
from viz_animation import build_plotly_delivery_map, shared_map_view
from viz_labels import STRATEGY_LABELS, strategy_caption, strategy_heading

STRATEGIES = ("local", "fifo", "random")


def metrics_comparison_table(results: Dict[str, StrategyResult]) -> pd.DataFrame:
    rows = []
    for key in STRATEGIES:
        info = STRATEGY_LABELS.get(key, {})
        r = results.get(key)
        if not r or r.error:
            rows.append(
                {
                    "estrategia": info.get("titulo", key),
                    "asignados": None,
                    "sin asignar": None,
                    "km total (Geoapify)": None,
                    "carga máx por rider": None,
                    "espera media (min)": None,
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
                "error": None,
            }
        )
    return pd.DataFrame(rows)


def assignments_table(result: StrategyResult) -> pd.DataFrame:
    if result.error or not result.assignments:
        return pd.DataFrame(
            columns=["pedido", "comercio", "repartidor", "distancia km", "estado"]
        )
    rows = []
    for a in result.assignments:
        rows.append(
            {
                "pedido": a.get("order_id"),
                "comercio": a.get("business"),
                "repartidor": a.get("rider_name") or a.get("rider_id"),
                "distancia km": a.get("distance_km"),
                "estado": a.get("status"),
            }
        )
    return pd.DataFrame(rows)


def _metric_bar_figure(
    results: Dict[str, StrategyResult],
    metric_key: str,
    title: str,
    y_label: str,
) -> go.Figure:
    labels: List[str] = []
    values: List[float] = []
    colors: List[str] = []
    palette = ["#16a34a", "#2563eb", "#ea580c"]
    for i, key in enumerate(STRATEGIES):
        info = STRATEGY_LABELS.get(key, {})
        r = results.get(key)
        labels.append(info.get("corto", key))
        if r and not r.error:
            val = r.metrics.get(metric_key)
            values.append(float(val) if val is not None else 0.0)
            colors.append(palette[i])
        else:
            values.append(0.0)
            colors.append("#cbd5e1")

    fig = go.Figure(
        data=[
            go.Bar(
                x=labels,
                y=values,
                marker_color=colors,
                text=[f"{v:.1f}" if metric_key == "mean_wait_minutes" else f"{v:.0f}" for v in values],
                textposition="outside",
                hovertemplate="%{x}<br>" + y_label + ": %{y}<extra></extra>",
            )
        ]
    )
    fig.update_layout(
        title=dict(text=title, x=0.5, xanchor="center", font=dict(size=13)),
        yaxis_title=y_label,
        height=320,
        margin=dict(l=40, r=20, t=48, b=40),
        plot_bgcolor="#f8fafc",
        paper_bgcolor="white",
        font=dict(family="system-ui, sans-serif", color="#0f172a"),
    )
    return fig


def render_metrics_dashboard(results: Dict[str, StrategyResult]) -> None:
    st.subheader("Comparación de métricas")
    df = metrics_comparison_table(results)
    st.dataframe(
        df,
        use_container_width=True,
        hide_index=True,
        column_config={
            "error": st.column_config.TextColumn("error", help="Fallo de estrategia o corrida incompleta"),
        },
    )

    errors = [
        (k, r.error)
        for k, r in results.items()
        if r and r.error
    ]
    if errors:
        st.error("Errores en la corrida:")
        for key, msg in errors:
            st.markdown(f"- **{strategy_heading(key)}**: {msg}")

    cols = st.columns(3)
    charts = [
        ("assign_count", "Pedidos asignados", "Cantidad"),
        ("total_routed_km", "Kilómetros en ruta (Geoapify)", "km"),
        ("mean_wait_minutes", "Espera media del cliente", "minutos"),
    ]
    for col, (metric, title, ylab) in zip(cols, charts):
        with col:
            st.plotly_chart(
                _metric_bar_figure(results, metric, title, ylab),
                use_container_width=True,
                key=f"metric_bar_{metric}",
            )

    with st.expander("Detalle backend (solo local / fifo)"):
        for key in ("local", "fifo"):
            r = results.get(key)
            if not r or not r.backend_report:
                continue
            st.markdown(f"**{strategy_heading(key)}**")
            report = r.backend_report
            st.json(
                {
                    k: report.get(k)
                    for k in (
                        "optimizer_used",
                        "assign_persisted",
                        "routing_calls_used",
                        "pending_wait_p50_minutes",
                        "pending_wait_p95_minutes",
                    )
                    if report.get(k) is not None
                }
            )


def render_assignments_tabs(results: Dict[str, StrategyResult]) -> None:
    tabs = st.tabs([STRATEGY_LABELS[k]["corto"] for k in STRATEGIES])
    for tab, key in zip(tabs, STRATEGIES):
        with tab:
            r = results.get(key)
            if not r:
                st.info("Sin datos para esta estrategia.")
                continue
            if r.error:
                st.error(r.error)
                continue
            st.caption(strategy_caption(key))
            df = assignments_table(r)
            if df.empty:
                st.warning("No hay asignaciones registradas.")
            else:
                st.dataframe(df, use_container_width=True, hide_index=True)


def render_strategy_map(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    map_view: Dict[str, Any],
    router: RouteProvider | None = None,
    *,
    animate: bool = False,
    height_key: str = "",
) -> None:
    if result.error:
        st.error(result.error)
        return
    st.markdown(f"**{strategy_heading(result.strategy)}**")
    st.caption(strategy_caption(result.strategy))
    n_frames = 36 if animate else 1
    fig, err = build_plotly_delivery_map(
        snapshot,
        result,
        map_view=map_view,
        n_frames=n_frames,
        frame_ms=100,
        router=router,
    )
    if err or fig is None:
        st.warning(err or "Sin mapa.")
        return
    st.plotly_chart(
        fig,
        use_container_width=True,
        key=f"map_{result.strategy}_{height_key}_{snapshot.snapshot_id}",
    )
    m = result.metrics
    st.caption(
        f"Asignados: **{m.get('assign_count', 0)}** · "
        f"Km estimados: **{m.get('total_routed_km', 0)}** · "
        f"Espera media: **{m.get('mean_wait_minutes', 0)} min**"
    )


def render_maps_comparison(
    snapshot: ScenarioSnapshot,
    results: Dict[str, StrategyResult],
    *,
    animate: bool = False,
    router: RouteProvider | None = None,
) -> None:
    map_view = shared_map_view(snapshot)
    router = router or create_router()
    st.caption(
        "Los tres mapas comparten centro y zoom para comparar side-by-side. "
        "Las líneas tenues muestran rutas por calle (Geoapify)."
    )
    cols = st.columns(3)
    for col, key in zip(cols, STRATEGIES):
        with col:
            r = results.get(key)
            if r:
                render_strategy_map(
                    snapshot,
                    r,
                    map_view,
                    router=router,
                    animate=animate,
                    height_key=key,
                )
            else:
                st.info(f"Sin datos: {strategy_heading(key)}")
