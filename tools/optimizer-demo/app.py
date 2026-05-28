"""
Demo Streamlit: comparación optimizador local vs fifo vs random.
Ejecutar: streamlit run app.py  (desde tools/optimizer-demo/)
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pandas as pd
import streamlit as st
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from api_client import ApiClient
from metrics import StrategyResult, collect_backend_result, compute_random_from_snapshot
from planning_runner import run_planning_until_stable
from pool_orders import list_pool_orders, pool_lookups
from scenario_builder import build_custom, load_preset
from scenario_reset import reset_from_snapshot
from pipeline import run_full_pipeline
from scenario_seed import seed_scenario
from snapshot import capture_from_seed_result
from delivery_timeline import DEFAULT_FPS, normalize_assignments_to_spec_keys
from viz_animation import shared_map_view
from viz_gif import build_delivery_gif, gif_cache_key
from viz_labels import STRATEGY_LABELS, strategy_caption, strategy_heading
from viz_maps import metrics_comparison_table, render_strategy_map

load_dotenv(ROOT.parent.parent / ".env")
load_dotenv(ROOT / ".env")

from geoapify_routing import RouteProvider, create_router  # noqa: E402
from routing_config import GeoapifyConfigError, require_geoapify_api_key

st.set_page_config(page_title="Optimizer Demo", layout="wide")
st.title("Comparación de optimizadores — DeliveryPool")

try:
    require_geoapify_api_key()
except GeoapifyConfigError as exc:
    st.error(str(exc))
    st.stop()


@st.cache_resource
def shared_router() -> RouteProvider:
    return create_router()

if "step" not in st.session_state:
    st.session_state.step = 0
if "results" not in st.session_state:
    st.session_state.results = {}
if "gif_cache" not in st.session_state:
    st.session_state.gif_cache = {}

api_url = os.getenv("API_BASE_URL", "http://localhost:8080")
st.sidebar.header("Conexión")
st.sidebar.text_input("API_BASE_URL", value=api_url, key="api_base_url")
if st.sidebar.button("Reiniciar wizard"):
    for key in ("step", "pool_id", "snapshot", "scenario", "results"):
        st.session_state.pop(key, None)
    st.rerun()

if st.sidebar.button("Probar conexión"):
    try:
        client = ApiClient(st.session_state.api_base_url)
        pools = client.list_pools()
        client.close()
        st.sidebar.success(f"OK — {len(pools)} pool(s)")
    except Exception as e:
        st.sidebar.error(str(e))

# --- Paso 0: Setup ---
st.header("0. Escenario")
mode = st.radio("Tipo", ["Preset", "Personalizado"], horizontal=True)
if mode == "Preset":
    preset = st.selectbox("Preset", ["caba-small", "caba-medium", "caba-starvation"])
    scenario = load_preset(preset)
else:
    c1, c2, c3, c4 = st.columns(4)
    with c1:
        n_orders = st.slider("Pedidos", 4, 25, 10)
    with c2:
        n_riders = st.slider("Riders", 1, 6, 3)
    with c3:
        spread = st.slider("Dispersión (km)", 1.0, 15.0, 5.0)
    with c4:
        seed = st.number_input("Semilla", 0, 9999, 42)
    scenario = build_custom(n_orders, n_riders, spread, int(seed))

st.caption(
    f"**{scenario.name}** — {len(scenario.orders)} pedidos, {len(scenario.riders)} riders, "
    f"radio {scenario.operation_radius_meters} m"
)

pipe_seed = st.number_input(
    "Semilla random (pipeline)",
    0,
    99999,
    int(scenario.seed),
    key="pipeline_random_seed",
)
if st.button("Ejecutar pipeline completo", type="primary", help="Seed + local + fifo + random en un solo clic"):
    client = ApiClient(st.session_state.api_base_url)
    progress = st.progress(0.0, text="Iniciando…")
    status = st.empty()

    def on_progress(msg: str, frac: float) -> None:
        progress.progress(frac, text=msg)
        status.caption(msg)

    try:
        pool_id, snap, results = run_full_pipeline(
            client,
            scenario,
            random_seed=int(pipe_seed),
            progress=on_progress,
        )
        st.session_state.pool_id = pool_id
        st.session_state.snapshot = snap
        st.session_state.scenario = scenario
        st.session_state.results = results
        st.session_state.step = 5
        errors = [f"{k}: {r.error}" for k, r in results.items() if r.error]
        if errors:
            st.warning("Pipeline terminó con errores:\n" + "\n".join(f"- {e}" for e in errors))
        else:
            st.success(
                "Pipeline completo — "
                + ", ".join(f"{k}={results[k].metrics.get('assign_count', 0)}" for k in ("local", "fifo", "random"))
            )
        st.rerun()
    except Exception as e:
        st.error(f"Pipeline falló: {e}")
    finally:
        client.close()

st.divider()

if st.button("Seed escenario (solo paso 0)"):
    client = ApiClient(st.session_state.api_base_url)
    try:
        seed_res = seed_scenario(client, scenario)
        snap = capture_from_seed_result(
            scenario,
            seed_res.pool_id,
            seed_res.business_ids,
            seed_res.rider_ids,
            seed_res.orders_api,
        )
        st.session_state.pool_id = seed_res.pool_id
        st.session_state.snapshot = snap
        st.session_state.scenario = scenario
        st.session_state.step = 1
        st.session_state.results = {}
        diag = client.planning_diagnostics(seed_res.pool_id)
        hint = ""
        if not diag.get("can_assign"):
            hint = " (can_assign=false es normal con AUTO_ASSIGN_ENABLED=false; usá planning/run manual)"
        st.success(
            f"Pool {seed_res.pool_id} — pedidos PENDING (timeline en cada corrida). "
            f"plannable={diag.get('riders_plannable')}{hint}"
        )
    except Exception as e:
        st.error(f"Seed falló: {e}")
    finally:
        client.close()

if st.session_state.get("pool_id"):
    snap_id = st.session_state.snapshot.snapshot_id if st.session_state.get("snapshot") else "—"
    st.info(f"Pool activo: **{st.session_state.pool_id}** | Snapshot: `{snap_id}`")

# --- Paso 1: Snapshot ---
if st.session_state.step >= 1 and st.session_state.get("snapshot"):
    st.header("1. Snapshot capturado")
    snap = st.session_state.snapshot
    with st.expander("Ver JSON snapshot"):
        st.json(snap.to_dict())
    if st.button("Confirmar snapshot → paso 2"):
        st.session_state.step = 2

# --- Paso 2: Local ---
if st.session_state.step >= 2:
    st.header("2. Corrida `local`")
    st.caption("Usa `?optimizer=local` en planning/run (no hace falta reiniciar el backend).")
    if st.button("Ejecutar planning (local)"):
        client = ApiClient(st.session_state.api_base_url)
        try:
            pid = st.session_state.pool_id
            snap = st.session_state.snapshot
            report = run_planning_until_stable(client, pid, optimizer="local")
            orders = list_pool_orders(client, pid, status="ASSIGNED")
            riders, businesses = pool_lookups(client, pid)
            res = collect_backend_result(
                "local",
                "local-matching",
                report,
                orders,
                riders,
                businesses,
                expected_orders=len(snap.orders) if snap else None,
                router=shared_router(),
            )
            res = normalize_assignments_to_spec_keys(snap, res)
            st.session_state.results["local"] = res
            if res.error:
                st.error(res.error)
            else:
                st.session_state.step = 3
                st.success(f"local OK — asignados {res.metrics.get('assign_count')}")
        except Exception as e:
            st.error(str(e))
        finally:
            client.close()

# --- Paso 3: FIFO ---
if st.session_state.step >= 3:
    st.header("3. Corrida `fifo`")
    st.caption("Reset + `?optimizer=fifo` (sin reiniciar backend).")
    if st.button("Reset escenario (REST)"):
        client = ApiClient(st.session_state.api_base_url)
        try:
            sc = st.session_state.get("scenario")
            if sc is None:
                st.error("Primero hacé seed del escenario (guarda la definición del YAML).")
            else:
                _, new_snap = reset_from_snapshot(client, st.session_state.snapshot, sc)
                st.session_state.snapshot = new_snap
                st.success("Pool limpio, pedidos PENDING y timeline READY aplicado.")
        except Exception as e:
            st.error(str(e))
        finally:
            client.close()

    if st.button("Ejecutar planning (fifo)"):
        client = ApiClient(st.session_state.api_base_url)
        try:
            pid = st.session_state.pool_id
            snap = st.session_state.snapshot
            report = run_planning_until_stable(client, pid, optimizer="fifo")
            orders = list_pool_orders(client, pid, status="ASSIGNED")
            riders, businesses = pool_lookups(client, pid)
            res = collect_backend_result(
                "fifo",
                "fifo",
                report,
                orders,
                riders,
                businesses,
                expected_orders=len(snap.orders) if snap else None,
                router=shared_router(),
            )
            res = normalize_assignments_to_spec_keys(snap, res)
            st.session_state.results["fifo"] = res
            if res.error:
                st.error(res.error)
            else:
                st.session_state.step = 4
                st.success(f"fifo OK — asignados {res.metrics.get('assign_count')}")
        except Exception as e:
            st.error(str(e))
        finally:
            client.close()

# --- Paso 4: Random ---
if st.session_state.step >= 4:
    st.header("4. Baseline `random` (Python)")
    rseed = st.number_input("Semilla random", 0, 99999, int(st.session_state.snapshot.seed))
    if st.button("Calcular random"):
        res = compute_random_from_snapshot(
            st.session_state.snapshot,
            seed=int(rseed),
            router=shared_router(),
        )
        st.session_state.results["random"] = res
        st.session_state.step = 5
        st.success(f"random — asignados {res.metrics.get('assign_count')}")

# --- Paso 5: Comparar ---
if st.session_state.step >= 5 and st.session_state.results:
    st.header("5. Comparación")
    results = st.session_state.results
    snap = st.session_state.snapshot

    with st.expander("¿Qué significa cada estrategia?", expanded=True):
        for key in ("local", "fifo", "random"):
            info = STRATEGY_LABELS[key]
            st.markdown(f"**{info['titulo']}** — {info['descripcion']}")

    st.info(
        "**Igualdad de condiciones:** mismo escenario (pedidos, comercios, posición inicial de cada moto, "
        "radio y reglas). Solo cambia el optimizador que decide qué rider lleva cada pedido. "
        "La animación usa siempre el snapshot — no posiciones «en vivo» del backend."
    )
    map_view = shared_map_view(snap)

    st.subheader("Métricas")
    st.dataframe(metrics_comparison_table(results), use_container_width=True)
    for key in ("local", "fifo"):
        r = results.get(key)
        if r and not r.error and r.metrics.get("unassigned_count", 0) > 0:
            st.warning(
                f"**{strategy_heading(key)}:** {r.metrics['unassigned_count']} pedido(s) sin asignar "
                f"de {r.metrics.get('expected_orders', '?')}. Suele deberse a cupo por rider "
                f"(máx. {snap.max_active_orders_per_rider} activos × {len(snap.riders)} riders), "
                "efectivo o reglas del backend — no a un bug del pipeline."
            )

    tab_anim, tab_maps, tab_table, tab_backend = st.tabs(
        ["Animación entregas", "Mapas estáticos", "Tabla", "Backend extra"]
    )

    with tab_anim:
        st.markdown(
            "GIF pre-renderizado con **mapa Geoapify osm-bright** (igual que la web). "
            "Pedidos entran cada ~2,5 s; la simulación dura lo necesario hasta completar retiro + entrega "
            "(~28 km/h + paradas). **Reproducción ×2** respecto al tiempo simulado."
        )
        regen = st.button("Regenerar GIFs", help="Invalida cache y vuelve a construir las animaciones")
        if regen:
            st.session_state.gif_cache = {}
            st.rerun()

        max_cap = len(snap.riders) * snap.max_active_orders_per_rider
        st.caption(
            f"Cupo teórico del escenario: **{max_cap}** pedidos simultáneos "
            f"({len(snap.riders)} riders × {snap.max_active_orders_per_rider} activos). "
            "Si hay menos asignados, suele ser efectivo, geocerca o reglas del backend — no un bug del GIF."
        )

        for key in ("local", "fifo", "random"):
            st.markdown(f"### {strategy_heading(key)}")
            st.caption(strategy_caption(key))
            r = results.get(key) or StrategyResult(key, error="sin datos")
            if r.error:
                st.error(r.error)
                continue
            cache_key = gif_cache_key(snap, key)
            if cache_key not in st.session_state.gif_cache:
                with st.spinner(f"Generando GIF ({strategy_heading(key)})… puede tardar 1–2 min"):
                    try:
                        gif_bytes, warnings, meta = build_delivery_gif(
                            snap, r, router=shared_router()
                        )
                        st.session_state.gif_cache[cache_key] = (gif_bytes, warnings, meta)
                    except Exception as e:
                        st.error(f"No se pudo generar el GIF: {e}")
                        continue
            gif_bytes, warnings, meta = st.session_state.gif_cache[cache_key]
            st.image(gif_bytes, use_container_width=True)
            watch = meta.get("watch_duration_sec")
            sim = meta.get("duration_sec", 0)
            st.caption(
                f"Simulación **{sim:.0f} s** · reproducción **×{meta.get('playback_speed', 2)}**"
                + (f" (~{watch:.0f} s de video)" if watch else "")
                + f" · {meta.get('fps', DEFAULT_FPS)} fps · "
                f"{meta.get('frame_count', '?')} frames · "
                f"asignados {meta.get('assigned_count', '?')} · "
                f"legs {meta.get('legs_count', '?')}"
            )
            for w in warnings[:3]:
                st.warning(w)
            if len(warnings) > 3:
                st.caption(f"+ {len(warnings) - 3} advertencias de routing más")

    with tab_maps:
        st.caption("Estado final de las rutas (mismo mapa y escala que la animación).")
        for key in ("local", "fifo", "random"):
            st.markdown(f"### {strategy_heading(key)}")
            r = results.get(key) or StrategyResult(key, error="sin datos")
            render_strategy_map(snap, r, map_view, router=shared_router())

    with tab_table:
        for key in ("local", "fifo", "random"):
            r = results.get(key)
            if r and r.assignments:
                st.markdown(f"**{strategy_heading(key)}**")
                st.dataframe(pd.DataFrame(r.assignments), use_container_width=True)

    with tab_backend:
        for key in ("local", "fifo"):
            r = results.get(key)
            if r and r.backend_report:
                st.markdown(f"**{strategy_heading(key)}** — PlanningRunReport")
                st.json(r.backend_report)

st.divider()
with st.expander("Configuración manual `.env` raíz (copiar/pegar)"):
    st.code(
        """# --- Demo local optimizador (sin Supabase) ---
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/deliverypool
SPRING_DATASOURCE_USERNAME=postgres
SPRING_DATASOURCE_PASSWORD=postgres
SPRING_JPA_HIBERNATE_DDL_AUTO=create
SPRING_SQL_INIT_MODE=always

APP_SECURITY_REQUIRE_AUTH=false

AUTO_ASSIGN_ENABLED=false
PLANNING_OPTIMIZER_PROVIDER=local
PLANNING_TRAVEL_COST_PROVIDER=geoapify
GEOAPIFY_API_KEY=tu_clave_geoapify
""",
        language="bash",
    )
    st.markdown(
        "El pipeline completo y las corridas manuales usan `?optimizer=` en planning/run; "
        "no hace falta cambiar `PLANNING_OPTIMIZER_PROVIDER` entre local y fifo."
    )
