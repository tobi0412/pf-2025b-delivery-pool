import pytest

from geoapify_routing import GeoapifyRouter, GeoapifyRoutingError, parse_geoapify_route
from routing_config import GeoapifyConfigError, require_geoapify_api_key
from conftest import mock_geoapify_router


def test_parse_line_string():
    data = {
        "features": [
            {
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-58.38, -34.60], [-58.39, -34.61]],
                },
                "properties": {"distance": 1200},
            }
        ]
    }
    path = parse_geoapify_route(data)
    assert len(path) == 2
    assert path[0] == (-34.60, -58.38)


def test_parse_multi_line_string():
    """Geoapify suele devolver MultiLineString en rutas reales."""
    data = {
        "features": [
            {
                "geometry": {
                    "type": "MultiLineString",
                    "coordinates": [
                        [[-58.38, -34.60], [-58.381, -34.601], [-58.39, -34.61]],
                    ],
                },
                "properties": {"distance": 1200},
            }
        ]
    }
    path = parse_geoapify_route(data)
    assert len(path) == 3
    assert path[0] == (-34.60, -58.38)


def test_strict_error_on_failure():
    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0, max_retries=1)
    router._sleep = lambda _s: None

    def boom(_url: str) -> dict:
        raise RuntimeError("offline")

    router._fetch = boom
    with pytest.raises(GeoapifyRoutingError):
        router.route((-34.60, -58.38), (-34.61, -58.39))


def test_estimate_meters_uses_api_distance():
    router = mock_geoapify_router()
    meters = router.estimate_meters((-34.60, -58.38), (-34.61, -58.39))
    assert meters == 450.0


def test_require_api_key(monkeypatch):
    monkeypatch.delenv("GEOAPIFY_API_KEY", raising=False)
    monkeypatch.delenv("NEXT_PUBLIC_GEOAPIFY_API_KEY", raising=False)
    with pytest.raises(GeoapifyConfigError):
        require_geoapify_api_key()
