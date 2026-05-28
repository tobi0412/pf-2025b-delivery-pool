"""
Visualizador de reportes optimizer-bench (Streamlit).

  optimizer-bench view
  streamlit run optimizer_bench/view_app.py
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Optional

import pandas as pd
import plotly.express as px
import streamlit as st

from optimizer_bench.report_loader import BenchReport, discover_reports, load_events, load_report
from optimizer_bench.view_labels import (
    strategy_description,
    strategy_group,
    strategy_title,
)

BENCH_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REPORTS = BENCH_ROOT / "reports"


def _reports_root() -> Path:
    env = os.environ.get("BENCH_REPORTS_DIR")
    if env:
        return Path(env).expanduser().resolve()
    return DEFAULT_REPORTS


def _initial_report_path(reports: list[BenchReport]) -> Optional[Path]:
    env = os.environ.get("BENCH_REPORT_DIR")
    if env:
        p = Path(env).expanduser().resolve()
        if p.is_dir():
            return p
    return reports[0].path if reports else None


def _summary_dataframe(summary: list[dict[str, Any]]) -> pd.DataFrame:
    if not summary:
        return pd.DataFrame()
    df = pd.DataFrame(summary)
    df["estrategia"] = df["strategy"].map(strategy_title)
    df["grupo"] = df["strategy"].map(strategy_group)
    df["estado"] = df.apply(_row_status, axis=1)
    return df


def _row_status(row: pd.Series) -> str:
    if row.get("error"):
        return "Error"
    if int(row.get("anomaly_errors") or 0) > 0:
        return "Anomalía"
    if int(row.get("unassigned_count") or 0) > 0:
        return "Incompleto"
    return "OK"


def _timing_from_summary_row(row: pd.Series) -> tuple[str, str, str]:
    wall = row.get("wall_elapsed_sec")
    mean = row.get("mean_ready_to_delivered_min")
    span = row.get("scenario_span_sim_min")
    wall_l = f"{wall:.0f} s" if wall is not None and wall == wall else "—"
    mean_l = f"{mean:.1f} min" if mean is not None and mean == mean else "—"
    span_l = f"{span:.0f} min" if span is not None and span == span else "—"
    return wall_l, mean_l, span_l


def _display_table(df: pd.DataFrame) -> None:
    extra = df.apply(
        lambda r: pd.Series(_timing_from_summary_row(r), index=["wall", "entrega_media", "escenario"]),
        axis=1,
    )
    show = pd.concat(
        [
            df[
                [
                    "profile",
                    "estrategia",
                    "grupo",
                    "estado",
                    "assign_count",
                    "unassigned_count",
                    "total_routed_km",
                    "max_rider_load",
                ]
            ],
            extra,
            df[["anomaly_errors", "anomaly_warnings"]],
        ],
        axis=1,
    ).rename(
        columns={
            "profile": "Perfil",
            "estrategia": "Estrategia",
            "grupo": "Tipo",
            "estado": "Estado",
            "assign_count": "Asignados",
            "unassigned_count": "Sin asignar",
            "total_routed_km": "Km totales",
            "max_rider_load": "Carga máx. rider",
            "wall": "Wall (corrida)",
            "entrega_media": "Entrega media (real)",
            "escenario": "Última entrega (min esc.)",
            "anomaly_errors": "Errores",
            "anomaly_warnings": "Avisos",
        }
    )
    st.dataframe(
        show,
        use_container_width=True,
        hide_index=True,
        column_config={
            "Km totales": st.column_config.NumberColumn(format="%.1f km"),
        },
    )


def _chart_km(df: pd.DataFrame, profile: Optional[str]) -> None:
    sub = df if profile is None else df[df["profile"] == profile]
    if sub.empty:
        return
    fig = px.bar(
        sub,
        x="estrategia",
        y="total_routed_km",
        color="grupo",
        text="total_routed_km",
        title="Kilómetros enrutados por estrategia",
        labels={"estrategia": "Estrategia", "total_routed_km": "Km", "grupo": "Tipo"},
    )
    fig.update_traces(texttemplate="%{text:.1f}", textposition="outside")
    fig.update_layout(showlegend=True, height=380, xaxis_tickangle=-25)
    st.plotly_chart(fig, use_container_width=True)


def _chart_assignments(df: pd.DataFrame, profile: Optional[str]) -> None:
    sub = df if profile is None else df[df["profile"] == profile]
    if sub.empty:
        return
    fig = px.bar(
        sub,
        x="estrategia",
        y="assign_count",
        color="grupo",
        text="assign_count",
        title="Pedidos asignados",
        labels={"estrategia": "Estrategia", "assign_count": "Asignados", "grupo": "Tipo"},
    )
    fig.update_traces(textposition="outside")
    fig.update_layout(showlegend=False, height=320, xaxis_tickangle=-25)
    st.plotly_chart(fig, use_container_width=True)


def _render_overview(report: BenchReport, df: pd.DataFrame) -> None:
    st.subheader("Resumen de la corrida")
    c1, c2, c3, c4 = st.columns(4)
    code = report.exit_code
    c1.metric("Resultado", "OK" if code == 0 else f"Falló ({code})")
    dur = report.duration_seconds()
    c2.metric("Duración", f"{dur:.0f} s" if dur is not None else "—")
    c3.metric("Escenario", report.scenario)
    c4.metric("Perfiles", ", ".join(report.profiles) or "—")

    with st.expander("Configuración del escenario (manifest)", expanded=False):
        st.json(report.manifest)

    if df.empty:
        st.warning("No hay `summary.json` en este reporte.")
        return

    _display_table(df)

    profiles = sorted(df["profile"].unique())
    profile_filter = profiles[0] if len(profiles) == 1 else st.selectbox(
        "Perfil para gráficos", profiles, key="chart_profile"
    )

    col_a, col_b = st.columns(2)
    with col_a:
        _chart_km(df, profile_filter)
    with col_b:
        _chart_assignments(df, profile_filter)

    if report.anomalies:
        st.subheader("Anomalías detectadas")
        st.dataframe(pd.DataFrame(report.anomalies), use_container_width=True, hide_index=True)
    else:
        st.success("Sin anomalías registradas.")


def _render_detail(report: BenchReport) -> None:
    runs = report.list_runs()
    if not runs:
        st.info("No hay archivos en `runs/<perfil>/<estrategia>.json`.")
        return

    options = [f"{p} · {strategy_title(s)}" for p, s, _ in runs]
    picked = st.selectbox("Corrida", options)
    profile, strategy, path = runs[options.index(picked)]
    st.caption(strategy_description(strategy))

    try:
        payload = report.load_run(profile, strategy)
    except Exception as ex:
        st.error(f"No se pudo leer {path}: {ex}")
        return

    result = payload.get("result") or {}
    metrics = result.get("metrics") or {}
    err = result.get("error")

    if err:
        st.error(err)

    timing = metrics.get("delivery_timing") or {}

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Asignados", metrics.get("assign_count", "—"))
    m2.metric("Sin asignar", metrics.get("unassigned_count", "—"))
    m3.metric("Km totales", metrics.get("total_routed_km", "—"))
    m4.metric("Carga máx. rider", metrics.get("max_rider_load", "—"))

    if timing:
        st.subheader("Tiempos")
        t1, t2, t3, t4 = st.columns(4)
        t1.metric("Wall clock (corrida)", timing.get("wall_elapsed_label", "—"))
        t2.metric(
            "Entrega media (listo → entregado)",
            timing.get("mean_ready_to_delivered_label", "—"),
            help="Minutos de escenario como si el reparto fuera en tiempo real.",
        )
        t3.metric(
            "Última entrega (reloj escenario)",
            timing.get("last_delivered_label", timing.get("scenario_span_label", "—")),
            help="El reloj simulado termina cuando se entrega el último pedido asignado.",
        )
        t4.metric("Pedidos entregados", timing.get("delivered_count", "—"))
        orders_timing = timing.get("orders") or []
        if orders_timing:
            st.caption(
                "Cada fila: minutos desde que el pedido quedó **listo (READY)** "
                "hasta **entregado (DELIVERED)** en el reloj del escenario."
            )
            tdf = pd.DataFrame(orders_timing)
            rename = {
                "spec_key": "Pedido",
                "order_id": "ID API",
                "status": "Estado",
                "ready_at_sim_min": "Listo (min esc.)",
                "delivered_at_sim_min": "Entregado (min esc.)",
                "ready_to_delivered_min": "Minutos",
                "ready_to_delivered_label": "Tiempo real",
            }
            cols = [c for c in rename if c in tdf.columns]
            st.dataframe(
                tdf[cols].rename(columns=rename),
                use_container_width=True,
                hide_index=True,
            )

    assignments = result.get("assignments") or []
    if assignments:
        st.subheader("Asignaciones")
        adf = pd.DataFrame(assignments)
        rename = {
            "order_id": "Pedido",
            "business": "Comercio",
            "rider_name": "Repartidor",
            "rider_id": "ID rider",
            "distance_km": "Km",
            "status": "Estado",
        }
        cols = [c for c in rename if c in adf.columns]
        st.dataframe(
            adf[cols].rename(columns=rename),
            use_container_width=True,
            hide_index=True,
        )

    run_anomalies = payload.get("anomalies") or []
    if run_anomalies:
        st.subheader("Anomalías de esta corrida")
        st.dataframe(pd.DataFrame(run_anomalies), use_container_width=True)

    backend = result.get("backend_report")
    if backend:
        with st.expander("Métricas del backend (planning)"):
            slim = {k: v for k, v in backend.items() if k != "trace"}
            st.json(slim)
        trace = backend.get("trace") or metrics.get("trace")
        if trace:
            with st.expander("Trace de planificación (resumen)"):
                _render_trace_summary(trace)

    with st.expander("JSON completo de la corrida"):
        st.json(payload)


def _render_trace_summary(trace: dict[str, Any]) -> None:
    pref = len(trace.get("prefetched_order_ids") or [])
    batch = len(trace.get("batch_order_ids") or [])
    proposals = trace.get("proposals") or []
    rejects = trace.get("rejects") or []
    st.write(
        f"Prefetch: **{pref}** pedidos · Batch: **{batch}** · "
        f"Propuestas: **{len(proposals)}** · Rechazos: **{len(rejects)}**"
    )
    if rejects:
        rdf = pd.DataFrame(rejects)
        st.dataframe(rdf.head(30), use_container_width=True, hide_index=True)


def _render_events(report: BenchReport) -> None:
    events = load_events(report, limit=500)
    if not events:
        st.info("Sin `events.jsonl` o vacío.")
        return
    edf = pd.DataFrame(events)
    if "event" in edf.columns:
        counts = edf["event"].value_counts().reset_index()
        counts.columns = ["Evento", "Cantidad"]
        st.bar_chart(counts.set_index("Evento"))
    show_cols = [c for c in ("ts", "event", "profile", "strategy", "error") if c in edf.columns]
    st.dataframe(edf[show_cols].iloc[::-1], use_container_width=True, hide_index=True)


def main() -> None:
    st.set_page_config(
        page_title="Optimizer Bench — Reportes",
        page_icon="📊",
        layout="wide",
    )
    st.title("Reportes optimizer-bench")
    st.caption("Comparación legible de estrategias y perfiles de tuning.")

    reports_root = _reports_root()
    reports = discover_reports(reports_root)

    with st.sidebar:
        st.header("Reporte")
        if not reports_root.is_dir():
            st.warning(f"No existe la carpeta `{reports_root}`.")
        custom = st.text_input(
            "Carpeta de reportes",
            value=str(reports_root),
            help="Directorio que contiene subcarpetas `YYYYMMDDTHHMMSS-escenario/`",
        )
        if custom and Path(custom).resolve() != reports_root:
            reports_root = Path(custom).expanduser().resolve()
            reports = discover_reports(reports_root)

        if reports:
            names = [r.name for r in reports]
            initial = _initial_report_path(reports)
            default_idx = names.index(initial.name) if initial and initial.name in names else 0
            if os.environ.get("BENCH_REPORT_DIR") and initial:
                st.success(f"Abierto: **{initial.name}** (más reciente)")
            picked = st.selectbox("Corrida guardada", names, index=default_idx)
            report = next(r for r in reports if r.name == picked)
        else:
            st.info("Ejecutá `optimizer-bench run ...` para generar reportes.")
            manual = st.text_input("O abrí una carpeta de reporte")
            if manual and Path(manual).is_dir():
                report = load_report(Path(manual))
            else:
                st.stop()

        st.divider()
        st.caption(str(report.path))

    df = _summary_dataframe(report.summary)

    tab_resumen, tab_detalle, tab_eventos = st.tabs(["Resumen", "Detalle por estrategia", "Eventos"])

    with tab_resumen:
        _render_overview(report, df)

    with tab_detalle:
        _render_detail(report)

    with tab_eventos:
        _render_events(report)


if __name__ == "__main__":
    main()
