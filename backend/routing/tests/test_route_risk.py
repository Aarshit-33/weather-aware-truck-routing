import pytest

from routing.risk import RiskLevel
from routing.route_risk import summarize_risk

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = RiskLevel


def test_miles_and_average_for_the_110_mile_example():
    risk = summarize_risk([0, 25, 50, 75, 100, 110], [LOW, MODERATE, HIGH, HIGH, LOW, LOW])

    assert risk.miles_by_level == {LOW: 35, MODERATE: 25, HIGH: 50, SEVERE: 0, NO_TRAVEL: 0}
    assert risk.unknown_miles == 0
    assert risk.average == pytest.approx(125 / 110)


def test_every_mile_is_counted_once():
    risk = summarize_risk([0, 10, 20, 30, 37.4], [LOW, None, SEVERE, NO_TRAVEL, HIGH])

    assert sum(risk.miles_by_level.values()) + risk.unknown_miles == pytest.approx(37.4)


def test_unknown_miles_are_separate_and_not_in_the_average():
    risk = summarize_risk([0, 50, 100], [HIGH, None, HIGH])

    assert risk.unknown_miles == 50
    assert risk.average == HIGH


def test_average_is_none_when_all_weather_is_missing():
    risk = summarize_risk([0, 50], [None, None])

    assert risk.unknown_miles == 50
    assert risk.average is None


def test_each_checkpoint_needs_a_level():
    with pytest.raises(ValueError, match="needs a risk level"):
        summarize_risk([0, 50], [LOW])
