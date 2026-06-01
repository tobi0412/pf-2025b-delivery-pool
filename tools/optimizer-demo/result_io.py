"""Serialización de resultados de corrida demo."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List

from metrics import StrategyResult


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
