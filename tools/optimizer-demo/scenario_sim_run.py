"""Ejecuta escenario simulado (movimiento + READY escalonado) vía REST o baseline Python."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from time import perf_counter
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from api_client import ApiClient
from baselines.baseline_common import result_from_assignments
from metrics import StrategyResult, collect_backend_result
from planning_runner import run_planning_once
from pool_orders import list_pool_orders, pool_lookups
from scenario_builder import ScenarioDef
from scenario_delivery_timing import collect_delivery_timing
from scenario_reset import reset_from_snapshot
from scenario_simulator import SimWorld, build_sim_world, run_incremental_assign
from scenario_timeline import (
    ReadyStep,
    apply_order_bench_timestamps,
    build_ready_schedule,
    scenario_clock_from,
    timeline_duration_summary,
)
from snapshot import ScenarioSnapshot


@dataclass
class SimRunLog:
    steps: List[Dict[str, Any]] = field(default_factory=list)
    events: List[Dict[str, Any]] = field(default_factory=list)


EmitFn = Optional[Callable[..., None]]
DrainFn = Callable[[SimWorld, SimRunLog], None]


def _simulation_now_iso(clock, ready_at_minutes: float) -> str:
    return clock.simulation_instant(ready_at_minutes).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def _flush_events_to_api(
    api: ApiClient,
    world: SimWorld,
    *,
    sync_order_status: bool = True,
) -> None:
    for ev in world.drain_events():
        if ev.kind == "rider_location" and ev.rider_id is not None:
            api.patch_rider_location(int(ev.rider_id), float(ev.lat), float(ev.lon))
        elif (
            sync_order_status
            and ev.kind == "order_status"
            and ev.order_id is not None
            and ev.status
        ):
            api.patch_order_status(int(ev.order_id), ev.status)


def _sync_api_assignments(api: ApiClient, world: SimWorld, pool_id: int) -> int:
    new_count = 0
    for row in list_pool_orders(api, pool_id, status="ASSIGNED"):
        oid = int(row["id"])
        rider = row.get("rider") or {}
        rid = rider.get("id")
        if rid is None:
            continue
        spec = _spec_for_order_id(world, oid)
        if spec and world.register_assignment(spec, int(rid), order_id=oid):
            new_count += 1
    return new_count


def _spec_for_order_id(world: SimWorld, order_id: int) -> Optional[str]:
    for o in world.orders.values():
        if o.order_id == order_id:
            return o.spec_key
    return None


def _log_step(log: SimRunLog, **row: Any) -> None:
    log.steps.append(row)


def _note_recorder(recorder, kind: str, **fields: Any) -> None:
    if recorder is not None:
        recorder.note_event(kind, **fields)


def run_simulated_timeline(
    api: ApiClient,
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    router,
    *,
    on_after_ready: Optional[Callable[[ReadyStep, SimWorld, SimRunLog, str], None]] = None,
    on_drain: Optional[DrainFn] = None,
    emit: EmitFn = None,
    sleep_fn: Optional[Callable[[float], None]] = None,
    sync_order_status: bool = True,
    positions_dir: Optional[Path] = None,
    strategy: str = "sim",
) -> tuple[ScenarioSnapshot, SimWorld, SimRunLog]:
    """
    Reset limpio, avance instantáneo del mundo simulado y mark-ready por schedule.
    Con ready_advance_mode=timestamps (default) no hay sleep; se ajustan fechas y simulation_now.
    """
    log = SimRunLog()
    wall_start = perf_counter()
    _, snap = reset_from_snapshot(api, snapshot, scenario, run_timeline=False)
    world = build_sim_world(snap, scenario, router)
    clock = scenario_clock_from(scenario)
    recorder = None
    if positions_dir is not None:
        from position_recorder import PositionRecorder

        positions_dir.mkdir(parents=True, exist_ok=True)
        recorder = PositionRecorder(
            positions_dir,
            strategy=strategy,
            scenario=scenario,
            snapshot=snap,
            clock=clock,
        )
        recorder.attach(world)
    use_sleep = scenario.ready_advance_mode == "sleep"
    if sleep_fn is None:
        sleep_fn = time.sleep if use_sleep else lambda _: None

    if scenario.ready_mode == "immediate":
        steps: List[ReadyStep] = []
        for o in snap.orders:
            if o.order_id is None:
                raise RuntimeError(f"Pedido {o.spec_key} sin order_id")
            steps.append(ReadyStep(o.spec_key, int(o.order_id), 0.0, 0.0, 0.0))
    else:
        steps = build_ready_schedule(snap, scenario, clock)

    duration = timeline_duration_summary(steps, scenario)
    if emit:
        emit("sim_run_start", **duration)

    prev_at = 0.0
    for step in steps:
        if step.delay_seconds > 0:
            sleep_fn(step.delay_seconds)
        world.advance_to(step.ready_at_minutes)
        _flush_events_to_api(api, world, sync_order_status=sync_order_status)
        for r in world.riders.values():
            api.patch_rider_location(r.rider_id, r.lat, r.lon)

        spec = world.orders[step.spec_key]
        apply_order_bench_timestamps(
            api,
            step.order_id,
            clock,
            spec,
            at_ready_minutes=step.ready_at_minutes,
        )
        api.mark_ready(step.order_id)
        world.mark_ready(step.spec_key)
        sim_iso = _simulation_now_iso(clock, step.ready_at_minutes)
        _note_recorder(
            recorder,
            "order_ready",
            spec_key=step.spec_key,
            sim_min=step.ready_at_minutes,
        )
        _log_step(
            log,
            event="order_ready",
            spec_key=step.spec_key,
            order_id=step.order_id,
            sim_min=step.ready_at_minutes,
            gap_min=step.gap_minutes,
            simulation_now=sim_iso,
        )
        if emit:
            emit("order_ready", spec_key=step.spec_key, sim_min=step.ready_at_minutes)

        if on_after_ready:
            on_after_ready(step, world, log, sim_iso)

        prev_at = step.ready_at_minutes

    if on_drain is not None:
        world.advance_until_scenario_complete(on_step=lambda w: on_drain(w, log))
    else:
        world.advance_until_deliveries_complete()
    _flush_events_to_api(api, world, sync_order_status=sync_order_status)
    for r in world.riders.values():
        api.patch_rider_location(r.rider_id, r.lat, r.lon)
    log.events.append(
        {
            "wall_elapsed_sec": round(perf_counter() - wall_start, 2),
            "scenario_span_sim_min": round(world.sim_min, 2),
        }
    )
    if recorder is not None:
        recorder.close(world)
    return snap, world, log


def run_simulated_backend(
    api: ApiClient,
    pool_id: int,
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    strategy: str,
    optimizer: str,
    expected_optimizer: str,
    router,
    *,
    policy_overrides: Optional[dict] = None,
    run_id: Optional[str] = None,
    emit: EmitFn = None,
    positions_dir: Optional[Path] = None,
) -> tuple[StrategyResult, SimRunLog, ScenarioSnapshot]:
    clock = scenario_clock_from(scenario)

    def trigger_planning(world: SimWorld, sim_iso: str) -> int:
        """Como la app: un planning/run por evento (READY, GPS, entrega)."""
        run_planning_once(
            api,
            pool_id,
            optimizer=optimizer,
            policy_overrides=policy_overrides,
            run_id=run_id,
            simulation_now=sim_iso,
        )
        return _sync_api_assignments(api, world, pool_id)

    def drain(world: SimWorld, log: SimRunLog) -> None:
        sim_iso = _simulation_now_iso(clock, world.sim_min)
        _flush_events_to_api(api, world)
        n = trigger_planning(world, sim_iso)
        if n:
            rec = getattr(world, "_position_recorder", None)
            _note_recorder(
                rec,
                "planning_drain",
                new_assignments=n,
                sim_min=world.sim_min,
            )
            _log_step(log, event="planning_drain", new_assignments=n, simulation_now=sim_iso)

    def after_ready(step: ReadyStep, world: SimWorld, log: SimRunLog, sim_iso: str) -> None:
        n = trigger_planning(world, sim_iso)
        rec = getattr(world, "_position_recorder", None)
        _note_recorder(
            rec,
            "planning",
            spec_key=step.spec_key,
            new_assignments=n,
            sim_min=world.sim_min,
        )
        _log_step(
            log,
            event="planning",
            spec_key=step.spec_key,
            new_assignments=n,
            simulation_now=sim_iso,
        )

    snap, world, log = run_simulated_timeline(
        api,
        snapshot,
        scenario,
        router,
        on_after_ready=after_ready,
        on_drain=drain,
        emit=emit,
        positions_dir=positions_dir,
        strategy=strategy,
    )
    last_sim = _simulation_now_iso(clock, world.sim_min)
    run_planning_once(
        api,
        pool_id,
        optimizer=optimizer,
        policy_overrides=policy_overrides,
        run_id=run_id,
        simulation_now=last_sim,
    )
    _sync_api_assignments(api, world, pool_id)
    report = api.planning_metrics(pool_id, include_trace=True)
    riders, businesses = pool_lookups(api, pool_id)
    snap_order_ids = {int(o.order_id) for o in snap.orders if o.order_id is not None}
    orders = [
        o
        for o in list_pool_orders(api, pool_id, status="DELIVERED")
        if int(o["id"]) in snap_order_ids
    ]
    if not orders:
        orders = [
            o
            for o in list_pool_orders(api, pool_id, status="ASSIGNED")
            if int(o["id"]) in snap_order_ids
        ]
    result = collect_backend_result(
        strategy,
        expected_optimizer,
        report,
        orders,
        riders,
        businesses,
        expected_orders=len(snap.orders),
        router=router,
        snapshot=snap,
        world=world,
    )
    if run_id:
        result.metrics["run_id"] = run_id
    result.metrics["timeline"] = log.steps
    result.metrics["advance_mode"] = scenario.ready_advance_mode
    if report.get("trace"):
        result.metrics["trace"] = report["trace"]
    wall_sec = log.events[-1].get("wall_elapsed_sec", 0.0) if log.events else 0.0
    result.metrics["delivery_timing"] = collect_delivery_timing(
        world, scenario, wall_elapsed_sec=float(wall_sec)
    )
    return result, log, snap


def run_simulated_baseline(
    api: ApiClient,
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    strategy: str,
    router,
    *,
    seed: int,
    emit: EmitFn = None,
    positions_dir: Optional[Path] = None,
) -> tuple[StrategyResult, SimRunLog, ScenarioSnapshot]:
    def drain(world: SimWorld, log: SimRunLog) -> None:
        run_incremental_assign(world, strategy, seed=seed)
        _flush_events_to_api(api, world, sync_order_status=False)

    def after_ready(step: ReadyStep, world: SimWorld, log: SimRunLog, sim_iso: str) -> None:
        run_incremental_assign(world, strategy, seed=seed + hash(step.spec_key) % 10_000)
        _flush_events_to_api(api, world, sync_order_status=False)
        rec = getattr(world, "_position_recorder", None)
        _note_recorder(
            rec,
            "baseline_assign",
            spec_key=step.spec_key,
            strategy=strategy,
            sim_min=world.sim_min,
        )
        _log_step(log, event="baseline_assign", spec_key=step.spec_key, strategy=strategy, simulation_now=sim_iso)

    snap, world, log = run_simulated_timeline(
        api,
        snapshot,
        scenario,
        router,
        on_after_ready=after_ready,
        on_drain=drain,
        emit=emit,
        sync_order_status=False,
        positions_dir=positions_dir,
        strategy=strategy,
    )
    from baselines.random_assigner import RandomAssignResult

    assign_result = RandomAssignResult(
        assignments=list(world.assignments),
        unassigned=[
            k for k, o in world.orders.items() if o.status == "READY" and k not in world.assigned_keys
        ],
    )
    result = result_from_assignments(strategy, snap, assign_result, router, world=world)
    result.metrics["timeline"] = log.steps
    result.metrics["sim_span_minutes"] = world.sim_min
    result.metrics["advance_mode"] = scenario.ready_advance_mode
    wall_sec = log.events[-1].get("wall_elapsed_sec", 0.0) if log.events else 0.0
    result.metrics["delivery_timing"] = collect_delivery_timing(
        world, scenario, wall_elapsed_sec=float(wall_sec)
    )
    return result, log, snap
