"""Carga variables desde tools/optimizer-bench/.env."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BENCH_ROOT = Path(__file__).resolve().parents[1]
_ENV_FILE = BENCH_ROOT / ".env"
_LOADED = False


def load_bench_env() -> Path | None:
    """Carga .env del bench (no pisa variables ya definidas en el shell)."""
    global _LOADED
    if _LOADED:
        return _ENV_FILE if _ENV_FILE.is_file() else None
    _LOADED = True
    if _ENV_FILE.is_file():
        load_dotenv(_ENV_FILE, override=False)
    return _ENV_FILE if _ENV_FILE.is_file() else None


def api_base_url() -> str:
    load_bench_env()
    return (os.getenv("API_BASE_URL") or "http://localhost:8080").strip()


def require_geoapify_api_key() -> str:
    load_bench_env()
    key = (
        os.getenv("GEOAPIFY_API_KEY") or os.getenv("NEXT_PUBLIC_GEOAPIFY_API_KEY") or ""
    ).strip()
    if not key or key == "tu_clave_geoapify":
        raise SystemExit(
            f"GEOAPIFY_API_KEY no definida en {_ENV_FILE}. "
            "Copiá .env.example a .env y configurá tu clave."
        )
    return key
