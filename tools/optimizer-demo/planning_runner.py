"""Disparo de planificación alineado a la app (una corrida por evento)."""

from __future__ import annotations

import time
from typing import Optional

from api_client import ApiClient


def run_planning_once(
    api: ApiClient,
    pool_id: int,
    optimizer: Optional[str] = None,
    *,
    policy_overrides: Optional[dict] = None,
    run_id: Optional[str] = None,
    simulation_now: Optional[str] = None,
) -> None:
    """
    Una pasada de POST /planning/run (como auto-assign al marcar READY, GPS o entrega en la app).
    En bench se pasa simulation_now; el resto del flujo es el mismo endpoint.
    """
    api.planning_run(
        pool_id,
        optimizer=optimizer,
        policy_overrides=policy_overrides,
        run_id=run_id,
        simulation_now=simulation_now,
    )


def run_planning_until_stable(
    api: ApiClient,
    pool_id: int,
    optimizer: Optional[str] = None,
    *,
    policy_overrides: Optional[dict] = None,
    run_id: Optional[str] = None,
    simulation_now: Optional[str] = None,
    max_rounds: int = 8,
    pause_s: float = 0.25,
    include_trace: bool = False,
) -> dict:
    """
    Varias pasadas de planning/run (como pulsar el botón varias veces en la UI).
    Para si no quedan READY o si una pasada no reduce la cola (cupo por rider, efectivo, etc.).
    """
    last_ready: Optional[int] = None
    rounds = 0
    for _ in range(max_rounds):
        diag = api.planning_diagnostics(pool_id)
        ready = int(diag.get("ready_orders", 0))
        if ready == 0:
            break
        if last_ready is not None and ready >= last_ready:
            break
        run_planning_once(
            api,
            pool_id,
            optimizer=optimizer,
            policy_overrides=policy_overrides,
            run_id=run_id,
            simulation_now=simulation_now,
        )
        rounds += 1
        time.sleep(pause_s)
        last_ready = ready

    return api.planning_metrics(pool_id, include_trace=include_trace)
