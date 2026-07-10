"""Tests de anclaje de polilíneas de ruta."""

from geo_utils import distance_meters, path_from


def test_path_from_anchors_start_and_end():
    start = (-34.604, -58.382)
    end = (-34.600, -58.377)
    routed = [(-34.60, -58.38), (-34.601, -58.381), (-34.602, -58.382)]
    out = path_from(start, end, routed)
    assert distance_meters(start[0], start[1], out[0][0], out[0][1]) <= 80.0
    assert distance_meters(end[0], end[1], out[-1][0], out[-1][1]) <= 80.0
