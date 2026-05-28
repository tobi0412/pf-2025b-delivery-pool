"""Comprueba que el backend demo responda antes de correr el bench."""

from __future__ import annotations

import httpx

from optimizer_bench.env import api_base_url


def require_backend_reachable(timeout: float = 5.0) -> None:
    base = api_base_url().rstrip("/")
    url = f"{base}/health"
    try:
        r = httpx.get(url, timeout=timeout)
        r.raise_for_status()
    except httpx.ConnectError as ex:
        raise SystemExit(
            f"No hay backend en {base} (connection refused).\n"
            "Levantá el stack demo:\n"
            "  cd api\n"
            "  export GEOAPIFY_API_KEY=tu_clave\n"
            "  docker compose -f docker-compose.demo.yml up --build\n"
            "Luego volvé a correr optimizer-bench."
        ) from ex
    except httpx.HTTPError as ex:
        raise SystemExit(f"Backend en {base} no respondió OK en GET /health: {ex}") from ex
