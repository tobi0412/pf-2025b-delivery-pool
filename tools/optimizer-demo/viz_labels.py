"""Nombres y descripciones legibles para las estrategias de la demo."""

from __future__ import annotations

STRATEGY_LABELS = {
    "local": {
        "titulo": "Optimizador propio (matching local)",
        "corto": "Propio",
        "descripcion": (
            "Algoritmo del proyecto: emparejamiento por costo mínimo (rutas Geoapify + reglas de negocio). "
            "Es el optimizador que queremos evaluar."
        ),
        "backend_id": "local-matching",
    },
    "fifo": {
        "titulo": "Baseline cola (backend)",
        "corto": "Cola",
        "descripcion": (
            "Asigna por antigüedad al rider con menor carga. No optimiza distancia ni rutas; "
            "sirve de referencia frente al optimizador propio."
        ),
        "backend_id": "fifo",
    },
    "random": {
        "titulo": "Baseline aleatorio (Python)",
        "corto": "Random",
        "descripcion": (
            "Asignación aleatoria respetando cupo, geocerca y efectivo. "
            "Referencia mínima sin inteligencia de ruteo."
        ),
        "backend_id": None,
    },
}


def strategy_heading(key: str) -> str:
    info = STRATEGY_LABELS.get(key, {})
    return info.get("titulo", key)


def strategy_caption(key: str) -> str:
    info = STRATEGY_LABELS.get(key, {})
    return info.get("descripcion", "")
