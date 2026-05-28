"""Tests del timeline READY y schedule."""

from __future__ import annotations

from datetime import datetime, timezone

from scenario_builder import OrderSpec, ScenarioDef, apply_ready_gap_schedule, load_preset
from scenario_timeline import (
    ScenarioClock,
    build_ready_schedule,
    estimated_ready_time_iso,
    timeline_duration_summary,
)
from snapshot import ScenarioSnapshot, SnapshotOrder


def test_load_preset_uses_gap_schedule():
    s = load_preset("caba-small")
    assert s.ready_schedule == "gaps"
    assert s.ready_gap_minutes_min == 5
    assert s.ready_interval_seconds == 0
    assert s.ready_time_scale == 0.1
    times = [o.ready_at_minutes for o in s.orders]
    assert times[0] == 0
    assert all(times[i] >= times[i - 1] for i in range(1, len(times)))


def test_apply_ready_gap_schedule_spacing():
    orders = [
        OrderSpec(f"o{i}", 0, -34.0, -58.0, 100.0, "CARD", 30) for i in range(4)
    ]
    scheduled = apply_ready_gap_schedule(orders, 5.0, 15.0, seed=99)
    gaps = [
        scheduled[i + 1].ready_at_minutes - scheduled[i].ready_at_minutes  # type: ignore[operator]
        for i in range(len(scheduled) - 1)
    ]
    assert all(5 <= g <= 15 for g in gaps)


def test_build_ready_schedule_scaled_delays():
    scenario = ScenarioDef(
        name="t",
        orders=[
            OrderSpec("o0", 0, -34.0, -58.0, 100.0, "CARD", 30, ready_at_minutes=0),
            OrderSpec("o1", 0, -34.0, -58.0, 100.0, "CARD", 30, ready_at_minutes=10),
            OrderSpec("o2", 0, -34.0, -58.0, 100.0, "CARD", 30, ready_at_minutes=22),
        ],
        ready_interval_seconds=0.0,
        ready_time_scale=0.1,
        ready_advance_mode="sleep",
    )
    clock = ScenarioClock(datetime.now(timezone.utc), 0.1)
    snap = ScenarioSnapshot(
        snapshot_id="x",
        scenario_name="t",
        pool_id=1,
        pool_center_lat=0,
        pool_center_lon=0,
        operation_radius_meters=1000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        orders=[
            SnapshotOrder("o0", "b", 1, 0, 0, 0, 0, 100, "CARD", 30, 0, 101),
            SnapshotOrder("o1", "b", 1, 0, 0, 0, 0, 100, "CARD", 30, 10, 102),
            SnapshotOrder("o2", "b", 1, 0, 0, 0, 0, 100, "CARD", 30, 22, 103),
        ],
    )
    steps = build_ready_schedule(snap, scenario, clock)
    assert steps[0].delay_seconds == 0.0
    assert steps[1].delay_seconds == 60.0  # 10 min sim × 0.1 → 60 s
    assert steps[2].delay_seconds == 72.0  # 12 min sim × 0.1
    summary = timeline_duration_summary(steps, scenario)
    assert summary["simulated_span_minutes"] == 22.0
    assert summary["wall_clock_seconds"] == 132.0


def test_estimated_ready_time_iso_is_utc_z():
    iso = estimated_ready_time_iso(datetime.now(timezone.utc))
    assert iso.endswith("Z")
