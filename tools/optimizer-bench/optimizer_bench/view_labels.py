"""Etiquetas legibles para estrategias y columnas del bench."""

from __future__ import annotations

STRATEGY_LABELS: dict[str, dict[str, str]] = {
    "local": {
        "titulo": "Optimizador propio",
        "grupo": "Backend",
        "descripcion": "Matching local con rutas Geoapify y reglas del pool.",
    },
    "fifo": {
        "titulo": "Cola FIFO (backend)",
        "grupo": "Backend",
        "descripcion": "FifoPickupDeliveryOptimizer vía planning/run (ruteo y batch del servidor).",
    },
    "fifo_py": {
        "titulo": "Cola FIFO (Python)",
        "grupo": "Baseline Python",
        "descripcion": "Pedido más antiguo primero; rider con menor carga activa (misma sim que random/nearest).",
    },
    "random": {
        "titulo": "Aleatorio",
        "grupo": "Baseline Python",
        "descripcion": "Asignación aleatoria elegible.",
    },
    "stalest": {
        "titulo": "Más antiguo primero",
        "grupo": "Baseline Python",
        "descripcion": "Prioriza pedidos con mayor espera.",
    },
    "round_robin": {
        "titulo": "Round robin",
        "grupo": "Baseline Python",
        "descripcion": "Reparte en turno entre riders.",
    },
    "nearest": {
        "titulo": "Más cercano",
        "grupo": "Baseline Python",
        "descripcion": "Rider más próximo al pickup.",
    },
}


def strategy_title(key: str) -> str:
    return STRATEGY_LABELS.get(key, {}).get("titulo", key)


def strategy_group(key: str) -> str:
    return STRATEGY_LABELS.get(key, {}).get("grupo", "Otro")


def strategy_description(key: str) -> str:
    return STRATEGY_LABELS.get(key, {}).get("descripcion", "")
