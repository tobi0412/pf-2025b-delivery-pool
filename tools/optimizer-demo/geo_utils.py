"""Utilidades geográficas compartidas."""

from __future__ import annotations

import math
from typing import List, Tuple

LatLon = Tuple[float, float]
PATH_ANCHOR_TOLERANCE_M = 80.0


def distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def path_from(start: LatLon, end: LatLon, routed: List[LatLon]) -> List[LatLon]:
    """Ancla la polilínea en start/end para que p=0 y p=1 coincidan con los extremos."""
    if not routed:
        return [start, end]
    out = list(routed)
    if distance_meters(start[0], start[1], out[0][0], out[0][1]) > PATH_ANCHOR_TOLERANCE_M:
        out = [start] + out
    if distance_meters(end[0], end[1], out[-1][0], out[-1][1]) > PATH_ANCHOR_TOLERANCE_M:
        out = out + [end]
    return out


def trip_km(
    rider_lat: float,
    rider_lon: float,
    pickup_lat: float,
    pickup_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> float:
    m = distance_meters(rider_lat, rider_lon, pickup_lat, pickup_lon)
    m += distance_meters(pickup_lat, pickup_lon, dest_lat, dest_lon)
    return m / 1000.0
