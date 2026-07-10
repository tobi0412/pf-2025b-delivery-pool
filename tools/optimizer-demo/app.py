"""
Demo Streamlit: comparación optimizador local vs fifo vs random.

Ejecutar desde tools/optimizer-demo/:
    streamlit run app.py
"""

from __future__ import annotations

import sys
from pathlib import Path

DEMO_ROOT = Path(__file__).resolve().parent
if str(DEMO_ROOT) not in sys.path:
    sys.path.insert(0, str(DEMO_ROOT))

import streamlit as st

from optimizer_demo.env import api_base_url, load_demo_env
from viz_theme import ACCENT, PANEL_BG, PANEL_BORDER, TEXT_MUTED, TEXT_PRIMARY

# --- Page config ---
st.set_page_config(
    page_title="Optimizer Demo — Comparación",
    page_icon="🛵",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    f"""
<style>
    .block-container {{ padding-top: 1.2rem; max-width: 1400px; }}
    [data-testid="stSidebar"] {{
        background: {PANEL_BG};
        border-right: 1px solid {PANEL_BORDER};
    }}
    .demo-panel {{
        background: white;
        border: 1px solid {PANEL_BORDER};
        border-radius: 10px;
        padding: 1rem 1.25rem;
        margin-bottom: 1rem;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
    }}
    .demo-step {{
        font-size: 0.78rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: {TEXT_MUTED};
        margin-bottom: 0.25rem;
    }}
    .demo-title {{
        color: {TEXT_PRIMARY};
        font-weight: 700;
        font-size: 1.35rem;
        margin-bottom: 0.35rem;
    }}
    .demo-sub {{
        color: {TEXT_MUTED};
        font-size: 0.92rem;
        margin-bottom: 1rem;
    }}
    div[data-testid="stMetric"] {{
        background: {PANEL_BG};
        border: 1px solid {PANEL_BORDER};
        border-radius: 8px;
        padding: 0.5rem 0.75rem;
    }}
    .stTabs [data-baseweb="tab-list"] {{ gap: 8px; }}
    .stTabs [data-baseweb="tab"] {{
        border-radius: 8px 8px 0 0;
        padding: 0.5rem 1rem;
    }}
</style>
""",
    unsafe_allow_html=True,
)


def _init_session() -> None:
    defaults = {
        "wizard_step": 0,
        "snapshot": None,
        "results": None,
        "run_dir": None,
        "scenario_name": None,
        "pool_id": None,
        "progress_msg": "",
    }
    for k, v in defaults.items():
        if k not in st.session_state:
            st.session_state[k] = v


def _scenario_presets() -> dict[str, Path]:
    scenarios_dir = DEMO_ROOT / "scenarios"
    return {
        p.stem.replace("caba-", "").replace("-", " ").title(): p
        for p in sorted(scenarios_dir.glob("caba-*.yaml"))
    }


def _render_sidebar() -> tuple[str, Path | None, int, str]:
    st.sidebar.markdown("### Optimizer Demo")
    st.sidebar.caption("Comparación visual de estrategias de asignación en CABA.")

    mode = st.sidebar.radio(
        "Modo",
        ["Nueva corrida", "Abrir corrida guardada"],
        key="ui_mode",
    )

    scenario_path: Path | None = None
    random_seed = 42
    out_root = DEMO_ROOT / "runs"

    if mode == "Nueva corrida":
        presets = _scenario_presets()
        choice = st.sidebar.selectbox("Escenario preset", list(presets.keys()))
        scenario_path = presets[choice]
        random_seed = st.sidebar.number_input("Semilla random", min_value=0, value=42, step=1)
        out_root = Path(
            st.sidebar.text_input("Directorio de salida", value=str(DEMO_ROOT / "runs"))
        )
    else:
        from result_io import list_run_dirs

        runs = list_run_dirs(DEMO_ROOT / "runs")
        if not runs:
            st.sidebar.warning("No hay corridas en `runs/`. Ejecutá una nueva corrida primero.")
        else:
            labels = [r.name for r in runs]
            picked = st.sidebar.selectbox("Corrida", labels)
            scenario_path = None
            st.session_state["load_run_dir"] = DEMO_ROOT / "runs" / picked

    st.sidebar.markdown("---")
    step = st.session_state.get("wizard_step", 0)
    steps = [
        "0 · Escenario",
        "1 · Snapshot",
        "2 · Corrida local",
        "3 · Corrida fifo",
        "4 · Corrida random",
        "5 · Comparar",
    ]
    for i, label in enumerate(steps):
        marker = "▸ " if i == step else "  "
        st.sidebar.markdown(f"{marker}{label}")

    load_demo_env()
    st.sidebar.caption(f"API: `{api_base_url()}`")

    return mode, scenario_path, int(random_seed), str(out_root)


def _step_header(step: int, title: str, subtitle: str) -> None:
    st.markdown(f'<p class="demo-step">Paso {step}</p>', unsafe_allow_html=True)
    st.markdown(f'<p class="demo-title">{title}</p>', unsafe_allow_html=True)
    st.markdown(f'<p class="demo-sub">{subtitle}</p>', unsafe_allow_html=True)


def _validate_environment() -> tuple[bool, str]:
    try:
        from optimizer_demo.env import require_geoapify_api_key
        from optimizer_demo.health import require_backend_reachable

        require_geoapify_api_key()
        require_backend_reachable()
        return True, ""
    except SystemExit as exc:
        return False, str(exc)
    except Exception as exc:
        return False, str(exc)


def _run_pipeline(scenario_path: Path, out_root: Path, random_seed: int) -> None:
    from api_client import ApiClient
    from pipeline import run_demo_pipeline
    from result_io import load_run_bundle
    from scenario_builder import load_scenario

    progress = st.progress(0.0, text="Iniciando…")
    status = st.empty()

    def on_progress(msg: str, frac: float) -> None:
        progress.progress(min(1.0, frac), text=msg)
        status.caption(msg)

    api = ApiClient(api_base_url())
    try:
        scenario = load_scenario(scenario_path)
        run_dir, code = run_demo_pipeline(
            api,
            scenario,
            Path(out_root),
            random_seed=random_seed,
            progress=on_progress,
        )
        bundle = load_run_bundle(run_dir)
        st.session_state["snapshot"] = bundle.snapshot
        st.session_state["results"] = bundle.results
        st.session_state["run_dir"] = str(run_dir)
        st.session_state["scenario_name"] = scenario.name
        st.session_state["pool_id"] = bundle.snapshot.pool_id
        st.session_state["wizard_step"] = 5
        if code != 0:
            st.warning("La corrida terminó con errores en alguna estrategia. Revisá la pestaña Métricas.")
        else:
            st.success(f"Corrida completada → `{run_dir.name}`")
    finally:
        api.close()


def _load_saved_run(run_dir: Path) -> None:
    from result_io import load_run_bundle

    bundle = load_run_bundle(run_dir)
    st.session_state["snapshot"] = bundle.snapshot
    st.session_state["results"] = bundle.results
    st.session_state["run_dir"] = str(run_dir)
    st.session_state["scenario_name"] = bundle.manifest.get("scenario", bundle.snapshot.scenario_name)
    st.session_state["pool_id"] = bundle.snapshot.pool_id
    st.session_state["wizard_step"] = 5


def _render_compare() -> None:
    from viz_maps import render_assignments_tabs, render_maps_comparison, render_metrics_dashboard

    snapshot = st.session_state.get("snapshot")
    results = st.session_state.get("results")
    run_dir = st.session_state.get("run_dir")

    if not snapshot or not results:
        st.info("Ejecutá una corrida o abrí una guardada para comparar.")
        return

    cols = st.columns(4)
    cols[0].metric("Escenario", st.session_state.get("scenario_name", "—"))
    cols[1].metric("Pool ID", st.session_state.get("pool_id", "—"))
    cols[2].metric("Pedidos", len(snapshot.orders))
    cols[3].metric("Repartidores", len(snapshot.riders))

    if run_dir:
        st.caption(f"Artefactos: `{run_dir}`")

    tab_maps, tab_table, tab_metrics, tab_gif = st.tabs(
        ["🗺 Mapas", "📋 Tabla", "📊 Métricas", "🎬 GIF"]
    )

    with tab_maps:
        animate = st.toggle("Animación en mapas (Play)", value=False)
        render_maps_comparison(snapshot, results, animate=animate)

    with tab_table:
        render_assignments_tabs(results)

    with tab_metrics:
        render_metrics_dashboard(results)

    with tab_gif:
        st.markdown("Generá GIFs offline desde los frames grabados durante la simulación.")
        if not run_dir:
            st.warning("Sin directorio de corrida.")
            return
        run_path = Path(run_dir)
        gif_cols = st.columns(3)
        from viz_labels import STRATEGY_LABELS
        from viz_gif import build_gif_from_positions

        for col, key in zip(gif_cols, ("local", "fifo", "random")):
            with col:
                st.markdown(f"**{STRATEGY_LABELS[key]['corto']}**")
                pos_dir = run_path / key
                if not (pos_dir / "frames.jsonl").is_file():
                    st.caption("Sin frames (corrida fallida o incompleta).")
                    continue
                gif_path = pos_dir / "delivery.gif"
                if st.button(f"Generar GIF", key=f"gif_btn_{key}"):
                    with st.spinner("Renderizando…"):
                        try:
                            out = build_gif_from_positions(pos_dir, fps=10, watch_sec=45)
                            gif_path.write_bytes(out.data)
                            st.success(f"{out.frame_count} frames")
                        except Exception as exc:
                            st.error(str(exc))
                if gif_path.is_file():
                    st.image(str(gif_path), caption=STRATEGY_LABELS[key]["titulo"])


def main() -> None:
    _init_session()
    mode, scenario_path, random_seed, out_root = _render_sidebar()

    st.markdown(
        '<p class="demo-title">Comparación de optimizadores de delivery</p>',
        unsafe_allow_html=True,
    )
    st.markdown(
        '<p class="demo-sub">Mismo escenario geográfico (CABA) · tres estrategias side-by-side · rutas Geoapify</p>',
        unsafe_allow_html=True,
    )

    if mode == "Abrir corrida guardada":
        load_dir = st.session_state.get("load_run_dir")
        if load_dir and st.button("Cargar corrida seleccionada", type="primary"):
            try:
                _load_saved_run(Path(load_dir))
                st.rerun()
            except Exception as exc:
                st.error(str(exc))
        if st.session_state.get("wizard_step") == 5:
            _render_compare()
        return

    step = st.session_state.get("wizard_step", 0)

    if step == 0:
        _step_header(
            0,
            "Elegí el escenario",
            "Presets YAML con pedidos y repartidores en CABA. La simulación usa el mismo seed geográfico para las tres estrategias.",
        )
        if scenario_path:
            from scenario_builder import load_scenario

            sc = load_scenario(scenario_path)
            c1, c2, c3 = st.columns(3)
            c1.metric("Pedidos", len(sc.orders))
            c2.metric("Repartidores", len(sc.riders))
            c3.metric("Comercios", len(sc.businesses))
            with st.expander("Ver YAML"):
                st.code(scenario_path.read_text(encoding="utf-8"), language="yaml")

        ok, err = _validate_environment()
        if ok:
            st.success("Backend y Geoapify OK")
        else:
            st.error(f"Entorno incompleto: {err}")
            st.markdown(
                "Configurá `tools/optimizer-demo/.env` y levantá el backend demo. "
                "Ver README."
            )

        if st.button("Continuar → Snapshot", disabled=not ok):
            st.session_state["wizard_step"] = 1
            st.rerun()

    elif step == 1:
        _step_header(
            1,
            "Snapshot del escenario",
            "Al ejecutar la corrida se captura un snapshot inmutable (coords, riders, pedidos READY). "
            "Sirve de base para reset entre estrategias y para el baseline random.",
        )
        st.info(
            "El pipeline captura automáticamente el snapshot vía REST después del seed. "
            "No hace falta acción manual."
        )
        col_a, col_b = st.columns(2)
        if col_a.button("← Volver"):
            st.session_state["wizard_step"] = 0
            st.rerun()
        if col_b.button("Ejecutar corrida completa →", type="primary"):
            if scenario_path:
                _run_pipeline(scenario_path, Path(out_root), random_seed)
                st.rerun()

    elif step >= 2 and step < 5:
        _step_header(
            step,
            "Corrida en progreso",
            "local → fifo → random (simulación compartida, optimizador vía query param REST).",
        )
        st.warning("Si la corrida quedó colgada, volvé al paso 0.")
        if st.button("Ir a comparación"):
            st.session_state["wizard_step"] = 5
            st.rerun()

    elif step == 5:
        _step_header(
            5,
            "Comparar estrategias",
            "Mapas alineados · tabla de asignaciones · métricas comparativas.",
        )
        if st.button("← Nueva corrida"):
            st.session_state["wizard_step"] = 0
            st.session_state["results"] = None
            st.rerun()
        _render_compare()


if __name__ == "__main__":
    main()
