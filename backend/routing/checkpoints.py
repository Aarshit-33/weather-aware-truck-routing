"""Places checkpoints along a route and works out when the truck reaches each one.

Pure Python: the route arrives as a list of points, whichever routing API it came from.
Driving is assumed to be nonstop.
"""

from bisect import bisect_left
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

ALLOWED_INTERVALS_MILES = (10, 25, 50)

# A checkpoint this close to the destination would only duplicate it.
MIN_LAST_GAP_MILES = 0.1

SECONDS_PER_HOUR = 3600


@dataclass(frozen=True)
class RoutePoint:
    """A point on the road. Miles and driving time are counted from the start."""

    lat: float
    lon: float
    miles: float
    drive_seconds: float


@dataclass(frozen=True)
class Checkpoint:
    lat: float
    lon: float
    miles: float
    drive_seconds: float
    eta: datetime  # UTC
    speed_from_previous_mph: float | None  # None at the start.


def build_checkpoints(
    points: Sequence[RoutePoint], interval_miles: int, departure: datetime
) -> list[Checkpoint]:
    """Check the inputs, then build the checkpoints for one route."""
    if interval_miles not in ALLOWED_INTERVALS_MILES:
        raise ValueError(f"Interval must be one of {ALLOWED_INTERVALS_MILES} miles.")
    if len(points) < 2:
        raise ValueError("A route needs at least two points.")
    if departure.tzinfo is None:
        raise ValueError("Departure must include a time zone.")

    return _place_checkpoints(points, interval_miles, departure.astimezone(timezone.utc))


def _place_checkpoints(
    points: Sequence[RoutePoint], interval_miles: int, departure: datetime
) -> list[Checkpoint]:
    checkpoints: list[Checkpoint] = []
    previous: RoutePoint | None = None

    for mile in _checkpoint_miles(points[-1].miles, interval_miles):
        point = _point_at(points, mile)
        checkpoints.append(
            Checkpoint(
                lat=point.lat,
                lon=point.lon,
                miles=point.miles,
                drive_seconds=point.drive_seconds,
                eta=departure + timedelta(seconds=point.drive_seconds),
                speed_from_previous_mph=_speed_mph(previous, point) if previous else None,
            )
        )
        previous = point
    return checkpoints


def _checkpoint_miles(total_miles: float, interval_miles: int) -> list[float]:
    """Every interval from the start, plus the destination."""
    miles: list[float] = []
    mile = 0
    while mile < total_miles - MIN_LAST_GAP_MILES:
        miles.append(float(mile))
        mile += interval_miles
    return [*miles, total_miles]


def _point_at(points: Sequence[RoutePoint], mile: float) -> RoutePoint:
    """Find the point at `mile`, estimating between its two neighbors."""
    index = bisect_left(points, mile, key=lambda p: p.miles)
    if index == 0:
        return points[0]
    if index == len(points):
        return points[-1]

    before, after = points[index - 1], points[index]
    share = (mile - before.miles) / (after.miles - before.miles)

    def between(start: float, end: float) -> float:
        return start + (end - start) * share

    return RoutePoint(
        lat=between(before.lat, after.lat),
        lon=between(before.lon, after.lon),
        miles=mile,
        drive_seconds=between(before.drive_seconds, after.drive_seconds),
    )


def _speed_mph(start: RoutePoint, end: RoutePoint) -> float | None:
    seconds = end.drive_seconds - start.drive_seconds
    if seconds <= 0:
        return None
    return (end.miles - start.miles) / (seconds / SECONDS_PER_HOUR)
