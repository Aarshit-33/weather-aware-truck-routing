"""Turns the risk at each checkpoint into miles per risk level for a whole route."""

from collections.abc import Sequence
from dataclasses import dataclass

from routing.risk import RiskLevel


@dataclass(frozen=True)
class RouteRisk:
    miles_by_level: dict[RiskLevel, float]
    unknown_miles: float  # Miles with missing weather. Not part of the average.
    average: float | None  # 0 (all Low) to 4 (all No Travel). None if nothing is known.


def summarize_risk(miles: Sequence[float], levels: Sequence[RiskLevel | None]) -> RouteRisk:
    """Add up the miles at each level. `miles` and `levels` hold one value per checkpoint."""
    if len(miles) != len(levels):
        raise ValueError("Every checkpoint needs a risk level.")

    miles_by_level = dict.fromkeys(RiskLevel, 0.0)
    unknown_miles = 0.0
    for covered, level in zip(_miles_covered(miles), levels, strict=True):
        if level is None:
            unknown_miles += covered
        else:
            miles_by_level[level] += covered

    return RouteRisk(miles_by_level, unknown_miles, _average(miles_by_level))


def _miles_covered(miles: Sequence[float]) -> list[float]:
    """Each checkpoint covers half the distance to its neighbor on each side."""
    last = len(miles) - 1
    return [(miles[min(i + 1, last)] - miles[max(i - 1, 0)]) / 2 for i in range(len(miles))]


def _average(miles_by_level: dict[RiskLevel, float]) -> float | None:
    """Average risk weighted by miles, so short stretches count for less."""
    known_miles = sum(miles_by_level.values())
    if known_miles == 0:
        return None
    return sum(level * miles for level, miles in miles_by_level.items()) / known_miles
