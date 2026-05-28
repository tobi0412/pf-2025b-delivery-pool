"""Reset REST: pool limpio, pedidos PENDING y timeline READY antes de cada corrida."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timezone

from api_client import ApiClient
from scenario_builder import ScenarioDef
from scenario_timeline import (
    apply_order_bench_timestamps,
    assert_pool_clean,
    cancel_pool_orders,
    order_create_body,
    purge_terminal_pool_orders,
    replay_ready_timeline,
    restore_riders,
    scenario_clock_from,
)
from snapshot import ScenarioSnapshot


def recreate_pending_orders(
    api: ApiClient,
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
) -> tuple[list[dict], ScenarioSnapshot]:
    """Crea pedidos PENDING (con estimatedReadyTime) y actualiza order_id en el snapshot."""
    clock = scenario_clock_from(scenario)
    created: list[dict] = []
    new_orders = []
    for spec_order in snapshot.orders:
        body = order_create_body(spec_order, spec_order.business_id, reset=True, clock=clock)
        row = api.create_order(body)
        oid = int(row["id"])
        apply_order_bench_timestamps(api, oid, clock, spec_order)
        created.append(row)
        new_orders.append(replace(spec_order, order_id=oid))

    new_snap = replace(
        snapshot,
        orders=new_orders,
        captured_at=datetime.now(timezone.utc).isoformat(),
    )
    return created, new_snap


def reset_from_snapshot(
    api: ApiClient,
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    *,
    run_timeline: bool = True,
    on_after_ready=None,
) -> tuple[list[dict], ScenarioSnapshot]:
    """
    1. Purga pedidos terminales (DELIVERED/CANCELLED previos)
    2. Cancela pedidos activos y vuelve a purgar (quedan CANCELLED)
    3. Restaura GPS de riders
    4. Recrea pedidos PENDING
    5. Verifica pool limpio (solo PENDING)
    6. Opcional: timeline mark-ready (escalonado o immediate)
    """
    purge_terminal_pool_orders(api, snapshot)
    cancel_pool_orders(api, snapshot)
    purge_terminal_pool_orders(api, snapshot)
    restore_riders(api, snapshot)
    created, new_snap = recreate_pending_orders(api, snapshot, scenario)
    assert_pool_clean(
        api,
        new_snap,
        pending=len(new_snap.orders),
        ready=0,
        assigned=0,
        in_travel=0,
    )

    if run_timeline:
        replay_ready_timeline(api, new_snap, scenario, on_after_ready=on_after_ready)
        if scenario.ready_mode == "immediate" and on_after_ready is None:
            diag = api.planning_diagnostics(new_snap.pool_id)
            ready_count = int(diag.get("ready_orders", 0))
            if ready_count < len(new_snap.orders):
                raise RuntimeError(
                    f"Tras timeline immediate hay {ready_count} READY, "
                    f"se esperaban {len(new_snap.orders)}. hints={diag.get('hints')}"
                )

    return created, new_snap
