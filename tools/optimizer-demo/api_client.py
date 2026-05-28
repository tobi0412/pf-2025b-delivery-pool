"""Cliente HTTP para el backend DeliveryPool (REST only)."""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional

import httpx


def _http_error(response: httpx.Response) -> str:
    try:
        detail = response.json()
    except Exception:
        detail = response.text[:800]
    return f"{response.status_code} {response.request.method} {response.request.url} → {detail}"


class ApiClient:
    def __init__(self, base_url: Optional[str] = None, timeout: float = 60.0):
        self.base_url = (base_url or os.getenv("API_BASE_URL", "http://localhost:8080")).rstrip("/")
        self._client = httpx.Client(base_url=self.base_url, timeout=timeout)

    def close(self) -> None:
        self._client.close()

    def get(self, path: str, **params: Any) -> httpx.Response:
        return self._client.get(path, params=params or None)

    def post(self, path: str, json: Any = None) -> httpx.Response:
        return self._client.post(path, json=json)

    def patch(self, path: str, json: Any = None) -> httpx.Response:
        return self._client.patch(path, json=json)

    def get_json(self, path: str, **params: Any) -> Any:
        r = self.get(path, **params)
        if r.is_error:
            raise RuntimeError(_http_error(r))
        return r.json()

    def post_json(self, path: str, json: Any = None) -> Any:
        r = self.post(path, json=json)
        if r.is_error:
            raise RuntimeError(_http_error(r))
        if r.status_code == 204 or not r.content:
            return None
        return r.json()

    def patch_json(self, path: str, json: Any = None) -> Any:
        r = self.patch(path, json=json)
        if r.is_error:
            raise RuntimeError(_http_error(r))
        return r.json()

    # --- Planning ---

    def planning_run(
        self,
        pool_id: int,
        optimizer: Optional[str] = None,
        *,
        policy_overrides: Optional[Dict[str, Any]] = None,
        run_id: Optional[str] = None,
        simulation_now: Optional[str] = None,
    ) -> None:
        headers: Dict[str, str] = {}
        if run_id:
            headers["X-Planning-Run-Id"] = run_id
        body: Optional[Dict[str, Any]] = None
        if policy_overrides is not None or run_id is not None or simulation_now is not None:
            body = {}
            if optimizer:
                body["optimizer"] = optimizer
            if policy_overrides:
                body["policy_overrides"] = policy_overrides
            if run_id:
                body["run_id"] = run_id
            if simulation_now:
                body["simulation_now"] = simulation_now
        if body is not None:
            r = self._client.post(
                f"/api/pools/{pool_id}/planning/run",
                json=body,
                headers=headers or None,
            )
        else:
            params = {"optimizer": optimizer} if optimizer else None
            r = self._client.post(
                f"/api/pools/{pool_id}/planning/run",
                params=params,
                headers=headers or None,
            )
        r.raise_for_status()

    def planning_metrics(
        self, pool_id: int, *, include_trace: bool = False
    ) -> Dict[str, Any]:
        r = self.get(
            f"/api/pools/{pool_id}/planning/metrics",
            include_trace="true" if include_trace else "false",
        )
        if r.status_code == 404:
            raise RuntimeError("No hay métricas de planificación (404). ¿Corriste planning/run?")
        r.raise_for_status()
        return r.json()

    def planning_diagnostics(self, pool_id: int) -> Dict[str, Any]:
        return self.get_json(f"/api/pools/{pool_id}/planning/diagnostics")

    def purge_bench_completed_orders(self, pool_id: int) -> Dict[str, Any]:
        """Elimina pedidos DELIVERED/CANCELLED del pool (solo APP_PLANNING_BENCH_MODE)."""
        return self.post_json(f"/api/pools/{pool_id}/bench/purge-completed-orders")

    # --- Pool / orders / riders ---

    def get_pool(self, pool_id: int) -> Dict[str, Any]:
        return self.get_json(f"/api/pools/{pool_id}")

    def list_pools(self) -> List[Dict[str, Any]]:
        return self.get_json("/api/pools")

    def create_pool(self, body: Dict[str, Any]) -> Dict[str, Any]:
        return self.post_json("/api/pools", json=body)

    def list_businesses(self) -> List[Dict[str, Any]]:
        return self.get_json("/api/businesses")

    def create_business(self, body: Dict[str, Any]) -> None:
        r = self.post("/api/businesses", json=body)
        r.raise_for_status()

    def add_business_to_pool(self, pool_id: int, business_id: int) -> None:
        r = self.post(f"/api/pools/{pool_id}/businesses/{business_id}")
        r.raise_for_status()

    def create_rider(self, body: Dict[str, Any]) -> Dict[str, Any]:
        return self.post_json("/api/riders", json=body)

    def add_rider_to_pool(self, pool_id: int, rider_id: int) -> None:
        r = self.post(f"/api/pools/{pool_id}/riders/{rider_id}")
        r.raise_for_status()

    def patch_rider_location(self, rider_id: int, lat: float, lon: float) -> Dict[str, Any]:
        return self.patch_json(
            f"/api/riders/{rider_id}/location",
            json={"latitude": lat, "longitude": lon},
        )

    def list_orders(self, **params: Any) -> List[Dict[str, Any]]:
        return self.get_json("/api/orders", **params)

    def create_order(self, body: Dict[str, Any]) -> Dict[str, Any]:
        return self.post_json("/api/orders", json=body)

    def mark_ready(self, order_id: int) -> Dict[str, Any]:
        return self.post_json(f"/api/orders/{order_id}/mark-ready")

    def patch_order_status(self, order_id: int, status: str) -> Dict[str, Any]:
        return self.patch_json(f"/api/orders/{order_id}/status", json={"status": status})

    def patch_order_simulation_timestamps(
        self,
        order_id: int,
        *,
        creation_date=None,
        estimated_ready_time=None,
    ) -> Dict[str, Any]:
        body: Dict[str, Any] = {}
        if creation_date is not None:
            body["creationDate"] = (
                creation_date.strftime("%Y-%m-%dT%H:%M:%S.000Z")
                if hasattr(creation_date, "strftime")
                else creation_date
            )
        if estimated_ready_time is not None:
            body["estimatedReadyTime"] = (
                estimated_ready_time.strftime("%Y-%m-%dT%H:%M:%S.000Z")
                if hasattr(estimated_ready_time, "strftime")
                else estimated_ready_time
            )
        return self.patch_json(f"/api/orders/{order_id}/simulation-timestamps", json=body)

    def riders_on_shift(self) -> List[Dict[str, Any]]:
        return self.get_json("/api/riders/on-shift")

    def map_context(self, pool_id: int) -> Dict[str, Any]:
        return self.get_json(f"/api/pools/{pool_id}/map-context")

    def create_shift_slot(self, pool_id: int, body: Dict[str, Any]) -> Dict[str, Any]:
        return self.post_json(f"/api/pools/{pool_id}/shift-slots", json=body)

    def create_shift_reservation(self, pool_id: int, body: Dict[str, Any]) -> Dict[str, Any]:
        return self.post_json(f"/api/pools/{pool_id}/shift-reservations", json=body)

    def check_in_reservation(self, reservation_id: int) -> Dict[str, Any]:
        return self.post_json(f"/api/shift-reservations/{reservation_id}/check-in")
