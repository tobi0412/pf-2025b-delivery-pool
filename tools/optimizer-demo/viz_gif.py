"""GIF pre-renderizado con mapa Geoapify (osm-bright, igual que web) y rutas."""

from __future__ import annotations

import io
import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import imageio.v2 as imageio
import matplotlib.pyplot as plt
import numpy as np
from pyproj import Transformer

from delivery_timeline import (
    DEFAULT_FPS,
    DEFAULT_GIF_DURATION_SEC,
    DeliveryTimeline,
    OrderAppearance,
    build_delivery_timeline,
    rider_visual_at,
    visible_orders,
)
from metrics import StrategyResult
from geoapify_routing import RouteProvider, create_router
from routing_config import geoapify_api_key
from snapshot import ScenarioSnapshot
from viz_labels import strategy_heading

logger = logging.getLogger(__name__)

try:
    import contextily as cx
    from xyzservices import TileProvider
except ImportError:  # pragma: no cover
    cx = None
    TileProvider = None  # type: ignore[misc, assignment]

LatLon = Tuple[float, float]
TRANSFORMER = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
RIDER_COLORS = ["#27ae60", "#2980b9", "#d35400", "#8e44ad", "#16a085", "#c0392b"]
# Misma capa base que web/components/Map.tsx (Geoapify osm-bright)
GEOAPIFY_TILE_STYLE = "osm-bright"
GIF_PLAYBACK_SPEED = 2.0


@dataclass
class GifBuildResult:
    data: bytes
    warnings: List[str]
    duration_sec: float
    fps: int
    frame_count: int


def geoapify_web_basemap() -> "TileProvider":
    """Tiles idénticos al panel web (Leaflet + Geoapify osm-bright)."""
    if TileProvider is None:
        raise RuntimeError("Falta xyzservices (instalado con contextily)")
    key = geoapify_api_key()
    if not key:
        raise RuntimeError("GEOAPIFY_API_KEY requerida para tiles del GIF")
    return TileProvider(
        name="GeoapifyOsmBright",
        url=(
            f"https://maps.geoapify.com/v1/tile/{GEOAPIFY_TILE_STYLE}"
            f"/{{z}}/{{x}}/{{y}}.png?apiKey={key}"
        ),
        attribution="Powered by Geoapify | © OpenStreetMap contributors",
        max_zoom=20,
    )


def gif_cache_key(
    snapshot: ScenarioSnapshot,
    strategy: str,
    fps: int = DEFAULT_FPS,
) -> str:
    return f"{snapshot.snapshot_id}:{strategy}:auto:{fps}:x{GIF_PLAYBACK_SPEED}:{GEOAPIFY_TILE_STYLE}"


def build_delivery_gif(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    *,
    fps: int = DEFAULT_FPS,
    router: Optional[RouteProvider] = None,
) -> Tuple[bytes, List[str], Dict[str, Any]]:
    """
    Construye GIF animado. Devuelve (bytes, warnings, meta).
    """
    if result.error:
        raise ValueError(result.error)

    if cx is None:
        raise RuntimeError("Falta contextily: pip install contextily")

    router = router or create_router()
    timeline = build_delivery_timeline(
        snapshot,
        result,
        router,
        fps=fps,
    )

    warnings = list(timeline.routing_warnings)
    frames = _render_frames(timeline, strategy_heading(result.strategy))
    if not frames:
        raise ValueError("No se generaron frames")

    frame_duration_sec = (1.0 / fps) / GIF_PLAYBACK_SPEED
    buf = io.BytesIO()
    imageio.mimsave(buf, frames, format="GIF", duration=frame_duration_sec, loop=0)
    watch_sec = len(frames) * frame_duration_sec
    meta = {
        "duration_sec": timeline.duration_sec,
        "watch_duration_sec": round(watch_sec, 1),
        "playback_speed": GIF_PLAYBACK_SPEED,
        "fps": fps,
        "frame_count": len(frames),
        "order_interval_sec": timeline.order_interval_sec,
        "legs_count": len(timeline.legs),
        "assigned_count": len(timeline.assigned_spec_keys),
    }
    return buf.getvalue(), warnings, meta


def _render_frames(timeline: DeliveryTimeline, title: str) -> List[np.ndarray]:
    b = timeline.bounds
    min_x, min_y = TRANSFORMER.transform(b["min_lon"], b["min_lat"])
    max_x, max_y = TRANSFORMER.transform(b["max_lon"], b["max_lat"])

    fig, ax = plt.subplots(figsize=(9, 7), dpi=72)
    ax.set_xlim(min_x, max_x)
    ax.set_ylim(min_y, max_y)
    ax.set_aspect("equal")
    ax.axis("off")
    ax.set_title(title, fontsize=11, pad=8)

    try:
        cx.add_basemap(
            ax,
            source=geoapify_web_basemap(),
            crs="EPSG:3857",
            attribution_size=7,
        )
    except Exception as exc:
        logger.warning("Basemap Geoapify falló: %s", exc)
        ax.set_facecolor("#e8e4df")

    dynamic: List[Any] = []
    frames: List[np.ndarray] = []
    n_frames = timeline.frame_count
    rider_ids = sorted(timeline.rider_starts.keys())

    for i in range(n_frames):
        t_sec = (i / max(n_frames - 1, 1)) * timeline.duration_sec
        _clear_artists(dynamic)
        _draw_frame(ax, timeline, t_sec, rider_ids, dynamic)
        frames.append(_capture_fig_rgb(fig))

    plt.close(fig)
    return frames


def _capture_fig_rgb(fig) -> np.ndarray:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", facecolor="white", dpi=fig.dpi, bbox_inches=None, pad_inches=0.1)
    buf.seek(0)
    return imageio.imread(buf)


def _clear_artists(artists: List[Any]) -> None:
    for a in artists:
        try:
            a.remove()
        except Exception:
            pass
    artists.clear()


def _draw_frame(
    ax,
    timeline: DeliveryTimeline,
    t_sec: float,
    rider_ids: List[int],
    dynamic: List[Any],
) -> None:
    visible = visible_orders(timeline, t_sec)
    _draw_orders(ax, visible, timeline.assigned_spec_keys, dynamic)

    for j, rid in enumerate(rider_ids):
        color = RIDER_COLORS[j % len(RIDER_COLORS)]
        vis = rider_visual_at(timeline, rid, t_sec)
        pos = vis.position
        if pos == (0.0, 0.0):
            pos = timeline.rider_starts.get(rid, pos)
        if pos == (0.0, 0.0):
            continue
        for poly in vis.route_lines:
            if len(poly) >= 2:
                xs, ys = _merc_coords(poly)
                line = ax.plot(xs, ys, color=color, linewidth=2.5, alpha=0.85, zorder=5)[0]
                dynamic.append(line)
        mx, my = _merc_point(pos)
        dot = ax.scatter([mx], [my], c=[color], s=80, zorder=6, edgecolors="white", linewidths=0.8)
        dynamic.append(dot)


def _draw_orders(
    ax,
    orders: List[OrderAppearance],
    assigned_keys: set,
    dynamic: List[Any],
) -> None:
    if not orders:
        return

    pickup_lats, pickup_lons = [], []
    dest_a_lats, dest_a_lons = [], []
    dest_p_lats, dest_p_lons = [], []

    for o in orders:
        pickup_lats.append(o.pickup[0])
        pickup_lons.append(o.pickup[1])
        if o.assigned and o.spec_key in assigned_keys:
            dest_a_lats.append(o.dest[0])
            dest_a_lons.append(o.dest[1])
        else:
            dest_p_lats.append(o.dest[0])
            dest_p_lons.append(o.dest[1])

    if pickup_lats:
        px, py = _merc_coords(list(zip(pickup_lats, pickup_lons)))
        sc = ax.scatter(px, py, c="#e67e22", s=55, marker="s", zorder=4, label="Retiro")
        dynamic.append(sc)

    if dest_a_lats:
        dx, dy = _merc_coords(list(zip(dest_a_lats, dest_a_lons)))
        sc = ax.scatter(dx, dy, c="#c0392b", s=50, marker="o", zorder=4)
        dynamic.append(sc)

    if dest_p_lats:
        dx, dy = _merc_coords(list(zip(dest_p_lats, dest_p_lons)))
        sc = ax.scatter(dx, dy, c="#95a5a6", s=45, marker="o", zorder=3)
        dynamic.append(sc)


def _merc_point(p: LatLon) -> Tuple[float, float]:
    x, y = TRANSFORMER.transform(p[1], p[0])
    return x, y


def _merc_coords(points: List[LatLon]) -> Tuple[List[float], List[float]]:
    lons = [p[1] for p in points]
    lats = [p[0] for p in points]
    xs, ys = TRANSFORMER.transform(lons, lats)
    return list(xs), list(ys)
