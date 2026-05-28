"""Detección de anomalías post-corrida."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class Anomaly:
    id: str
    severity: str
    message: str
    context: Dict[str, Any] = field(default_factory=dict)


def detect_anomalies(
    strategy: str,
    metrics: Dict[str, Any],
    backend_report: Optional[Dict[str, Any]],
    *,
    expected_orders: int,
    proposal_gap_threshold: int = 1,
    baseline_reject_threshold: int = 20,
) -> List[Anomaly]:
    out: List[Anomaly] = []
    assign_count = int(metrics.get("assign_count", 0))
    unassigned = int(metrics.get("unassigned_count", 0))

    if expected_orders > 0 and assign_count == 0 and strategy in ("local", "fifo"):
        ready = 0
        if backend_report:
            ready = int(backend_report.get("ready_total_in_pool", 0))
        if ready > 0 or strategy == "local":
            out.append(
                Anomaly(
                    "no_assignments",
                    "error",
                    f"{strategy}: ninguna asignación con pedidos en escenario",
                    {"expected_orders": expected_orders, "ready_total": ready},
                )
            )

    if expected_orders > 0 and assign_count + unassigned < expected_orders:
        out.append(
            Anomaly(
                "coverage_gap",
                "error",
                f"cobertura incompleta: asignados={assign_count} sin_asignar={unassigned} esperados={expected_orders}",
            )
        )

    if backend_report:
        persisted = int(backend_report.get("assign_persisted", 0))
        after_val = int(backend_report.get("proposals_after_validation", 0))
        gap = after_val - persisted
        if gap > proposal_gap_threshold:
            out.append(
                Anomaly(
                    "proposal_gap",
                    "warn",
                    f"propuestas validadas ({after_val}) >> persistidas ({persisted})",
                    {"gap": gap},
                )
            )
        failed = int(backend_report.get("assign_failed", 0))
        reasons = backend_report.get("assign_failure_reasons") or {}
        if failed > 0 or reasons:
            out.append(
                Anomaly(
                    "assign_failures",
                    "warn",
                    f"fallos al persistir: {failed}",
                    {"reasons": reasons},
                )
            )
        matrix = backend_report.get("matrix_infeasible_reasons") or {}
        if matrix:
            out.append(
                Anomaly(
                    "matrix_infeasible",
                    "warn",
                    "pares infactibles en matriz de costos",
                    {"reasons": matrix},
                )
            )
        routing = int(backend_report.get("routing_calls_used", 0))
        max_calls = int(metrics.get("planner_max_routing_calls", 200))
        if routing >= max_calls:
            out.append(
                Anomaly(
                    "routing_budget",
                    "info",
                    f"presupuesto de routing agotado o en tope ({routing}/{max_calls})",
                )
            )
        if strategy == "local" and backend_report.get("fell_back_to_local_greedy"):
            out.append(
                Anomaly(
                    "unexpected_fallback",
                    "warn",
                    "fallback a greedy local con optimizer=local",
                )
            )

    rejects = metrics.get("reject_counts") or {}
    total_rejects = sum(int(v) for v in rejects.values())
    if total_rejects >= baseline_reject_threshold:
        out.append(
            Anomaly(
                "baseline_rejects",
                "info",
                f"muchos rechazos de elegibilidad ({total_rejects})",
                {"reject_counts": rejects},
            )
        )

    return out


def has_errors(anomalies: List[Anomaly]) -> bool:
    return any(a.severity == "error" for a in anomalies)


def anomalies_to_json(anomalies: List[Anomaly]) -> List[Dict[str, Any]]:
    return [asdict(a) for a in anomalies]
