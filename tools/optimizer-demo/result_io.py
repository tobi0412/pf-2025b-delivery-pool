"""Serialización de resultados de corrida demo."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

from metrics import StrategyResult
from snapshot import ScenarioSnapshot


def strategy_result_to_dict(result: StrategyResult) -> Dict[str, Any]:
    return {
        "strategy": result.strategy,
        "assignments": result.assignments,
        "metrics": result.metrics,
        "backend_report": result.backend_report,
        "error": result.error,
    }


def write_result_json(path: Path, result: StrategyResult) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(strategy_result_to_dict(result), indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def write_manifest(path: Path, manifest: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")


def write_summary_json(path: Path, rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding="utf-8")


def write_snapshot_json(path: Path, snapshot: ScenarioSnapshot) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(snapshot.to_dict(), indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def load_snapshot_json(path: Path) -> ScenarioSnapshot:
    data = json.loads(path.read_text(encoding="utf-8"))
    return ScenarioSnapshot.from_dict(data)


def load_result_json(path: Path) -> StrategyResult:
    data = json.loads(path.read_text(encoding="utf-8"))
    return StrategyResult(
        strategy=data["strategy"],
        assignments=data.get("assignments") or [],
        metrics=data.get("metrics") or {},
        backend_report=data.get("backend_report"),
        error=data.get("error"),
    )


def load_manifest(path: Path) -> Dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


@dataclass
class RunBundle:
    run_dir: Path
    manifest: Dict[str, Any]
    snapshot: ScenarioSnapshot
    results: Dict[str, StrategyResult]
    summary: List[Dict[str, Any]]


def load_run_bundle(run_dir: Path) -> RunBundle:
    run_dir = Path(run_dir)
    manifest_path = run_dir / "manifest.json"
    snapshot_path = run_dir / "snapshot.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Falta {manifest_path}")
    if not snapshot_path.is_file():
        raise FileNotFoundError(f"Falta {snapshot_path} — corrida anterior a la UI")
    manifest = load_manifest(manifest_path)
    snapshot = load_snapshot_json(snapshot_path)
    results: Dict[str, StrategyResult] = {}
    for strategy in ("local", "fifo", "random"):
        result_path = run_dir / strategy / "result.json"
        if result_path.is_file():
            results[strategy] = load_result_json(result_path)
    summary_path = run_dir / "summary.json"
    summary: List[Dict[str, Any]] = []
    if summary_path.is_file():
        summary = json.loads(summary_path.read_text(encoding="utf-8"))
    return RunBundle(
        run_dir=run_dir,
        manifest=manifest,
        snapshot=snapshot,
        results=results,
        summary=summary,
    )


def list_run_dirs(out_root: Path) -> List[Path]:
    out_root = Path(out_root)
    if not out_root.is_dir():
        return []
    runs = [
        p
        for p in out_root.iterdir()
        if p.is_dir() and (p / "manifest.json").is_file()
    ]
    return sorted(runs, key=lambda p: p.stat().st_mtime, reverse=True)


def summary_row(strategy: str, result: StrategyResult) -> Dict[str, Any]:
    m = result.metrics or {}
    timing = m.get("delivery_timing") or {}
    return {
        "strategy": strategy,
        "assign_count": m.get("assign_count", 0),
        "unassigned_count": m.get("unassigned_count", 0),
        "total_routed_km": m.get("total_routed_km", 0),
        "max_rider_load": m.get("max_rider_load", 0),
        "wall_elapsed_sec": timing.get("wall_elapsed_sec"),
        "scenario_span_sim_min": timing.get("scenario_span_sim_min") or m.get("sim_span_minutes"),
        "error": result.error,
    }
