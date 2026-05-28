from geo_utils import distance_meters
from scenario_builder import build_custom


def test_custom_destinations_min_300m():
    scenario = build_custom(6, 2, 5.0, seed=99)
    dests = [(o.dest_lat, o.dest_lon) for o in scenario.orders]
    for i, a in enumerate(dests):
        for b in dests[i + 1 :]:
            assert distance_meters(a[0], a[1], b[0], b[1]) >= 300
