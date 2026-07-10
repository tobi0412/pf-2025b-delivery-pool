"""Mapas Plotly animados — misma identidad visual que web (Geoapify osm-bright)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import plotly.graph_objects as go

from delivery_timeline import position_on_path
from geo_utils import path_from
from geoapify_routing import RouteProvider, create_router
from metrics import StrategyResult
from snapshot import ScenarioSnapshot
from viz_labels import strategy_heading
from viz_theme import (
    COLOR_DEST_ASSIGNED,
    COLOR_DEST_PENDING,
    COLOR_PICKUP,
    COLOR_POOL_CENTER,
    COLOR_ROUTE,
    COLOR_ROUTE_OPACITY,
    mapbox_layout,
    plotly_font,
    rider_color,
)

LatLon = Tuple[float, float]


@dataclass
class DeliveryLeg:
    rider_id: int
    rider_label: str
    order_label: str
    spec_key: str
    pickup: LatLon
    dest: LatLon
    waypoints: List[LatLon]
    pickup_path_length_m: float
    duration_m: float


def shared_map_view(snapshot: ScenarioSnapshot) -> Dict[str, Any]:
    """Centro y zoom idénticos para comparar estrategias side-by-side."""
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
    """Rutas por calle (Geoapify): posición inicial → comercio → cliente."""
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
        pickup_path = path_from(start, pickup, router.route(start, pickup))
        delivery_path = path_from(pickup, dest, router.route(pickup, dest))
        wps = pickup_path + delivery_path[1:]
        pickup_m = router.path_length_m(pickup_path)
        delivery_m = router.path_length_m(delivery_path)
        leg = DeliveryLeg(
            rider_id=rid,
            rider_label=str(a.get("rider_name") or _rider_label(snapshot, rid)),
            order_label=str(a.get("order_id", order.spec_key)),
            spec_key=order.spec_key,
            pickup=pickup,
            dest=dest,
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
    return last.dest, "done", trail


def _global_duration(legs: List[DeliveryLeg]) -> float:
    if not legs:
        return 1.0
    by_rider: Dict[int, float] = {}
    for leg in legs:
        by_rider[leg.rider_id] = by_rider.get(leg.rider_id, 0.0) + leg.duration_m
    return max(by_rider.values()) or 1.0


def _route_plan_traces(
    legs: List[DeliveryLeg],
    rider_ids: List[int],
) -> List[go.Scattermapbox]:
    """Rutas planificadas (Geoapify) como líneas tenues de referencia."""
    traces: List[go.Scattermapbox] = []
    for j, rid in enumerate(rider_ids):
        color = rider_color(j)
        for leg in legs:
            if leg.rider_id != rid or len(leg.waypoints) < 2:
                continue
            traces.append(
                go.Scattermapbox(
                    lat=[p[0] for p in leg.waypoints],
                    lon=[p[1] for p in leg.waypoints],
                    mode="lines",
                    name=f"Ruta {leg.order_label}",
                    legendgroup="rutas",
                    showlegend=False,
                    line=dict(width=2, color=color),
                    opacity=COLOR_ROUTE_OPACITY,
                    hovertext=[
                        f"Pedido {leg.order_label} · repartidor {leg.rider_label} · por calle (Geoapify)"
                    ],
                    hoverinfo="text",
                )
            )
    return traces


def _rider_traces_at_time(
    legs: List[DeliveryLeg],
    rider_ids: List[int],
    t_sec: float,
) -> List[go.Scattermapbox]:
    traces: List[go.Scattermapbox] = []
    for j, rid in enumerate(rider_ids):
        color = rider_color(j)
        pos, phase, trail = _rider_position_at_seconds(legs, rid, t_sec)
        if pos == (0.0, 0.0):
            continue
        label = next((lg.rider_label for lg in legs if lg.rider_id == rid), f"R{rid}")
        status = {
            "pickup": "Yendo al comercio",
            "delivery": "Entregando al cliente",
            "done": "Entregado",
            "idle": "Disponible",
        }.get(phase, "")
        if len(trail) >= 2:
            traces.append(
                go.Scattermapbox(
                    lat=[p[0] for p in trail],
                    lon=[p[1] for p in trail],
                    mode="lines",
                    line=dict(width=4, color=color),
                    opacity=0.9,
                    showlegend=False,
                    hoverinfo="skip",
                )
            )
        traces.append(
            go.Scattermapbox(
                lat=[pos[0]],
                lon=[pos[1]],
                mode="markers+text",
                name=f"Repartidor {label}",
                legendgroup=f"rider_{rid}",
                marker=dict(size=18, color=color, opacity=0.95),
                text=["🛵"],
                textposition="top center",
                textfont=dict(size=16),
                hovertext=[f"Repartidor {label} — {status}"],
                hoverinfo="text",
            )
        )
    return traces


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
        pickup_txt.append(f"🏪 Retiro · pedido {o.spec_key}")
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
            legendgroup="pickup",
            marker=dict(size=17, color=COLOR_PICKUP, opacity=0.95),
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
                name="Clientes (asignados)",
                legendgroup="dest",
                marker=dict(size=16, color=COLOR_DEST_ASSIGNED),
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
                legendgroup="pending",
                marker=dict(size=14, color=COLOR_DEST_PENDING),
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
            name="Centro del pool",
            legendgroup="pool",
            marker=dict(size=13, color=COLOR_POOL_CENTER),
            text=["🎯"],
            textposition="top center",
            hovertext=["Centro operativo del pool"],
            hoverinfo="text",
        )
    )
    return traces


def _figure_layout(
    title: str,
    map_view: Dict[str, Any],
    *,
    height: int = 620,
    show_play: bool = False,
    frames: Optional[List[go.Frame]] = None,
    frame_ms: int = 90,
) -> Dict[str, Any]:
    layout: Dict[str, Any] = dict(
        title=dict(text=title, x=0.5, xanchor="center", font=dict(size=14)),
        mapbox=mapbox_layout(map_view),
        margin=dict(l=0, r=0, t=52, b=36),
        height=height,
        font=plotly_font(),
        showlegend=True,
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.01,
            x=0.5,
            xanchor="center",
            font=dict(size=10),
            bgcolor="rgba(248,250,252,0.92)",
            bordercolor="#e2e8f0",
            borderwidth=1,
        ),
        annotations=[
            dict(
                text="🛵 repartidor · 🏪 retiro · 📦 entrega · ⏳ pendiente · línea tenue = ruta por calle",
                showarrow=False,
                x=0.5,
                y=-0.04,
                xref="paper",
                yref="paper",
                font=dict(size=10, color="#64748b"),
            )
        ],
    )
    if show_play and frames:
        layout["updatemenus"] = [
            {
                "type": "buttons",
                "showactive": False,
                "x": 0.02,
                "y": 1.08,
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
                    {
                        "label": "⏸ Pausa",
                        "method": "animate",
                        "args": [[str(len(frames) - 1)], {"frame": {"duration": 0}, "mode": "immediate"}],
                    },
                ],
            }
        ]
        layout["sliders"] = [
            {
                "active": 0,
                "x": 0.08,
                "len": 0.88,
                "y": -0.02,
                "currentvalue": {"prefix": "Progreso: ", "visible": False},
                "steps": [
                    {
                        "args": [[f.name], {"frame": {"duration": 0, "redraw": True}, "mode": "immediate"}],
                        "label": "",
                        "method": "animate",
                    }
                    for f in frames
                ],
            }
        ]
    return layout


def _build_static_final_map(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    legs: List[DeliveryLeg],
    rider_ids: List[int],
    duration: float,
    static: List[go.Scattermapbox],
    route_traces: List[go.Scattermapbox],
    map_view: Dict[str, Any],
) -> Tuple[go.Figure, str]:
    data = route_traces + static + _rider_traces_at_time(legs, rider_ids, duration)
    fig = go.Figure(data=data)
    fig.update_layout(
        **_figure_layout(f"{strategy_heading(result.strategy)} — rutas finales", map_view)
    )
    return fig, ""


def build_plotly_delivery_map(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    map_view: Optional[Dict[str, Any]] = None,
    *,
    n_frames: int = 48,
    frame_ms: int = 90,
    router: Optional[RouteProvider] = None,
) -> Tuple[Optional[go.Figure], str]:
    """Mapa OSM interactivo; misma escala para todas las estrategias."""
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
    route_traces = _route_plan_traces(legs, rider_ids)

    if n_frames <= 1:
        return _build_static_final_map(
            snapshot, result, legs, rider_ids, duration, static, route_traces, map_view
        )

    frames: List[go.Frame] = []
    for i in range(n_frames):
        t_sec = (i / max(n_frames - 1, 1)) * duration
        frame_data = route_traces + static + _rider_traces_at_time(legs, rider_ids, t_sec)
        frames.append(go.Frame(data=frame_data, name=str(i)))

    initial = route_traces + static + _rider_traces_at_time(legs, rider_ids, 0.0)
    fig = go.Figure(data=initial, frames=frames)
    fig.update_layout(
        **_figure_layout(
            strategy_heading(result.strategy),
            map_view,
            show_play=True,
            frames=frames,
            frame_ms=frame_ms,
        )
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
