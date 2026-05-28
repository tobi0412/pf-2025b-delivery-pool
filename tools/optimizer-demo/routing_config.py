"""Configuración obligatoria de Geoapify para el demo (modo estricto)."""

from __future__ import annotations

import os


class GeoapifyConfigError(RuntimeError):
    """Falta configuración o credencial inválida para el demo."""


def geoapify_api_key() -> str:
    """Lee GEOAPIFY_API_KEY; acepta NEXT_PUBLIC_GEOAPIFY_API_KEY como alias."""
    key = (os.getenv("GEOAPIFY_API_KEY") or os.getenv("NEXT_PUBLIC_GEOAPIFY_API_KEY") or "").strip()
    return key


def require_geoapify_api_key() -> str:
    key = geoapify_api_key()
    if not key:
        raise GeoapifyConfigError(
            "GEOAPIFY_API_KEY es obligatoria para el demo (modo estricto, sin fallback). "
            "Definila en tools/optimizer-demo/.env o en el .env raíz del repo."
        )
    return key
