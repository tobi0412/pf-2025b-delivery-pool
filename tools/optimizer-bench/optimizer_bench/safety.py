"""Guards: sin Supabase, sin hosts de producción."""

from __future__ import annotations

import os
from urllib.parse import urlparse

BLOCKED_HOST_FRAGMENTS = (
    "supabase.co",
    "supabase.in",
    "amazonaws.com/rds",
    "prod.",
    "production.",
)

ALLOWED_HOSTS = frozenset(
    {
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "backend",
        "postgres",
        "deliverypool_demo_backend",
    }
)


def validate_api_base_url(base_url: str) -> None:
    if not base_url or not base_url.strip():
        raise SystemExit("API_BASE_URL no definida")

    parsed = urlparse(base_url.strip())
    host = (parsed.hostname or "").lower()
    if not host:
        raise SystemExit(f"API_BASE_URL inválida: {base_url}")

    for frag in BLOCKED_HOST_FRAGMENTS:
        if frag in host:
            raise SystemExit(
                f"API_BASE_URL bloqueada ({frag}): el bench no usa Supabase ni producción."
            )

    allow_remote = os.getenv("BENCH_ALLOW_REMOTE", "0").strip() in ("1", "true", "yes")
    if not allow_remote and host not in ALLOWED_HOSTS:
        raise SystemExit(
            f"API_BASE_URL host no permitido: {host}. "
            "Usá localhost:8080 con docker-compose.demo.yml o exportá BENCH_ALLOW_REMOTE=1."
        )


def assert_no_supabase_env() -> None:
    for key in os.environ:
        upper = key.upper()
        if "SUPABASE" in upper:
            raise SystemExit(
                f"Variable de entorno {key} detectada; el bench no debe usar Supabase."
            )
