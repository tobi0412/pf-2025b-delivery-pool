"""Paleta y estilos compartidos (web Map.tsx + OperationsDashboard)."""

from __future__ import annotations

from typing import Any, Dict, Optional

from routing_config import geoapify_api_key

# Repartidores (misma secuencia que Map.tsx / viz_animation)
RIDER_COLORS = ["#27ae60", "#2980b9", "#d35400", "#8e44ad", "#16a085", "#c0392b"]

# Puntos de interés
COLOR_PICKUP = "#d97706"  # ámbar — comercio / retiro
COLOR_PICKUP_EDGE = "#b45309"
COLOR_DEST_ASSIGNED = "#dc2626"  # rojo — entrega en reparto
COLOR_DEST_ASSIGNED_EDGE = "#991b1b"
COLOR_DEST_PENDING = "#94a3b8"  # slate — pendiente
COLOR_DEST_PENDING_EDGE = "#64748b"
COLOR_POOL_CENTER = "#475569"
COLOR_ROUTE = "#6366f1"  # índigo suave — rutas planificadas
COLOR_ROUTE_OPACITY = 0.45

GEOAPIFY_TILE_STYLE = "osm-bright"
MAPBOX_FALLBACK_STYLE = "open-street-map"

# Panel / dashboard
PANEL_BG = "#f8fafc"
PANEL_BORDER = "#e2e8f0"
PANEL_SHADOW = "0 1px 3px rgba(15, 23, 42, 0.08)"
TEXT_MUTED = "#64748b"
TEXT_PRIMARY = "#0f172a"
ACCENT = "#2563eb"


def rider_color(index: int) -> str:
    return RIDER_COLORS[index % len(RIDER_COLORS)]


def geoapify_mapbox_style() -> str:
    """Estilo Plotly Mapbox alineado a web/components/Map.tsx (osm-bright)."""
    key = geoapify_api_key()
    if key:
        return (
            f"https://maps.geoapify.com/v1/styles/{GEOAPIFY_TILE_STYLE}"
            f"/style.json?apiKey={key}"
        )
    return MAPBOX_FALLBACK_STYLE


def mapbox_layout(map_view: Dict[str, Any]) -> Dict[str, Any]:
    return {"style": geoapify_mapbox_style(), **map_view}


def plotly_font() -> Dict[str, Any]:
    return dict(family="system-ui, -apple-system, Segoe UI, sans-serif", color=TEXT_PRIMARY)
