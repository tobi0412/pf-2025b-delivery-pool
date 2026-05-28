#!/usr/bin/env python3
"""Smoke test: recorre el mismo flujo que seed_scenario contra API_BASE_URL."""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from api_client import ApiClient
from scenario_builder import load_preset
from scenario_reset import reset_from_snapshot
from scenario_seed import seed_scenario
from snapshot import capture_from_seed_result
from metrics import compute_random_from_snapshot


def main() -> int:
    base = os.getenv("API_BASE_URL", "http://localhost:8080")
    client = ApiClient(base)
    errors: list[str] = []

    def check(name: str, fn):
        try:
            fn()
            print(f"OK  {name}")
        except Exception as e:
            print(f"FAIL {name}: {e}")
            errors.append(name)

    check("health", lambda: client.get("/health").raise_for_status())
    check("list pools", lambda: client.list_pools())
    check("list businesses", lambda: client.list_businesses())

    scenario = load_preset("caba-small")
    snap_holder: dict = {}

    def do_seed():
        res = seed_scenario(client, scenario)
        snap = capture_from_seed_result(
            scenario, res.pool_id, res.business_ids, res.rider_ids, res.orders_api
        )
        snap_holder["snap"] = snap
        snap_holder["pool_id"] = res.pool_id
        diag = client.planning_diagnostics(res.pool_id)
        if int(diag.get("ready_orders", 0)) != 0:
            raise RuntimeError(
                f"Tras seed se esperaban 0 READY (solo PENDING); got {diag.get('ready_orders')}"
            )
        if int(diag.get("riders_plannable", 0)) < 1:
            raise RuntimeError(f"riders_plannable={diag.get('riders_plannable')} hints={diag.get('hints')}")

    check("full seed (caba-small)", do_seed)

    if "snap" in snap_holder:
        pid = snap_holder["pool_id"]
        check("planning diagnostics", lambda: client.planning_diagnostics(pid))
        check("map-context", lambda: client.map_context(pid))
        check("list orders", lambda: client.list_orders())
        check("riders on-shift", lambda: client.riders_on_shift())

        def do_planning():
            client.planning_run(pid)
            m = client.planning_metrics(pid)
            assert m.get("optimizer_used") in ("local-matching", "fifo", "local"), m

        check("planning run + metrics", do_planning)

        def do_random():
            compute_random_from_snapshot(snap_holder["snap"])

        check("random baseline", do_random)

        def do_reset():
            _, snap_holder["snap"] = reset_from_snapshot(client, snap_holder["snap"], scenario)
            d = client.planning_diagnostics(pid)
            ready = int(d.get("ready_orders", 0))
            if ready > len(scenario.orders):
                raise RuntimeError(f"post-reset ready={ready}")

        check("reset + recreate orders", do_reset)

    client.close()
    if errors:
        print(f"\n{len(errors)} fallo(s): {', '.join(errors)}")
        return 1
    print("\nTodos los checks pasaron.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
