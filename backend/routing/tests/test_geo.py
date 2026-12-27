import pytest

from routing.checkpoints import RoutePoint
from routing.geo import distance_miles, local_timezone, simplify_line


def line(*lon_lat):
    return [RoutePoint(lat, lon, miles=i, drive_seconds=i) for i, (lon, lat) in enumerate(lon_lat)]


def shape(points):
    return [(p.lon, p.lat) for p in points]


def test_distance():
    assert distance_miles((41.8781, -87.6298), (39.7392, -104.9903)) == pytest.approx(920, abs=3)


@pytest.mark.parametrize(
    "lat, lon, zone",
    [
        (41.88, -87.63, "America/Chicago"),
        (39.74, -104.98, "America/Denver"),
        (33.45, -112.07, "America/Phoenix"),  # No daylight saving time.
    ],
)
def test_local_timezone(lat, lon, zone):
    assert str(local_timezone(lat, lon)) == zone


def test_points_on_a_straight_line_are_dropped():
    assert shape(simplify_line(line((0, 0), (1, 0.0001), (2, 0), (3, 0)), 0.001)) == [
        (0, 0),
        (3, 0),
    ]


def test_corners_are_kept_in_order():
    points = line((0, 0), (1, 0), (2, 0), (2, 1), (2, 2))

    assert shape(simplify_line(points, 0.001)) == [(0, 0), (2, 0), (2, 2)]


def test_round_trip_line_keeps_its_far_point():
    assert shape(simplify_line(line((0, 0), (5, 0), (0, 0)), 0.001)) == [(0, 0), (5, 0), (0, 0)]
