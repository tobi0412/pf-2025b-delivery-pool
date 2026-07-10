"""Tests de serialización de corridas."""

from metrics import StrategyResult
from result_io import (
    load_result_json,
    load_run_bundle,
    load_snapshot_json,
    write_result_json,
    write_snapshot_json,
)
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


def _tiny_snapshot() -> ScenarioSnapshot:
    return ScenarioSnapshot(
        snapshot_id="io-test",
        scenario_name="t",
        pool_id=7,
        pool_center_lat=-34.6037,
        pool_center_lon=-58.3816,
        operation_radius_meters=50_000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b0", 1, -34.602, -58.38)],
        riders=[SnapshotRider("r0", 1, -34.604, -58.382, 0, 500_000)],
        orders=[
            SnapshotOrder("o0", "b0", 1, -34.602, -58.38, -34.600, -58.377, 1000, "CARD", 10),
        ],
    )


def test_snapshot_json_roundtrip(tmp_path):
    snap = _tiny_snapshot()
    path = tmp_path / "snapshot.json"
    write_snapshot_json(path, snap)
    loaded = load_snapshot_json(path)
    assert loaded.snapshot_id == snap.snapshot_id
    assert len(loaded.orders) == 1


def test_result_json_roundtrip(tmp_path):
    result = StrategyResult(
        strategy="local",
        assignments=[{"order_id": "o0", "rider_id": 1}],
        metrics={"assign_count": 1},
    )
    path = tmp_path / "result.json"
    write_result_json(path, result)
    loaded = load_result_json(path)
    assert loaded.strategy == "local"
    assert loaded.metrics["assign_count"] == 1


def test_load_run_bundle(tmp_path):
    snap = _tiny_snapshot()
    run_dir = tmp_path / "run-test"
    (run_dir / "local").mkdir(parents=True)
    write_snapshot_json(run_dir / "snapshot.json", snap)
    (run_dir / "manifest.json").write_text('{"scenario":"t"}', encoding="utf-8")
    write_result_json(
        run_dir / "local" / "result.json",
        StrategyResult(strategy="local", metrics={"assign_count": 1}),
    )
    (run_dir / "summary.json").write_text("[]", encoding="utf-8")
    bundle = load_run_bundle(run_dir)
    assert bundle.snapshot.pool_id == 7
    assert "local" in bundle.results
