import pytest

from metrics import StrategyResult
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider
from conftest import mock_geoapify_router
from viz_gif import build_delivery_gif


@pytest.fixture
def tiny_snapshot() -> ScenarioSnapshot:
    return ScenarioSnapshot(
        snapshot_id="gif-test",
        scenario_name="t",
        pool_id=1,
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
            SnapshotOrder("o1", "b0", 1, -34.602, -58.38, -34.610, -58.390, 1000, "CARD", 10),
        ],
    )


def test_build_gif_bytes(tiny_snapshot):
    pytest.importorskip("contextily")
    pytest.importorskip("matplotlib")
    result = StrategyResult(
        "local",
        assignments=[{"order_id": "o0", "rider_id": 1, "rider_name": "r0"}],
    )
    gif_bytes, warnings, meta = build_delivery_gif(
        tiny_snapshot,
        result,
        fps=3,
        router=mock_geoapify_router(),
    )
    assert len(gif_bytes) > 500
    assert meta["frame_count"] >= 4
