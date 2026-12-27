"""Small geography helpers."""

import math
from datetime import tzinfo
from functools import lru_cache
from importlib.resources import files
from typing import Sequence
from zoneinfo import ZoneInfo

from timezonefinder import timezone_at

from routing.checkpoints import RoutePoint

EARTH_RADIUS_MILES = 3958.8


def distance_miles(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Straight-line distance over the Earth's surface (haversine formula)."""
    lat_a, lon_a, lat_b, lon_b = map(math.radians, (*a, *b))
    h = (
        math.sin((lat_b - lat_a) / 2) ** 2
        + math.cos(lat_a) * math.cos(lat_b) * math.sin((lon_b - lon_a) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_MILES * math.asin(math.sqrt(h))


def local_timezone(lat: float, lon: float) -> tzinfo:
    return ZoneInfo(timezone_at(lat=lat, lng=lon) or "UTC")


def country_code(lat: float, lon: float) -> str | None:
    """The country of a place, such as "US", or None at sea."""
    return _zone_countries().get(timezone_at(lat=lat, lng=lon))


@lru_cache
def _zone_countries() -> dict[str, str]:
    """Which country every time zone belongs to, from the official time zone list."""
    lines = files("tzdata").joinpath("zoneinfo/zone.tab").read_text(encoding="utf-8").splitlines()
    rows = (line.split("\t") for line in lines if line and not line.startswith("#"))
    return {zone: country for country, _position, zone, *_comment in rows}


def simplify_line(points: Sequence[RoutePoint], tolerance_deg: float) -> list[RoutePoint]:
    """Drop points that barely change the shape of the line (Douglas-Peucker).

    Start with only the two ends. If some point is further than the tolerance from
    the straight line between them, keep the furthest one and check both halves.
    """
    keep = {0, len(points) - 1}
    sections = [(0, len(points) - 1)]
    while sections:
        first, last = sections.pop()
        furthest, distance = _furthest_point(points, first, last)
        if distance > tolerance_deg:
            keep.add(furthest)
            sections += [(first, furthest), (furthest, last)]
    return [points[index] for index in sorted(keep)]


def _furthest_point(points: Sequence[RoutePoint], first: int, last: int) -> tuple[int, float]:
    """The point between `first` and `last` furthest from the straight line joining them."""
    start, end = points[first], points[last]
    dx, dy = end.lon - start.lon, end.lat - start.lat
    length_squared = dx * dx + dy * dy

    furthest, longest = first, 0.0
    for index in range(first + 1, last):
        x, y = points[index].lon - start.lon, points[index].lat - start.lat
        if length_squared:
            share = min(max((x * dx + y * dy) / length_squared, 0.0), 1.0)
            x, y = x - share * dx, y - share * dy
        distance = x * x + y * y
        if distance > longest:
            furthest, longest = index, distance
    return furthest, math.sqrt(longest)
