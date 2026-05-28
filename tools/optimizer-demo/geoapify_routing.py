"""Rutas por calle vía Geoapify Routing (modo estricto, sin fallback)."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional, Protocol, Tuple, runtime_checkable

import httpx

from geo_utils import distance_meters
from routing_config import GeoapifyConfigError, require_geoapify_api_key

LatLon = Tuple[float, float]
logger = logging.getLogger(__name__)

GEOAPIFY_ROUTING_BASE = "https://api.geoapify.com/v1/routing"


class GeoapifyRoutingError(RuntimeError):
    """Error al consultar Geoapify Routing."""


@runtime_checkable
class RouteProvider(Protocol):
    def route(self, start: LatLon, end: LatLon) -> List[LatLon]: ...

    def path_length_m(self, path: List[LatLon]) -> float: ...

    def estimate_meters(self, start: LatLon, end: LatLon) -> float: ...

    def warnings(self) -> List[str]: ...


@dataclass
class GeoapifyRouter:
    """Cliente Geoapify con cache y throttle opcional."""

    api_key: str = ""
    timeout_sec: float = 10.0
    min_interval_sec: float = 0.25
    _cache: Dict[str, List[LatLon]] = field(default_factory=dict)
    _distance_cache: Dict[str, float] = field(default_factory=dict)
    _warnings: List[str] = field(default_factory=list)
    _last_request_at: float = 0.0
    _fetch: Optional[Callable[[str], dict]] = None

    def __post_init__(self) -> None:
        if not self.api_key:
            self.api_key = require_geoapify_api_key()

    def warnings(self) -> List[str]:
        return list(self._warnings)

    def route(self, start: LatLon, end: LatLon) -> List[LatLon]:
        key = _cache_key(start, end)
        if key in self._cache:
            return self._cache[key]
        data = self._fetch_route_data(start, end)
        path = parse_geoapify_route(data)
        self._cache[key] = path
        dist = _distance_from_feature(data)
        if dist is not None:
            self._distance_cache[key] = dist
        return path

    def estimate_meters(self, start: LatLon, end: LatLon) -> float:
        key = _cache_key(start, end)
        if key in self._distance_cache:
            return self._distance_cache[key]
        if key in self._cache:
            return self.path_length_m(self._cache[key])
        data = self._fetch_route_data(start, end)
        path = parse_geoapify_route(data)
        self._cache[key] = path
        dist = _distance_from_feature(data)
        if dist is None or dist <= 0:
            dist = self.path_length_m(path)
        self._distance_cache[key] = dist
        return dist

    def path_length_m(self, path: List[LatLon]) -> float:
        if len(path) < 2:
            return 0.0
        total = 0.0
        for i in range(len(path) - 1):
            total += distance_meters(*path[i], *path[i + 1])
        return total

    def _fetch_route_data(self, start: LatLon, end: LatLon) -> dict:
        self._throttle()
        waypoints = f"{start[0]},{start[1]}|{end[0]},{end[1]}"
        url = (
            f"{GEOAPIFY_ROUTING_BASE}"
            f"?waypoints={waypoints}&mode=drive&apiKey={self.api_key}"
        )
        try:
            if self._fetch is not None:
                return self._fetch(url)
            with httpx.Client(timeout=self.timeout_sec) as client:
                response = client.get(url)
                response.raise_for_status()
                return response.json()
        except GeoapifyRoutingError:
            raise
        except Exception as exc:
            msg = f"Geoapify routing falló ({start}→{end}): {exc}"
            logger.error(msg)
            raise GeoapifyRoutingError(msg) from exc

    def _throttle(self) -> None:
        if self._fetch is not None:
            return
        now = time.monotonic()
        wait = self.min_interval_sec - (now - self._last_request_at)
        if wait > 0:
            time.sleep(wait)
        self._last_request_at = time.monotonic()


def create_router() -> GeoapifyRouter:
    """Factory usada por app, métricas y visualizaciones."""
    try:
        return GeoapifyRouter()
    except GeoapifyConfigError:
        raise


def _flatten_coordinates(coords: object) -> List[Tuple[float, float]]:
    """
    Geoapify puede devolver LineString o MultiLineString (coordenadas anidadas).
    Misma lógica que mobile/web parseGeoapifyRouteGeometry.
    """
    if not coords or not isinstance(coords, list):
        return []

    first = coords[0]
    if isinstance(first, (list, tuple)) and len(first) >= 2 and isinstance(first[0], (int, float)):
        raw: List[Tuple[float, float]] = []
        for c in coords:
            if isinstance(c, (list, tuple)) and len(c) >= 2:
                raw.append((float(c[0]), float(c[1])))
        return raw

    if isinstance(first, (list, tuple)) and first and isinstance(first[0], (list, tuple)):
        flat: List[Tuple[float, float]] = []
        for line in coords:
            if not isinstance(line, list):
                continue
            for c in line:
                if isinstance(c, (list, tuple)) and len(c) >= 2:
                    flat.append((float(c[0]), float(c[1])))
        return flat

    return []


def parse_geoapify_route(data: dict) -> List[LatLon]:
    features = data.get("features") or []
    if not features:
        raise GeoapifyRoutingError("Geoapify devolvió features vacío")
    geometry = features[0].get("geometry") or {}
    geom_type = geometry.get("type", "")
    lon_lat_pairs = _flatten_coordinates(geometry.get("coordinates"))
    if len(lon_lat_pairs) < 2:
        raise GeoapifyRoutingError(
            f"Geoapify devolvió geometría inválida (type={geom_type!r}, puntos={len(lon_lat_pairs)})"
        )
    return [(lat, lon) for lon, lat in lon_lat_pairs]


def _distance_from_feature(data: dict) -> Optional[float]:
    features = data.get("features") or []
    if not features:
        return None
    props = features[0].get("properties") or {}
    dist = props.get("distance")
    if dist is None:
        return None
    value = float(dist)
    return value if value > 0 else None


def trip_km_routed(
    router: RouteProvider,
    rider_lat: float,
    rider_lon: float,
    pickup_lat: float,
    pickup_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> float:
    """Distancia total rider→pickup→dest por calle (metros Geoapify)."""
    m_pickup = router.estimate_meters((rider_lat, rider_lon), (pickup_lat, pickup_lon))
    m_delivery = router.estimate_meters((pickup_lat, pickup_lon), (dest_lat, dest_lon))
    return (m_pickup + m_delivery) / 1000.0


def _cache_key(a: LatLon, b: LatLon) -> str:
    def rnd(p: LatLon) -> str:
        return f"{round(p[0], 5)},{round(p[1], 5)}"

    ka, kb = rnd(a), rnd(b)
    return f"{ka}|{kb}" if ka <= kb else f"{kb}|{ka}"
