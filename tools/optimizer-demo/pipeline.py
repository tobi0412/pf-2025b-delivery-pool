"""Pipeline demo: seed → local → fifo → random con artefactos en disco."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Dict, Optional, Tuple

from api_client import ApiClient
from geoapify_routing import RouteProvider, create_router
from metrics import StrategyResult, normalize_assignments_to_spec_keys
from result_io import (
    summary_row,
    write_manifest,
    write_result_json,
    write_snapshot_json,
    write_summary_json,
)
from scenario_builder import ScenarioDef
from scenario_seed import seed_scenario
from scenario_sim_run import run_simulated_backend, run_simulated_baseline
from snapshot import ScenarioSnapshot, capture_from_seed_result

ProgressFn = Optional[Callable[[str, float], None]]


def _notify(progress: ProgressFn, message: str, fraction: float) -> None:
    if progress:
        progress(message, fraction)


def _run_dir_name(scenario: ScenarioDef) -> str:
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    return f"{ts}-{scenario.name}"


def run_demo_pipeline(
    api: ApiClient,
    scenario: ScenarioDef,
    out_root: Path,
    *,
    random_seed: Optional[int] = None,
    progress: ProgressFn = None,
) -> Tuple[Path, int]:
    """
    Seed + local + fifo + random (sim completa). Escribe runs/<ts-scenario>/{strategy}/.
    Devuelve (run_dir, exit_code).
    """
    run_dir = out_root / _run_dir_name(scenario)
    run_dir.mkdir(parents=True, exist_ok=True)
    router = create_router()
    results: Dict[str, StrategyResult] = {}
    exit_code = 0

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

    manifest = {
        "scenario": scenario.name,
        "pool_id": pool_id,
        "seed": snap.seed,
        "strategies": ["local", "fifo", "random"],
        "started_at": datetime.now(timezone.utc).isoformat(),
    }
    write_manifest(run_dir / "manifest.json", manifest)
    write_snapshot_json(run_dir / "snapshot.json", snap)

    backend_runs = (
        ("local", "local", "local-matching"),
        ("fifo", "fifo", "fifo"),
    )
    for idx, (strategy, optimizer, expected) in enumerate(backend_runs):
        _notify(progress, f"Corrida {strategy}…", 0.2 + idx * 0.25)
        strategy_dir = run_dir / strategy
        try:
            result, _, snap = run_simulated_backend(
                api,
                pool_id,
                snap,
                scenario,
                strategy,
                optimizer,
                expected,
                router,
                positions_dir=strategy_dir,
            )
            result = normalize_assignments_to_spec_keys(snap, result)
        except Exception as ex:
            result = StrategyResult(strategy=strategy, error=str(ex))
        write_result_json(strategy_dir / "result.json", result)
        results[strategy] = result
        if result.error:
            exit_code = 1
            break

    if exit_code == 0:
        _notify(progress, "Corrida random (sim)…", 0.85)
        strategy_dir = run_dir / "random"
        seed = int(random_seed if random_seed is not None else snap.seed)
        try:
            result, _, snap = run_simulated_baseline(
                api,
                snap,
                scenario,
                "random",
                router,
                seed=seed,
                positions_dir=strategy_dir,
            )
            result = normalize_assignments_to_spec_keys(snap, result)
        except Exception as ex:
            result = StrategyResult(strategy="random", error=str(ex))
        write_result_json(strategy_dir / "result.json", result)
        results["random"] = result
        if result.error:
            exit_code = 1

    summary = [summary_row(s, results[s]) for s in ("local", "fifo", "random") if s in results]
    write_summary_json(run_dir / "summary.json", summary)
    manifest["finished_at"] = datetime.now(timezone.utc).isoformat()
    manifest["exit_code"] = exit_code
    write_manifest(run_dir / "manifest.json", manifest)
    _notify(progress, "Listo", 1.0)
    return run_dir, exit_code


def run_full_pipeline(
    api: ApiClient,
    scenario: ScenarioDef,
    random_seed: Optional[int] = None,
    progress: ProgressFn = None,
) -> Tuple[int, ScenarioSnapshot, Dict[str, StrategyResult]]:
    """Compat: corre demo sin escribir disco (solo resultados en memoria)."""
    results: Dict[str, StrategyResult] = {}
    router = create_router()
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

    for strategy, optimizer, expected in (
        ("local", "local", "local-matching"),
        ("fifo", "fifo", "fifo"),
    ):
        result, _, snap = run_simulated_backend(
            api,
            pool_id,
            snap,
            scenario,
            strategy,
            optimizer,
            expected,
            router,
        )
        results[strategy] = normalize_assignments_to_spec_keys(snap, result)
        if result.error:
            return pool_id, snap, results

    seed = int(random_seed if random_seed is not None else snap.seed)
    result, _, snap = run_simulated_baseline(
        api, snap, scenario, "random", router, seed=seed
    )
    results["random"] = normalize_assignments_to_spec_keys(snap, result)
    return pool_id, snap, results
