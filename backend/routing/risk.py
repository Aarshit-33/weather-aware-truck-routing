"""Weather risk for a single place and time.

Pure Python: no Django and no network calls, so every rule is easy to test.
"""

from dataclasses import dataclass
from enum import IntEnum


class RiskLevel(IntEnum):
    """Ordered so that levels can be compared: a higher number is more dangerous."""

    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


HIGH_WIND_LOAD_LIMIT_LB = 40_000
SEVERE_WIND_LOAD_LIMIT_LB = 30_000


@dataclass(frozen=True)
class Weather:
    """Weather at one place and time. None means the forecast had no value."""

    wind_mph: float | None
    rain_in_per_hr: float | None
    snow_in_per_hr: float | None


@dataclass(frozen=True)
class RiskAssessment:
    """Risk per condition and overall. A level of None means "Unknown"."""

    overall: RiskLevel | None
    wind: RiskLevel | None
    rain: RiskLevel | None
    snow: RiskLevel | None
    hazards: tuple[str, ...]  # Conditions that are Moderate or worse.

    @property
    def has_multiple_hazards(self) -> bool:
        return len(self.hazards) >= 2


def classify_wind(mph: float, load_lb: float) -> RiskLevel:
    """Classify wind, then raise the level if the load is too heavy for it."""
    if mph >= 55:
        return RiskLevel.NO_TRAVEL
    if mph >= 45:
        too_heavy = load_lb > SEVERE_WIND_LOAD_LIMIT_LB
        return RiskLevel.NO_TRAVEL if too_heavy else RiskLevel.SEVERE
    if mph >= 35:
        too_heavy = load_lb > HIGH_WIND_LOAD_LIMIT_LB
        return RiskLevel.SEVERE if too_heavy else RiskLevel.HIGH
    if mph >= 25:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_rain(inches_per_hour: float) -> RiskLevel:
    return _classify_precipitation(
        inches_per_hour, moderate=0.10, high=0.25, severe=0.50, no_travel_above=1.00
    )


def classify_snow(inches_per_hour: float) -> RiskLevel:
    return _classify_precipitation(
        inches_per_hour, moderate=0.5, high=1.0, severe=2.0, no_travel_above=3.0
    )


def _classify_precipitation(
    value: float, *, moderate: float, high: float, severe: float, no_travel_above: float
) -> RiskLevel:
    """A value on a shared edge takes the higher level.

    No Travel is the exception: the brief says "greater than", so a value
    exactly on that limit is still Severe.
    """
    if value > no_travel_above:
        return RiskLevel.NO_TRAVEL
    if value >= severe:
        return RiskLevel.SEVERE
    if value >= high:
        return RiskLevel.HIGH
    if value >= moderate:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def assess_risk(weather: Weather, load_lb: float) -> RiskAssessment:
    """Score each condition separately; the worst one sets the overall level."""
    wind = None if weather.wind_mph is None else classify_wind(weather.wind_mph, load_lb)
    rain = None if weather.rain_in_per_hr is None else classify_rain(weather.rain_in_per_hr)
    snow = None if weather.snow_in_per_hr is None else classify_snow(weather.snow_in_per_hr)

    levels = {"wind": wind, "rain": rain, "snow": snow}
    hazards = tuple(
        name
        for name, level in levels.items()
        if level is not None and level >= RiskLevel.MODERATE
    )
    return RiskAssessment(
        overall=_worst(list(levels.values())),
        wind=wind,
        rain=rain,
        snow=snow,
        hazards=hazards,
    )


def _worst(levels: list[RiskLevel | None]) -> RiskLevel | None:
    """Return the worst level, or None (Unknown) if missing data could hide a worse one.

    A known No Travel always stands, because nothing can be worse than it.
    """
    known = [level for level in levels if level is not None]
    if RiskLevel.NO_TRAVEL in known:
        return RiskLevel.NO_TRAVEL
    if len(known) < len(levels):
        return None
    return max(known)
