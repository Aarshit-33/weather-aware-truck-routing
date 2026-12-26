import pytest

from routing.risk import (
    RiskLevel,
    Weather,
    assess_risk,
    classify_rain,
    classify_snow,
    classify_wind,
)

LOW = RiskLevel.LOW
MODERATE = RiskLevel.MODERATE
HIGH = RiskLevel.HIGH
SEVERE = RiskLevel.SEVERE
NO_TRAVEL = RiskLevel.NO_TRAVEL

LIGHT_LOAD = 10_000


@pytest.mark.parametrize(
    "mph, expected",
    [
        (0, LOW),
        (24.9, LOW),
        (25, MODERATE),
        (34.5, MODERATE),  # Between the brief's "25-34" and "35-44".
        (35, HIGH),
        (44.9, HIGH),
        (45, SEVERE),
        (54.9, SEVERE),
        (55, NO_TRAVEL),
        (80, NO_TRAVEL),
    ],
)
def test_wind_thresholds(mph, expected):
    assert classify_wind(mph, LIGHT_LOAD) == expected


@pytest.mark.parametrize(
    "mph, load_lb, expected",
    [
        # 35-44 mph: only loads over 40,000 lb are raised.
        (38, 40_000, HIGH),
        (38, 40_001, SEVERE),
        # 45-54 mph: only loads over 30,000 lb are raised.
        (50, 30_000, SEVERE),
        (50, 30_001, NO_TRAVEL),
        # Below 35 mph, load never matters.
        (34.9, 80_000, MODERATE),
        # 55 mph and above is No Travel even when empty.
        (55, 0, NO_TRAVEL),
    ],
)
def test_load_rules(mph, load_lb, expected):
    assert classify_wind(mph, load_lb) == expected


@pytest.mark.parametrize(
    "rate, expected",
    [
        (0, LOW),
        (0.09, LOW),
        (0.10, MODERATE),
        (0.25, HIGH),
        (0.50, SEVERE),
        (1.00, SEVERE),
        (1.01, NO_TRAVEL),
    ],
)
def test_rain_thresholds(rate, expected):
    assert classify_rain(rate) == expected


@pytest.mark.parametrize(
    "rate, expected",
    [
        (0, LOW),
        (0.49, LOW),
        (0.5, MODERATE),
        (1.0, HIGH),
        (2.0, SEVERE),
        (3.0, SEVERE),
        (3.01, NO_TRAVEL),
    ],
)
def test_snow_thresholds(rate, expected):
    assert classify_snow(rate) == expected


def test_worst_condition_sets_the_overall_level():
    result = assess_risk(Weather(38, 0.15, 0), load_lb=42_000)

    assert (result.wind, result.rain, result.snow) == (SEVERE, MODERATE, LOW)
    assert result.overall == SEVERE


def test_same_weather_is_less_risky_with_a_lighter_load():
    assert assess_risk(Weather(38, 0.15, 0), load_lb=35_000).overall == HIGH


def test_multiple_hazards_are_flagged_without_raising_the_level():
    result = assess_risk(Weather(30, 0.15, 0), LIGHT_LOAD)

    assert result.overall == MODERATE
    assert result.hazards == ("wind", "rain")
    assert result.has_multiple_hazards


def test_single_hazard_is_not_flagged_as_multiple():
    result = assess_risk(Weather(30, 0, 0), LIGHT_LOAD)

    assert result.hazards == ("wind",)
    assert not result.has_multiple_hazards


@pytest.mark.parametrize(
    "weather",
    [Weather(None, 0, 0), Weather(10, None, 0), Weather(10, 0, None), Weather(None, None, None)],
)
def test_missing_weather_is_unknown_not_low(weather):
    assert assess_risk(weather, LIGHT_LOAD).overall is None


def test_known_no_travel_stands_even_if_other_data_is_missing():
    assert assess_risk(Weather(60, None, None), LIGHT_LOAD).overall == NO_TRAVEL
