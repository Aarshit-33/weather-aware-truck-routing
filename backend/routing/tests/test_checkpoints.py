from datetime import datetime, timedelta, timezone

import pytest

from routing.checkpoints import RoutePoint, build_checkpoints

DEPARTURE = datetime(2026, 12, 28, 8, 0, tzinfo=timezone.utc)


def route(*miles_and_minutes):
    """Build a route from (miles, minutes) pairs. Longitude moves 0.01 per mile."""
    return [
        RoutePoint(lat=40.0, lon=-90.0 + miles * 0.01, miles=miles, drive_seconds=minutes * 60)
        for miles, minutes in miles_and_minutes
    ]


CITY_THEN_HIGHWAY = route((0, 0), (25, 40), (50, 65), (75, 90), (100, 115), (110, 130))


def test_checkpoints_include_start_every_interval_and_destination():
    checkpoints = build_checkpoints(CITY_THEN_HIGHWAY, 25, DEPARTURE)

    assert [c.miles for c in checkpoints] == [0, 25, 50, 75, 100, 110]


def test_etas_follow_the_speed_of_each_stretch():
    checkpoints = build_checkpoints(CITY_THEN_HIGHWAY, 25, DEPARTURE)

    assert [c.eta.strftime("%H:%M") for c in checkpoints] == [
        "08:00",
        "08:40",
        "09:05",
        "09:30",
        "09:55",
        "10:10",
    ]
    assert checkpoints[0].speed_from_previous_mph is None
    assert checkpoints[1].speed_from_previous_mph == pytest.approx(37.5)
    assert checkpoints[2].speed_from_previous_mph == pytest.approx(60)


def test_checkpoint_between_two_route_points_is_estimated():
    checkpoint = build_checkpoints(route((0, 0), (40, 60)), 10, DEPARTURE)[1]

    assert checkpoint.miles == pytest.approx(10)
    assert checkpoint.lon == pytest.approx(-89.9)
    assert checkpoint.eta == DEPARTURE + timedelta(minutes=15)


@pytest.mark.parametrize("total_miles", [50, 50.05])
def test_destination_is_not_duplicated(total_miles):
    checkpoints = build_checkpoints(route((0, 0), (total_miles, 60)), 25, DEPARTURE)

    assert [c.miles for c in checkpoints] == [0, 25, total_miles]


def test_trip_shorter_than_the_interval_has_start_and_destination():
    checkpoints = build_checkpoints(route((0, 0), (8, 15)), 50, DEPARTURE)

    assert [c.miles for c in checkpoints] == [0, 8]


def test_repeated_route_points_are_handled():
    points = route((0, 0), (10, 10), (10, 10), (20, 20))

    assert [c.miles for c in build_checkpoints(points, 10, DEPARTURE)] == [0, 10, 20]


def test_etas_are_in_utc():
    chicago = timezone(timedelta(hours=-6))
    departure = datetime(2026, 12, 28, 8, 0, tzinfo=chicago)
    start = build_checkpoints(CITY_THEN_HIGHWAY, 25, departure)[0]

    assert start.eta == datetime(2026, 12, 28, 14, 0, tzinfo=timezone.utc)
    assert start.eta.tzinfo == timezone.utc


def test_invalid_input_is_rejected():
    with pytest.raises(ValueError, match="Interval"):
        build_checkpoints(CITY_THEN_HIGHWAY, 30, DEPARTURE)
    with pytest.raises(ValueError, match="two points"):
        build_checkpoints(CITY_THEN_HIGHWAY[:1], 25, DEPARTURE)
    with pytest.raises(ValueError, match="time zone"):
        build_checkpoints(CITY_THEN_HIGHWAY, 25, datetime(2026, 12, 28, 8, 0))
