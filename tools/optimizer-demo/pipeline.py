"""Pipeline completo: seed → local → fifo → random en una sola ejecución."""

from __future__ import annotations

from typing import Callable, Dict, Optional, Tuple

import time

from api_client import ApiClient
from geoapify_routing import RouteProvider, create_router
from metrics import StrategyResult, compute_random_from_snapshot, normalize_assignments_to_spec_keys
from scenario_builder import ScenarioDef
from scenario_seed import seed_scenario
from scenario_sim_run import run_simulated_backend
from snapshot import ScenarioSnapshot, capture_from_seed_result

ProgressFn = Optional[Callable[[str, float], None]]


def _notify(progress: ProgressFn, message: str, fraction: float) -> None:
    if progress:
        progress(message, fraction)


def _run_backend_strategy(
    api: ApiClient,
    pool_id: int,
    snap: ScenarioSnapshot,
    scenario: ScenarioDef,
    strategy: str,
    optimizer: str,
    expected_optimizer: str,
    router: RouteProvider,
) -> tuple[StrategyResult, ScenarioSnapshot]:
    result, _, snap = run_simulated_backend(
        api,
        pool_id,
        snap,
        scenario,
        strategy,
        optimizer,
        expected_optimizer,
        router,
    )
    return result, snap


def run_full_pipeline(
    api: ApiClient,
    scenario: ScenarioDef,
    random_seed: Optional[int] = None,
    progress: ProgressFn = None,
) -> Tuple[int, ScenarioSnapshot, Dict[str, StrategyResult]]:
    """
    Seed, corrida local, reset, corrida fifo, baseline random.
    Devuelve (pool_id, snapshot, results por estrategia).
    """
    results: Dict[str, StrategyResult] = {}
    router = create_router()

    _notify(progress, "Creando escenario (seed)…", 0.05)
    seed_res = seed_scenario(api, scenario)
    snap = capture_from_seed_result(
        scenario,
        seed_res.pool_id,
        seed_res.business_ids,
        seed_res.rider_ids,
        seed_res.orders_api,
    )
    pool_id = seed_res.pool_id
    time.sleep(0.3)

    _notify(progress, "Corrida local (timeline + planning)…", 0.25)
    local, snap = _run_backend_strategy(
        api, pool_id, snap, scenario, "local", "local", "local-matching", router
    )
    local = normalize_assignments_to_spec_keys(snap, local)
    results["local"] = local
    if local.error:
        return pool_id, snap, results

    _notify(progress, "Corrida fifo (simulación completa)…", 0.65)
    fifo, snap = _run_backend_strategy(
        api, pool_id, snap, scenario, "fifo", "fifo", "fifo", router
    )
    fifo = normalize_assignments_to_spec_keys(snap, fifo)
    results["fifo"] = fifo
    if fifo.error:
        return pool_id, snap, results

    _notify(progress, "Baseline random (Python)…", 0.85)
    seed = random_seed if random_seed is not None else snap.seed
    results["random"] = compute_random_from_snapshot(snap, seed=int(seed), router=router)

    _notify(progress, "Listo", 1.0)
    return pool_id, snap, results
