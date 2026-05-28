"""Mapa real (OSM) con motos animadas — misma simulación para las 3 estrategias."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import plotly.graph_objects as go

from delivery_timeline import position_on_path
from geoapify_routing import RouteProvider, create_router
from metrics import StrategyResult
from snapshot import ScenarioSnapshot
from viz_labels import strategy_heading

LatLon = Tuple[float, float]

MAPBOX_STYLE = "open-street-map"
RIDER_COLORS = ["#27ae60", "#2980b9", "#d35400", "#8e44ad", "#16a085", "#c0392b"]


@dataclass
class DeliveryLeg:
    rider_id: int
    rider_label: str
    order_label: str
    spec_key: str
    waypoints: List[LatLon]
    pickup_path_length_m: float
    duration_m: float


def shared_map_view(snapshot: ScenarioSnapshot) -> Dict[str, Any]:
    """Centro y zoom idénticos para comparar estrategias (más acercado)."""
    lats = [snapshot.pool_center_lat]
    lons = [snapshot.pool_center_lon]
    for o in snapshot.orders:
        lats.extend([o.pickup_lat, o.dest_lat])
        lons.extend([o.pickup_lon, o.dest_lon])
    for r in snapshot.riders:
        lats.append(r.lat)
        lons.append(r.lon)
    lat_span = max(lats) - min(lats)
    lon_span = max(lons) - min(lons)
    span = max(lat_span, lon_span, 0.003)
    zoom = int(16.2 - math.log2(span / 0.004))
    zoom = max(14, min(17, zoom))
    return {
        "center": {"lat": sum(lats) / len(lats), "lon": sum(lons) / len(lons)},
        "zoom": zoom,
    }


def _find_order(snapshot: ScenarioSnapshot, order_ref: Any) -> Optional[Any]:
    ref = str(order_ref)
    for o in snapshot.orders:
        if o.spec_key == ref or (o.order_id is not None and str(o.order_id) == ref):
            return o
    for o in snapshot.orders:
        if ref in (o.spec_key, str(o.order_id)):
            return o
    return None


def _rider_label(snapshot: ScenarioSnapshot, rider_id: int) -> str:
    for r in snapshot.riders:
        if r.rider_id == rider_id:
            return r.spec_key
    return f"R{rider_id}"


def build_delivery_legs(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    router: Optional[RouteProvider] = None,
) -> List[DeliveryLeg]:
    """
    Rutas por calle (Geoapify): posición inicial → comercio → cliente.
    Solo cambian las asignaciones (optimizador); el escenario geográfico es el mismo.
    """
    if result.error or not result.assignments:
        return []

    router = router or create_router()
    rider_starts: Dict[int, LatLon] = {r.rider_id: (r.lat, r.lon) for r in snapshot.riders}
    by_rider: Dict[int, List[DeliveryLeg]] = {}

    for a in result.assignments:
        rid = int(a["rider_id"])
        order = _find_order(snapshot, a.get("order_id"))
        if order is None:
            continue
        start = rider_starts.get(rid)
        if start is None:
            continue
        pickup = (order.pickup_lat, order.pickup_lon)
        dest = (order.dest_lat, order.dest_lon)
        pickup_path = router.route(start, pickup)
        delivery_path = router.route(pickup, dest)
        wps = pickup_path + delivery_path[1:]
        pickup_m = router.path_length_m(pickup_path)
        delivery_m = router.path_length_m(delivery_path)
        leg = DeliveryLeg(
            rider_id=rid,
            rider_label=str(a.get("rider_name") or _rider_label(snapshot, rid)),
            order_label=str(a.get("order_id", order.spec_key)),
            spec_key=order.spec_key,
            waypoints=wps,
            pickup_path_length_m=pickup_m,
            duration_m=pickup_m + delivery_m,
        )
        by_rider.setdefault(rid, []).append(leg)
        rider_starts[rid] = dest

    legs: List[DeliveryLeg] = []
    for rid in sorted(by_rider.keys()):
        legs.extend(by_rider[rid])
    return legs


def _position_on_leg(leg: DeliveryLeg, leg_progress: float) -> Tuple[LatLon, str]:
    p = max(0.0, min(1.0, leg_progress))
    if not leg.waypoints:
        return (0.0, 0.0), "done"
    if leg.duration_m <= 0:
        return leg.waypoints[-1], "done"
    pos = position_on_path(leg.waypoints, p)
    traveled = p * leg.duration_m
    if traveled <= leg.pickup_path_length_m:
        return pos, "pickup"
    return pos, "delivery"


def _rider_position_at_seconds(
    legs: List[DeliveryLeg],
    rider_id: int,
    t_sec: float,
) -> Tuple[LatLon, str, List[LatLon]]:
    """Posición actual y trazo ya recorrido."""
    my_legs = [lg for lg in legs if lg.rider_id == rider_id]
    if not my_legs:
        return (0.0, 0.0), "idle", []

    trail: List[LatLon] = []
    acc = 0.0
    for leg in my_legs:
        if t_sec <= acc + leg.duration_m:
            local = (t_sec - acc) / leg.duration_m if leg.duration_m > 0 else 1.0
            pos, phase = _position_on_leg(leg, local)
            trail.append(leg.waypoints[0])
            if phase == "delivery" or local >= 0.5:
                trail.append(leg.waypoints[1])
            trail.append(pos)
            return pos, phase, trail
        acc += leg.duration_m
        trail.extend(leg.waypoints)
    last = my_legs[-1]
    return last.waypoints[-1], "done", trail


def _global_duration(legs: List[DeliveryLeg]) -> float:
    if not legs:
        return 1.0
    by_rider: Dict[int, float] = {}
    for leg in legs:
        by_rider[leg.rider_id] = by_rider.get(leg.rider_id, 0.0) + leg.duration_m
    return max(by_rider.values()) or 1.0


def _rider_traces_at_time(
    legs: List[DeliveryLeg],
    rider_ids: List[int],
    t_sec: float,
) -> List[go.Scattermapbox]:
    traces: List[go.Scattermapbox] = []
    for j, rid in enumerate(rider_ids):
        color = RIDER_COLORS[j % len(RIDER_COLORS)]
        pos, phase, trail = _rider_position_at_seconds(legs, rid, t_sec)
        if pos == (0.0, 0.0):
            continue
        label = next((lg.rider_label for lg in legs if lg.rider_id == rid), f"R{rid}")
        status = {"pickup": "Yendo al comercio", "delivery": "Entregando", "done": "Entregado"}.get(phase, "")
        if len(trail) >= 2:
            traces.append(
                go.Scattermapbox(
                    lat=[p[0] for p in trail],
                    lon=[p[1] for p in trail],
                    mode="lines",
                    line=dict(width=3, color=color),
                    opacity=0.85,
                    showlegend=False,
                    hoverinfo="skip",
                )
            )
        traces.append(
            go.Scattermapbox(
                lat=[pos[0]],
                lon=[pos[1]],
                mode="markers+text",
                name=label,
                marker=dict(size=16, color=color),
                text=["🏍"],
                textposition="top center",
                textfont=dict(size=18),
                hovertext=[f"Moto {label} — {status}"],
                hoverinfo="text",
            )
        )
    return traces


def _build_static_final_map(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    legs: List[DeliveryLeg],
    rider_ids: List[int],
    duration: float,
    static: List[go.Scattermapbox],
    map_view: Dict[str, Any],
) -> Tuple[go.Figure, str]:
    data = list(static) + _rider_traces_at_time(legs, rider_ids, duration)
    fig = go.Figure(data=data)
    fig.update_layout(
        title=dict(text=f"{strategy_heading(result.strategy)} — rutas finales", x=0.5, xanchor="center"),
        mapbox=dict(style=MAPBOX_STYLE, **map_view),
        margin=dict(l=0, r=0, t=48, b=0),
        height=680,
        showlegend=True,
        legend=dict(orientation="h", yanchor="top", y=1.02, x=0.5, xanchor="center"),
    )
    return fig, ""


def _static_map_traces(
    snapshot: ScenarioSnapshot,
    assigned_spec_keys: Optional[set[str]] = None,
) -> List[go.Scattermapbox]:
    assigned_spec_keys = assigned_spec_keys or set()

    pickup_lats, pickup_lons, pickup_txt = [], [], []
    dest_assigned_lats, dest_assigned_lons, dest_assigned_txt = [], [], []
    dest_pending_lats, dest_pending_lons, dest_pending_txt = [], [], []

    for o in snapshot.orders:
        pickup_lats.append(o.pickup_lat)
        pickup_lons.append(o.pickup_lon)
        pickup_txt.append(f"🏪 Retiro · {o.spec_key}")
        if o.spec_key in assigned_spec_keys:
            dest_assigned_lats.append(o.dest_lat)
            dest_assigned_lons.append(o.dest_lon)
            dest_assigned_txt.append(f"📦 Entrega · {o.spec_key}")
        else:
            dest_pending_lats.append(o.dest_lat)
            dest_pending_lons.append(o.dest_lon)
            dest_pending_txt.append(f"⏳ Sin asignar · {o.spec_key}")

    traces: List[go.Scattermapbox] = [
        go.Scattermapbox(
            lat=pickup_lats,
            lon=pickup_lons,
            mode="markers+text",
            name="Comercios (retiro)",
            marker=dict(size=16, color="#e67e22"),
            text=["🏪"] * len(pickup_lats),
            textposition="top center",
            textfont=dict(size=14),
            hovertext=pickup_txt,
            hoverinfo="text",
        ),
    ]
    if dest_assigned_lats:
        traces.append(
            go.Scattermapbox(
                lat=dest_assigned_lats,
                lon=dest_assigned_lons,
                mode="markers+text",
                name="Clientes asignados",
                marker=dict(size=15, color="#c0392b"),
                text=["📦"] * len(dest_assigned_lats),
                textposition="bottom center",
                textfont=dict(size=13),
                hovertext=dest_assigned_txt,
                hoverinfo="text",
            )
        )
    if dest_pending_lats:
        traces.append(
            go.Scattermapbox(
                lat=dest_pending_lats,
                lon=dest_pending_lons,
                mode="markers+text",
                name="Sin asignar",
                marker=dict(size=13, color="#95a5a6"),
                text=["⏳"] * len(dest_pending_lats),
                textposition="bottom center",
                textfont=dict(size=12),
                hovertext=dest_pending_txt,
                hoverinfo="text",
            )
        )
    traces.append(
        go.Scattermapbox(
            lat=[snapshot.pool_center_lat],
            lon=[snapshot.pool_center_lon],
            mode="markers+text",
            name="Centro pool",
            marker=dict(size=12, color="#8e44ad"),
            text=["🎯"],
            textposition="top center",
            hovertext=["Centro del pool"],
            hoverinfo="text",
        )
    )
    return traces


def build_plotly_delivery_map(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    map_view: Optional[Dict[str, Any]] = None,
    *,
    n_frames: int = 48,
    frame_ms: int = 90,
    router: Optional[RouteProvider] = None,
) -> Tuple[Optional[go.Figure], str]:
    """Mapa OSM interactivo con botón Play; misma escala para todas las estrategias."""
    if result.error:
        return None, result.error
    legs = build_delivery_legs(snapshot, result, router=router)
    if not legs:
        return None, "No hay asignaciones para animar."

    map_view = map_view or shared_map_view(snapshot)
    rider_ids = sorted({lg.rider_id for lg in legs})
    duration = _global_duration(legs)
    assigned_keys = {lg.spec_key for lg in legs}
    static = _static_map_traces(snapshot, assigned_keys)

    if n_frames <= 1:
        return _build_static_final_map(snapshot, result, legs, rider_ids, duration, static, map_view)

    frames: List[go.Frame] = []
    for i in range(n_frames):
        if n_frames == 1:
            t_sec = duration
        else:
            t_sec = (i / max(n_frames - 1, 1)) * duration
        frame_data = list(static) + _rider_traces_at_time(legs, rider_ids, t_sec)
        frames.append(go.Frame(data=frame_data, name=str(i)))

    first_t = 0.0
    initial_riders: List[go.Scattermapbox] = []
    for j, rid in enumerate(rider_ids):
        color = RIDER_COLORS[j % len(RIDER_COLORS)]
        pos, phase, trail = _rider_position_at_seconds(legs, rid, first_t)
        label = next((lg.rider_label for lg in legs if lg.rider_id == rid), f"R{rid}")
        initial_riders.append(
            go.Scattermapbox(
                lat=[pos[0]],
                lon=[pos[1]],
                mode="markers+text",
                name=label,
                marker=dict(size=16, color=color),
                text=[f"🏍 {label}"],
                textposition="top center",
                hoverinfo="text",
            )
        )

    fig = go.Figure(data=static + initial_riders, frames=frames)
    fig.update_layout(
        title=dict(text=strategy_heading(result.strategy), x=0.5, xanchor="center"),
        mapbox=dict(style=MAPBOX_STYLE, **map_view),
        margin=dict(l=0, r=0, t=56, b=0),
        height=680,
        showlegend=True,
        legend=dict(orientation="h", yanchor="top", y=1.02, x=0.5, xanchor="center", font=dict(size=11)),
        annotations=[
            dict(
                text="🏍 moto · 🏪 retiro · 📦 entrega · ⏳ pendiente",
                showarrow=False,
                x=0.5,
                y=-0.06,
                xref="paper",
                yref="paper",
                font=dict(size=11, color="#555"),
            )
        ],
        updatemenus=[
            {
                "type": "buttons",
                "showactive": False,
                "x": 0.12,
                "y": 1.02,
                "buttons": [
                    {
                        "label": "▶ Reproducir",
                        "method": "animate",
                        "args": [
                            None,
                            {
                                "frame": {"duration": frame_ms, "redraw": True},
                                "fromcurrent": True,
                                "transition": {"duration": 0},
                            },
                        ],
                    },
                ],
            }
        ],
        sliders=[
            {
                "active": 0,
                "x": 0.12,
                "len": 0.85,
                "y": -0.02,
                "steps": [
                    {
                        "args": [[f.name], {"frame": {"duration": 0, "redraw": True}, "mode": "immediate"}],
                        "label": "",
                        "method": "animate",
                    }
                    for f in frames
                ],
            }
        ],
    )
    return fig, ""


def build_animation_gif(snapshot, result, **kwargs):
    """Compat: delega en viz_gif.build_delivery_gif."""
    from viz_gif import build_delivery_gif

    try:
        data, warnings, _meta = build_delivery_gif(snapshot, result, **kwargs)
        note = "; ".join(warnings[:2]) if warnings else ""
        return data, note
    except Exception as exc:
        return None, str(exc)
