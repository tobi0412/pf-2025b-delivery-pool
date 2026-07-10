"""Tests de persistencia de caché de routing en disco."""

from __future__ import annotations

from pathlib import Path

from conftest import mock_geoapify_router
from geoapify_routing import GeoapifyRouter, create_router


def test_save_and_load_cache_roundtrip(tmp_path: Path) -> None:
    router = mock_geoapify_router()
    a, b = (-34.60, -58.38), (-34.61, -58.39)
    path = router.route(a, b)
    dist = router.estimate_meters(a, b)
    assert path and dist > 0

    cache_file = tmp_path / "routing-cache.json"
    router.save_cache(cache_file)
    assert cache_file.exists()

    fresh = GeoapifyRouter(api_key="test-key", min_interval_sec=0)
    fresh.load_cache(cache_file)
    assert fresh._cache  # se restauró
    assert fresh._distance_cache


def test_loaded_cache_is_a_hit_no_network(tmp_path: Path) -> None:
    router = mock_geoapify_router()
    a, b = (-34.60, -58.38), (-34.61, -58.39)
    router.route(a, b)
    router.estimate_meters(a, b)

    cache_file = tmp_path / "routing-cache.json"
    router.save_cache(cache_file)

    fresh = GeoapifyRouter(api_key="test-key", min_interval_sec=0)
    fresh.load_cache(cache_file)

    def boom(_url: str) -> dict:
        raise AssertionError("no debe llamar a la red en cache hit")

    fresh._fetch = boom
    assert fresh.route(a, b)
    assert fresh.estimate_meters(a, b) > 0


def test_straight_fallback_when_unroutable() -> None:
    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0, max_retries=1, allow_straight_fallback=True)
    router._sleep = lambda _s: None
    router._fetch = lambda _url: {"features": []}  # Geoapify nunca rutea (p. ej. punto en agua)
    a, b = (-34.60, -58.44), (-34.61, -58.45)
    path = router.route(a, b)
    assert path == [a, b]
    assert router.estimate_meters(a, b) > 0
    assert router.warnings()


def test_no_fallback_by_default_raises() -> None:
    import pytest

    from geoapify_routing import GeoapifyRoutingError

    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0, max_retries=1)
    router._sleep = lambda _s: None
    router._fetch = lambda _url: {"features": []}
    with pytest.raises(GeoapifyRoutingError):
        router.route((-34.60, -58.44), (-34.61, -58.45))


def test_load_missing_cache_file_is_noop(tmp_path: Path) -> None:
    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0)
    router.load_cache(tmp_path / "does-not-exist.json")
    assert router._cache == {}
    assert router._distance_cache == {}


def test_retry_on_empty_features_then_success() -> None:
    """Geoapify a veces devuelve features vacío por rate-limit; el router reintenta."""
    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0, max_retries=3)
    router._sleep = lambda _s: None  # sin dormir en el test
    calls = {"n": 0}

    def flaky(_url: str) -> dict:
        calls["n"] += 1
        if calls["n"] < 3:
            return {"features": []}  # respuesta de rate-limit
        return {
            "features": [
                {
                    "geometry": {"type": "LineString", "coordinates": [[-58.38, -34.60], [-58.39, -34.61]]},
                    "properties": {"distance": 1200.0},
                }
            ]
        }

    router._fetch = flaky
    path = router.route((-34.60, -58.38), (-34.61, -58.39))
    assert path and calls["n"] == 3


def test_retry_exhausted_raises() -> None:
    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0, max_retries=2)
    router._sleep = lambda _s: None
    router._fetch = lambda _url: {"features": []}
    import pytest

    from geoapify_routing import GeoapifyRoutingError

    with pytest.raises(GeoapifyRoutingError):
        router.route((-34.60, -58.38), (-34.61, -58.39))


def test_create_router_with_cache_path(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("GEOAPIFY_API_KEY", "test-key")
    seed = mock_geoapify_router()
    a, b = (-34.60, -58.38), (-34.61, -58.39)
    seed.route(a, b)
    seed.estimate_meters(a, b)
    cache_file = tmp_path / "routing-cache.json"
    seed.save_cache(cache_file)

    router = create_router(cache_path=cache_file)
    assert router._cache
