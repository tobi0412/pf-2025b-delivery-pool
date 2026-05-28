"""Orquestación escenario × perfiles × estrategias."""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from optimizer_bench.anomalies import anomalies_to_json, detect_anomalies
from optimizer_bench.demo_path import ensure_demo_on_path
from optimizer_bench.profiles import TuningProfile

ensure_demo_on_path()

from api_client import ApiClient  # noqa: E402
from delivery_timeline import normalize_assignments_to_spec_keys  # noqa: E402
from geoapify_routing import create_router  # noqa: E402
from metrics import StrategyResult  # noqa: E402
from scenario_builder import load_scenario  # noqa: E402
from scenario_seed import seed_scenario  # noqa: E402
from scenario_sim_run import run_simulated_backend, run_simulated_baseline  # noqa: E402
from snapshot import capture_from_seed_result  # noqa: E402

log = logging.getLogger(__name__)

PYTHON_BASELINES = ("random", "stalest", "round_robin", "nearest", "fifo_py")
BACKEND_STRATEGIES = {
    "local": ("local", "local-matching"),
    "fifo": ("fifo", "fifo"),
}


def _emit(events_path: Path, event: str, **data: Any) -> None:
    row = {"ts": datetime.now(timezone.utc).isoformat(), "event": event, **data}
    with events_path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def _write_run_artifact(
    out_dir: Path,
    profile: TuningProfile,
    strategy: str,
    payload: Dict[str, Any],
    timeline: str,
) -> None:
    run_dir = out_dir / "runs" / profile.name
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / f"{strategy}.json").write_text(
        json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (run_dir / f"{strategy}.log").write_text(timeline + "\n", encoding="utf-8")


def _strategy_result_to_dict(result: StrategyResult) -> Dict[str, Any]:
    return {
        "strategy": result.strategy,
        "assignments": result.assignments,
        "metrics": result.metrics,
        "backend_report": result.backend_report,
        "error": result.error,
    }


def execute_bench(
    api: ApiClient,
    scenario_path: Path,
    profiles: List[TuningProfile],
    out_dir: Path,
) -> int:
    out_dir.mkdir(parents=True, exist_ok=True)
    events_path = out_dir / "events.jsonl"
    scenario = load_scenario(scenario_path)
    router = create_router()

    if not profiles:
        raise ValueError("No hay perfiles de tuning; revisá --profiles (sweep o perfil suelto).")

    manifest = {
        "scenario": scenario.name,
        "scenario_path": str(scenario_path),
        "ready_mode": scenario.ready_mode,
        "ready_schedule": scenario.ready_schedule,
        "ready_gap_minutes_min": scenario.ready_gap_minutes_min,
        "ready_gap_minutes_max": scenario.ready_gap_minutes_max,
        "ready_time_scale": scenario.ready_time_scale,
        "rider_speed_kmh": scenario.rider_speed_kmh,
        "simulation": "scenario_simulator_v1",
        "profiles": [p.name for p in profiles],
        "api_base_url": api.base_url,
        "demo_stack": True,
        "supabase": False,
        "started_at": datetime.now(timezone.utc).isoformat(),
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    def emit(event: str, **data: Any) -> None:
        _emit(events_path, event, **data)

    _emit(events_path, "seed_start", scenario=scenario.name)
    seed_res = seed_scenario(api, scenario)
    snap = capture_from_seed_result(
        scenario,
        seed_res.pool_id,
        seed_res.business_ids,
        seed_res.rider_ids,
        seed_res.orders_api,
    )
    pool_id = seed_res.pool_id
    _emit(events_path, "seed_done", pool_id=pool_id, orders=len(snap.orders), pending_only=True)

    all_anomalies: List[Dict[str, Any]] = []
    summary_rows: List[Dict[str, Any]] = []

    for profile in profiles:
        log.info("Perfil %s (%d overrides)", profile.name, len(profile.overrides))
        _emit(events_path, "profile_start", profile=profile.name)

        for strategy in PYTHON_BASELINES:
            _emit(events_path, "reset_start", profile=profile.name, strategy=strategy)
            try:
                result, sim_log, snap = run_simulated_baseline(
                    api,
                    snap,
                    scenario,
                    strategy,
                    router,
                    seed=snap.seed,
                    emit=lambda ev, **kw: _emit(
                        events_path, ev, profile=profile.name, strategy=strategy, **kw
                    ),
                )
                result = normalize_assignments_to_spec_keys(snap, result)
                result.metrics["profile"] = profile.name
            except Exception as ex:
                log.exception("Error en %s/%s", profile.name, strategy)
                result = StrategyResult(strategy=strategy, error=str(ex))
                sim_log = None
            _emit(events_path, "reset_done", profile=profile.name, strategy=strategy)
            diag = api.planning_diagnostics(pool_id)
            anomalies = detect_anomalies(
                strategy,
                result.metrics,
                result.backend_report,
                expected_orders=len(snap.orders),
            )
            payload = {
                "profile": profile.name,
                "overrides": profile.overrides,
                "result": _strategy_result_to_dict(result),
                "diagnostics": diag,
                "anomalies": anomalies_to_json(anomalies),
            }
            steps = len(sim_log.steps) if sim_log else 0
            _write_run_artifact(
                out_dir,
                profile,
                strategy,
                payload,
                f"python {strategy} sim steps={steps}",
            )
            for a in anomalies_to_json(anomalies):
                all_anomalies.append({**a, "profile": profile.name, "strategy": strategy})
            summary_rows.append(_summary_row(profile.name, strategy, result, anomalies))

        for strategy, (optimizer, expected) in BACKEND_STRATEGIES.items():
            _emit(events_path, "planning_start", profile=profile.name, strategy=strategy)
            try:
                result, sim_log, snap = run_simulated_backend(
                    api,
                    pool_id,
                    snap,
                    scenario,
                    strategy,
                    optimizer,
                    expected,
                    router,
                    policy_overrides=profile.overrides or None,
                    run_id=str(uuid.uuid4()),
                    emit=lambda ev, **kw: _emit(
                        events_path, ev, profile=profile.name, strategy=strategy, **kw
                    ),
                )
                result = normalize_assignments_to_spec_keys(snap, result)
                result.metrics["profile"] = profile.name
            except Exception as ex:
                log.exception("Error en %s/%s", profile.name, strategy)
                result = StrategyResult(strategy=strategy, error=str(ex))
                sim_log = None
            diag = api.planning_diagnostics(pool_id)
            anomalies = detect_anomalies(
                strategy,
                result.metrics,
                result.backend_report,
                expected_orders=len(snap.orders),
            )
            payload = {
                "profile": profile.name,
                "overrides": profile.overrides,
                "result": _strategy_result_to_dict(result),
                "diagnostics": diag,
                "anomalies": anomalies_to_json(anomalies),
            }
            steps = len(sim_log.steps) if sim_log else 0
            _write_run_artifact(
                out_dir,
                profile,
                strategy,
                payload,
                f"backend {strategy} sim steps={steps} error={result.error}",
            )
            for a in anomalies_to_json(anomalies):
                all_anomalies.append({**a, "profile": profile.name, "strategy": strategy})
            summary_rows.append(_summary_row(profile.name, strategy, result, anomalies))
            _emit(events_path, "planning_done", profile=profile.name, strategy=strategy, error=result.error)

    (out_dir / "anomalies.json").write_text(
        json.dumps(all_anomalies, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (out_dir / "summary.json").write_text(
        json.dumps(summary_rows, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    _write_summary_csv(out_dir / "summary.csv", summary_rows)

    exit_code = 1 if any(a.get("severity") == "error" for a in all_anomalies) else 0
    manifest["finished_at"] = datetime.now(timezone.utc).isoformat()
    manifest["exit_code"] = exit_code
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return exit_code


def _summary_row(profile: str, strategy: str, result: StrategyResult, anomalies) -> Dict[str, Any]:
    m = result.metrics or {}
    return {
        "profile": profile,
        "strategy": strategy,
        "assign_count": m.get("assign_count", 0),
        "unassigned_count": m.get("unassigned_count", 0),
        "total_routed_km": m.get("total_routed_km", 0),
        "max_rider_load": m.get("max_rider_load", 0),
        "wall_elapsed_sec": (m.get("delivery_timing") or {}).get("wall_elapsed_sec"),
        "mean_ready_to_delivered_min": (m.get("delivery_timing") or {}).get(
            "mean_ready_to_delivered_min"
        ),
        "scenario_span_sim_min": (m.get("delivery_timing") or {}).get("scenario_span_sim_min"),
        "error": result.error,
        "anomaly_errors": sum(1 for a in anomalies if a.severity == "error"),
        "anomaly_warnings": sum(1 for a in anomalies if a.severity == "warn"),
    }


def _write_summary_csv(path: Path, rows: List[Dict[str, Any]]) -> None:
    if not rows:
        path.write_text("", encoding="utf-8")
        return
    keys = list(rows[0].keys())
    lines = [",".join(keys)]
    for r in rows:
        lines.append(",".join(str(r.get(k, "")) for k in keys))
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
