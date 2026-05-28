"""Pedidos y asignaciones acotados al pool de la demo."""

from __future__ import annotations

from typing import Dict, List, Optional, Set

from api_client import ApiClient


def pool_business_ids(api: ApiClient, pool_id: int) -> Set[int]:
    return {int(b["id"]) for b in api.list_businesses() if b.get("pool_id") == pool_id}


def list_pool_orders(
    api: ApiClient,
    pool_id: int,
    *,
    status: Optional[str] = None,
) -> List[dict]:
    biz_ids = pool_business_ids(api, pool_id)
    rows: List[dict] = []
    for o in api.list_orders():
        biz = o.get("business") or {}
        bid = biz.get("id")
        if bid is None or int(bid) not in biz_ids:
            continue
        if status and (o.get("status") or "").upper() != status.upper():
            continue
        rows.append(o)
    return rows


def pool_lookups(api: ApiClient, pool_id: int) -> tuple[Dict[int, dict], Dict[int, dict]]:
    riders = {int(r["id"]): r for r in api.get_json("/api/riders") if r.get("pool_id") == pool_id}
    businesses = {int(b["id"]): b for b in api.list_businesses() if b.get("pool_id") == pool_id}
    return riders, businesses
