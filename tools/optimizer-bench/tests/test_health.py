import pytest

from optimizer_bench.health import require_backend_reachable


def test_unreachable_backend_exits(monkeypatch):
    import optimizer_bench.health as health_mod

    monkeypatch.setattr(health_mod, "api_base_url", lambda: "http://127.0.0.1:1")
    with pytest.raises(SystemExit) as exc:
        require_backend_reachable(timeout=0.5)
    assert "connection refused" in str(exc.value).lower() or "No hay backend" in str(exc.value)
