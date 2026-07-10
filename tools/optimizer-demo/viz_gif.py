"""GIF pre-renderizado con mapa Geoapify (osm-bright, igual que web) y rutas."""

from __future__ import annotations

import io
import json
import logging
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import click

# Backend sin GUI para CLI, tests y servidores headless
os.environ.setdefault("MPLBACKEND", "Agg")

import imageio.v2 as imageio
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.lines import Line2D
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
from viz_labels import strategy_caption, strategy_heading
from viz_theme import (
    COLOR_DEST_ASSIGNED,
    COLOR_DEST_ASSIGNED_EDGE,
    COLOR_DEST_PENDING,
    COLOR_DEST_PENDING_EDGE,
    COLOR_PICKUP,
    COLOR_PICKUP_EDGE,
    COLOR_POOL_CENTER,
    RIDER_COLORS,
    rider_color,
)

logger = logging.getLogger(__name__)

try:
    import contextily as cx
    from xyzservices import TileProvider
except ImportError:  # pragma: no cover
    cx = None
    TileProvider = None  # type: ignore[misc, assignment]

LatLon = Tuple[float, float]
TRANSFORMER = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
# Misma capa base que web/components/Map.tsx (Geoapify osm-bright)
GEOAPIFY_TILE_STYLE = "osm-bright"
GIF_PLAYBACK_SPEED = 2.0
MAP_PADDING_RATIO = 0.22
MIN_GEO_SPAN_DEG = 0.014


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


def load_position_frames(positions_dir: Path) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    positions_dir = Path(positions_dir)
    meta_path = positions_dir / "meta.json"
    frames_path = positions_dir / "frames.jsonl"
    if not meta_path.is_file():
        raise FileNotFoundError(f"Falta {meta_path}")
    if not frames_path.is_file():
        raise FileNotFoundError(f"Falta {frames_path}")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    frames: List[Dict[str, Any]] = []
    for line in frames_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line:
            frames.append(json.loads(line))
    if not frames:
        raise ValueError(f"Sin frames en {frames_path}")
    return meta, frames


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _interp_riders(a: List[Dict], b: List[Dict], t: float) -> List[Dict]:
    by_id = {r["rider_id"]: r for r in b}
    out = []
    for ra in a:
        rid = ra["rider_id"]
        rb = by_id.get(rid, ra)
        out.append(
            {
                **ra,
                "lat": _lerp(float(ra["lat"]), float(rb["lat"]), t),
                "lon": _lerp(float(ra["lon"]), float(rb["lon"]), t),
                "phase": rb.get("phase", ra.get("phase")),
                "active_load": rb.get("active_load", ra.get("active_load")),
            }
        )
    return out


def _frame_at_sim(frames: List[Dict[str, Any]], sim_min: float) -> Dict[str, Any]:
    if sim_min <= frames[0]["sim_min"]:
        return frames[0]
    for i in range(len(frames) - 1):
        left, right = frames[i], frames[i + 1]
        if sim_min <= right["sim_min"]:
            span = right["sim_min"] - left["sim_min"]
            t = 0.0 if span <= 1e-9 else (sim_min - left["sim_min"]) / span
            return {
                "sim_min": sim_min,
                "riders": _interp_riders(left["riders"], right["riders"], t),
                "orders": right["orders"],
            }
    return frames[-1]


def interpolate_frames(
    meta: Dict[str, Any],
    frames: List[Dict[str, Any]],
    *,
    fps: int = DEFAULT_FPS,
    watch_sec: float = DEFAULT_GIF_DURATION_SEC,
) -> List[Dict[str, Any]]:
    sim_start = float(frames[0]["sim_min"])
    sim_end = float(frames[-1]["sim_min"])
    span = max(sim_end - sim_start, 1e-6)
    n_out = max(2, int(watch_sec * fps))
    return [
        _frame_at_sim(frames, sim_start + (i / max(n_out - 1, 1)) * span)
        for i in range(n_out)
    ]


def _geo_bounds_from_run(meta: Dict[str, Any], frames: List[Dict[str, Any]]) -> Dict[str, float]:
    """Unión de todos los puntos del escenario (estable para todo el GIF)."""
    center = meta.get("pool_center") or {}
    lats = [float(center.get("lat", -34.6037))]
    lons = [float(center.get("lon", -58.3816))]
    stored = meta.get("bounds") or {}
    for fr in frames:
        for r in fr.get("riders", []):
            lats.append(float(r["lat"]))
            lons.append(float(r["lon"]))
        for o in fr.get("orders", []):
            lats.extend([float(o["pickup_lat"]), float(o["dest_lat"])])
            lons.extend([float(o["pickup_lon"]), float(o["dest_lon"])])
    if len(lats) < 2:
        return stored or {
            "min_lat": lats[0] - MIN_GEO_SPAN_DEG,
            "max_lat": lats[0] + MIN_GEO_SPAN_DEG,
            "min_lon": lons[0] - MIN_GEO_SPAN_DEG,
            "max_lon": lons[0] + MIN_GEO_SPAN_DEG,
        }
    return {
        "min_lat": min(lats),
        "max_lat": max(lats),
        "min_lon": min(lons),
        "max_lon": max(lons),
    }


def _padded_mercator_limits(bounds: Dict[str, float]) -> Tuple[float, float, float, float]:
    min_lat = float(bounds["min_lat"])
    max_lat = float(bounds["max_lat"])
    min_lon = float(bounds["min_lon"])
    max_lon = float(bounds["max_lon"])
    lat_span = max(max_lat - min_lat, MIN_GEO_SPAN_DEG)
    lon_span = max(max_lon - min_lon, MIN_GEO_SPAN_DEG)
    lat_mid = (max_lat + min_lat) / 2.0
    lon_mid = (max_lon + min_lon) / 2.0
    half_lat = lat_span / 2.0 * (1.0 + MAP_PADDING_RATIO)
    half_lon = lon_span / 2.0 * (1.0 + MAP_PADDING_RATIO)
    min_lat = lat_mid - half_lat
    max_lat = lat_mid + half_lat
    min_lon = lon_mid - half_lon
    max_lon = lon_mid + half_lon
    min_x, min_y = TRANSFORMER.transform(min_lon, min_lat)
    max_x, max_y = TRANSFORMER.transform(max_lon, max_lat)
    return min_x, min_y, max_x, max_y


def _rider_spec_keys(frames: List[Dict[str, Any]]) -> Dict[int, str]:
    labels: Dict[int, str] = {}
    for fr in frames:
        for r in fr.get("riders", []):
            labels[int(r["rider_id"])] = str(r.get("spec_key") or f"R{r['rider_id']}")
    return labels


def _legend_handles(rider_ids: List[int], rider_labels: Dict[int, str]) -> List[Line2D]:
    handles = [
        Line2D(
            [0],
            [0],
            marker="s",
            color="w",
            markerfacecolor=COLOR_PICKUP,
            markeredgecolor=COLOR_PICKUP_EDGE,
            markeredgewidth=0.6,
            markersize=9,
            linestyle="None",
            label="Retiro (comercio)",
        ),
        Line2D(
            [0],
            [0],
            marker="o",
            color="w",
            markerfacecolor=COLOR_DEST_ASSIGNED,
            markeredgecolor=COLOR_DEST_ASSIGNED_EDGE,
            markeredgewidth=0.6,
            markersize=8,
            linestyle="None",
            label="Cliente (en reparto)",
        ),
        Line2D(
            [0],
            [0],
            marker="o",
            color="w",
            markerfacecolor=COLOR_DEST_PENDING,
            markeredgecolor=COLOR_DEST_PENDING_EDGE,
            markeredgewidth=0.6,
            markersize=8,
            linestyle="None",
            label="Cliente (pendiente)",
        ),
        Line2D(
            [0],
            [0],
            marker="*",
            color="w",
            markerfacecolor=COLOR_POOL_CENTER,
            markeredgecolor="white",
            markeredgewidth=0.5,
            markersize=11,
            linestyle="None",
            label="Centro del pool",
        ),
    ]
    for j, rid in enumerate(rider_ids):
        color = rider_color(j)
        label = rider_labels.get(rid, f"R{rid}")
        handles.append(
            Line2D(
                [0],
                [0],
                marker="o",
                color="w",
                markerfacecolor=color,
                markeredgecolor="white",
                markeredgewidth=0.7,
                markersize=10,
                linestyle="None",
                label=f"Repartidor {label}",
            )
        )
    return handles


def build_gif_from_positions(
    positions_dir: Path,
    *,
    fps: int = DEFAULT_FPS,
    watch_sec: float = DEFAULT_GIF_DURATION_SEC,
) -> GifBuildResult:
    if cx is None:
        raise RuntimeError("Falta contextily: pip install contextily")
    meta, frames = load_position_frames(positions_dir)
    dense = interpolate_frames(meta, frames, fps=fps, watch_sec=watch_sec)
    strategy_key = str(meta.get("strategy", "sim"))
    title = strategy_heading(strategy_key)
    caption = strategy_caption(strategy_key)
    rendered = _render_position_frames(meta, dense, title, caption=caption)
    frame_duration_sec = (1.0 / fps) / GIF_PLAYBACK_SPEED
    buf = io.BytesIO()
    imageio.mimsave(buf, rendered, format="GIF", duration=frame_duration_sec, loop=0)
    return GifBuildResult(
        data=buf.getvalue(),
        warnings=[],
        duration_sec=float(watch_sec),
        fps=fps,
        frame_count=len(rendered),
    )


def _render_position_frames(
    meta: Dict[str, Any],
    frames: List[Dict[str, Any]],
    title: str,
    *,
    caption: str = "",
) -> List[np.ndarray]:
    geo = _geo_bounds_from_run(meta, frames)
    min_x, min_y, max_x, max_y = _padded_mercator_limits(geo)
    rider_ids = sorted({int(r["rider_id"]) for fr in frames for r in fr.get("riders", [])})
    rider_labels = _rider_spec_keys(frames)

    fig, ax = plt.subplots(figsize=(10.5, 8.8), dpi=72)
    fig.subplots_adjust(bottom=0.18, top=0.88)
    ax.set_xlim(min_x, max_x)
    ax.set_ylim(min_y, max_y)
    ax.set_aspect("equal")
    ax.axis("off")
    fig.suptitle(title, fontsize=13, fontweight="bold", y=0.96)
    if caption:
        fig.text(0.5, 0.91, caption, ha="center", va="top", fontsize=8, color="#64748b", wrap=True)
    ncol = min(4, max(1, len(rider_ids) + 2))
    fig.legend(
        handles=_legend_handles(rider_ids, rider_labels),
        loc="lower center",
        bbox_to_anchor=(0.5, 0.02),
        ncol=ncol,
        fontsize=7,
        framealpha=0.95,
        title="Qué es cada marca",
        title_fontsize=8,
        borderaxespad=0.0,
    )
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

    center = meta.get("pool_center") or {}
    if center.get("lat") is not None:
        cx_pt, cy_pt = _merc_point((float(center["lat"]), float(center["lon"])))
        ax.scatter(
            [cx_pt],
            [cy_pt],
            c=COLOR_POOL_CENTER,
            s=70,
            marker="*",
            zorder=3,
            edgecolors="white",
            linewidths=0.6,
        )

    dynamic: List[Any] = []
    out: List[np.ndarray] = []
    for fr in frames:
        _clear_artists(dynamic)
        _draw_positions_frame(ax, fr, rider_ids, rider_labels, dynamic)
        out.append(_capture_fig_rgb(fig))
    plt.close(fig)
    return out


def _draw_positions_frame(
    ax,
    frame: Dict[str, Any],
    rider_ids: List[int],
    rider_labels: Dict[int, str],
    dynamic: List[Any],
) -> None:
    all_orders = frame.get("orders", [])
    assigned = {
        o["spec_key"]
        for o in all_orders
        if o.get("assigned_rider_id") is not None and o.get("visible")
    }
    pickup_lats, pickup_lons = [], []
    seen_pickup: set[tuple[float, float]] = set()
    for o in all_orders:
        pk = (float(o["pickup_lat"]), float(o["pickup_lon"]))
        if pk in seen_pickup:
            continue
        seen_pickup.add(pk)
        pickup_lats.append(pk[0])
        pickup_lons.append(pk[1])

    dest_a_lats, dest_a_lons = [], []
    dest_p_lats, dest_p_lons = [], []
    for o in all_orders:
        if not o.get("visible"):
            continue
        if o["spec_key"] in assigned and o.get("status") in (
            "ASSIGNED",
            "IN_TRAVEL",
            "DELIVERED",
        ):
            dest_a_lats.append(o["dest_lat"])
            dest_a_lons.append(o["dest_lon"])
        else:
            dest_p_lats.append(o["dest_lat"])
            dest_p_lons.append(o["dest_lon"])
    if pickup_lats:
        px, py = _merc_coords(list(zip(pickup_lats, pickup_lons)))
        sc = ax.scatter(
            px,
            py,
            c=COLOR_PICKUP,
            s=65,
            marker="s",
            zorder=4,
            edgecolors=COLOR_PICKUP_EDGE,
            linewidths=0.5,
        )
        dynamic.append(sc)
    if dest_a_lats:
        dx, dy = _merc_coords(list(zip(dest_a_lats, dest_a_lons)))
        sc = ax.scatter(
            dx,
            dy,
            c=COLOR_DEST_ASSIGNED,
            s=58,
            marker="o",
            zorder=4,
            edgecolors=COLOR_DEST_ASSIGNED_EDGE,
            linewidths=0.5,
        )
        dynamic.append(sc)
    if dest_p_lats:
        dx, dy = _merc_coords(list(zip(dest_p_lats, dest_p_lons)))
        sc = ax.scatter(
            dx,
            dy,
            c=COLOR_DEST_PENDING,
            s=52,
            marker="o",
            zorder=3,
            edgecolors=COLOR_DEST_PENDING_EDGE,
            linewidths=0.5,
        )
        dynamic.append(sc)

    riders_by_id = {r["rider_id"]: r for r in frame.get("riders", [])}
    for j, rid in enumerate(rider_ids):
        r = riders_by_id.get(rid)
        if not r:
            continue
        color = rider_color(j)
        mx, my = _merc_point((float(r["lat"]), float(r["lon"])))
        sc = ax.scatter(
            [mx],
            [my],
            c=[color],
            s=95,
            zorder=6,
            edgecolors="white",
            linewidths=1.0,
        )
        dynamic.append(sc)
        label = rider_labels.get(rid, f"R{rid}")
        ann = ax.annotate(
            label,
            (mx, my),
            textcoords="offset points",
            xytext=(0, 7),
            ha="center",
            fontsize=7,
            fontweight="bold",
            color=color,
            bbox=dict(boxstyle="round,pad=0.2", facecolor="white", alpha=0.85, edgecolor=color),
            zorder=7,
        )
        dynamic.append(ann)

    sim_min = float(frame.get("sim_min", 0))
    time_txt = ax.text(
        0.99,
        0.02,
        f"t = {sim_min:.1f} min (simulado)",
        transform=ax.transAxes,
        ha="right",
        va="bottom",
        fontsize=8,
        color="#2c3e50",
        bbox=dict(boxstyle="round,pad=0.35", facecolor="white", alpha=0.9),
        zorder=8,
    )
    dynamic.append(time_txt)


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
    caption = strategy_caption(result.strategy)
    frames = _render_frames(timeline, strategy_heading(result.strategy), caption=caption)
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


def _render_frames(timeline: DeliveryTimeline, title: str, *, caption: str = "") -> List[np.ndarray]:
    b = timeline.bounds
    min_x, min_y = TRANSFORMER.transform(b["min_lon"], b["min_lat"])
    max_x, max_y = TRANSFORMER.transform(b["max_lon"], b["max_lat"])

    fig, ax = plt.subplots(figsize=(10.5, 8.8), dpi=72)
    fig.subplots_adjust(bottom=0.14, top=0.88)
    ax.set_xlim(min_x, max_x)
    ax.set_ylim(min_y, max_y)
    ax.set_aspect("equal")
    ax.axis("off")
    fig.suptitle(title, fontsize=13, fontweight="bold", y=0.96)
    if caption:
        fig.text(0.5, 0.91, caption, ha="center", va="top", fontsize=8, color="#64748b")
    rider_ids = sorted(timeline.rider_starts.keys())
    ncol = min(4, max(1, len(rider_ids) + 2))
    fig.legend(
        handles=_legend_handles(rider_ids, {rid: f"R{rid}" for rid in rider_ids}),
        loc="lower center",
        bbox_to_anchor=(0.5, 0.02),
        ncol=ncol,
        fontsize=7,
        framealpha=0.95,
        title="Leyenda",
        title_fontsize=8,
    )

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
        color = rider_color(j)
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


@click.command()
@click.argument("positions_dir", type=click.Path(exists=True, file_okay=False, path_type=Path))
@click.option("-o", "--output", "output_path", type=click.Path(path_type=Path), default=None)
@click.option("--fps", default=DEFAULT_FPS, show_default=True)
@click.option("--watch-sec", default=DEFAULT_GIF_DURATION_SEC, show_default=True)
def main(positions_dir: Path, output_path: Optional[Path], fps: int, watch_sec: float) -> None:
    """Genera GIF desde meta.json + frames.jsonl de una corrida."""
    out = output_path or (positions_dir / "delivery.gif")
    result = build_gif_from_positions(positions_dir, fps=fps, watch_sec=watch_sec)
    out.write_bytes(result.data)
    click.echo(f"GIF {out} ({result.frame_count} frames, {result.duration_sec}s sim → {watch_sec}s watch)")


if __name__ == "__main__":
    main()
