"""Graba posiciones del mundo simulado en meta.json + frames.jsonl."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List

from scenario_builder import ScenarioDef
from scenario_simulator import SimRider, SimWorld
from snapshot import ScenarioSnapshot

SCHEMA_VERSION = 1


def _rider_phase(rider: SimRider) -> str:
    trip = rider.current_trip
    if trip is None or trip.phase.value == "done":
        return "idle"
    return trip.phase.value


def _serialize_rider(rider: SimRider) -> Dict[str, Any]:
    lat, lon = rider.position()
    trip = rider.current_trip
    row: Dict[str, Any] = {
        "rider_id": rider.rider_id,
        "spec_key": rider.spec_key,
        "lat": lat,
        "lon": lon,
        "active_load": rider.active_load(),
        "phase": _rider_phase(rider),
    }
    if trip is not None and trip.phase.value != "done":
        row["trip_spec_key"] = trip.spec_key
    return row


def _order_visible(order, sim_min: float) -> bool:
    if order.ready_at_sim_min is not None:
        return sim_min + 1e-9 >= float(order.ready_at_sim_min)
    return order.status != "PENDING"


def _serialize_order(order, sim_min: float) -> Dict[str, Any]:
    return {
        "spec_key": order.spec_key,
        "status": order.status,
        "assigned_rider_id": order.assigned_rider_id,
        "pickup_lat": order.pickup_lat,
        "pickup_lon": order.pickup_lon,
        "dest_lat": order.dest_lat,
        "dest_lon": order.dest_lon,
        "visible": _order_visible(order, sim_min),
    }


def _compute_bounds(world: SimWorld, snapshot: ScenarioSnapshot) -> Dict[str, float]:
    lats = [snapshot.pool_center_lat]
    lons = [snapshot.pool_center_lon]
    for rider in world.riders.values():
        lat, lon = rider.position()
        lats.append(lat)
        lons.append(lon)
    for order in world.orders.values():
        lats.extend([order.pickup_lat, order.dest_lat])
        lons.extend([order.pickup_lon, order.dest_lon])
    return {
        "min_lat": min(lats),
        "max_lat": max(lats),
        "min_lon": min(lons),
        "max_lon": max(lons),
    }


class PositionRecorder:
    def __init__(
        self,
        out_dir: Path,
        *,
        strategy: str,
        scenario: ScenarioDef,
        snapshot: ScenarioSnapshot,
        clock,
    ) -> None:
        self._out_dir = out_dir
        self._out_dir.mkdir(parents=True, exist_ok=True)
        self._frames_path = out_dir / "frames.jsonl"
        self._strategy = strategy
        self._scenario = scenario
        self._snapshot = snapshot
        self._clock = clock
        self._interval = float(scenario.position_sample_interval_sim_min)
        if self._interval <= 0:
            raise ValueError("position_sample_interval_sim_min must be > 0")
        self._next_sample_at = self._interval
        self._pending_events: List[Dict[str, Any]] = []
        self._frame_count = 0
        self._last_written_sim_min: float | None = None
        self._fh = self._frames_path.open("w", encoding="utf-8")

    def attach(self, world: SimWorld) -> None:
        world._position_recorder = self  # noqa: SLF001

    def note_event(self, kind: str, **fields: Any) -> None:
        self._pending_events.append({"kind": kind, **fields})

    def on_tick(self, world: SimWorld) -> None:
        while world.sim_min + 1e-9 >= self._next_sample_at:
            self._write_frame(world)
            self._next_sample_at += self._interval

    def close(self, world: SimWorld) -> None:
        if self._last_written_sim_min is None or world.sim_min > self._last_written_sim_min + 1e-6:
            self._write_frame(world)
        self._fh.close()
        meta = self._build_meta(world)
        (self._out_dir / "meta.json").write_text(
            json.dumps(meta, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

    def _write_frame(self, world: SimWorld) -> None:
        sim_min = world.sim_min
        instant = self._clock.simulation_instant(sim_min).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        events = list(self._pending_events)
        self._pending_events.clear()
        row = {
            "sim_min": round(sim_min, 4),
            "sim_instant_iso": instant,
            "riders": [_serialize_rider(r) for r in world.riders.values()],
            "orders": [_serialize_order(o, sim_min) for o in world.orders.values()],
            "events": events,
        }
        self._fh.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._frame_count += 1
        self._last_written_sim_min = sim_min

    def _build_meta(self, world: SimWorld) -> Dict[str, Any]:
        bounds = _compute_bounds(world, self._snapshot)
        return {
            "schema_version": SCHEMA_VERSION,
            "strategy": self._strategy,
            "scenario": self._scenario.name,
            "snapshot_id": self._snapshot.snapshot_id,
            "pool_id": self._snapshot.pool_id,
            "seed": self._snapshot.seed,
            "position_sample_interval_sim_min": self._interval,
            "sim_span_min": round(world.sim_min, 4),
            "frame_count": self._frame_count,
            "pool_center": {
                "lat": self._snapshot.pool_center_lat,
                "lon": self._snapshot.pool_center_lon,
            },
            "bounds": bounds,
            "rider_speed_kmh": self._scenario.rider_speed_kmh,
            "ready_mode": self._scenario.ready_mode,
            "frames_file": "frames.jsonl",
        }
