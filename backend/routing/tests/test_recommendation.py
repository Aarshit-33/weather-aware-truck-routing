import pytest

from routing.recommendation import NO_SAFE_ROUTE, NO_WEATHER, RouteOption, recommend
from routing.risk import RiskLevel
from routing.route_risk import RouteRisk


def option(name, minutes=600, no_travel=0, severe=0, high=0, average=0.5, unknown=0):
    miles = dict.fromkeys(RiskLevel, 0.0)
    miles[RiskLevel.NO_TRAVEL] = no_travel
    miles[RiskLevel.SEVERE] = severe
    miles[RiskLevel.HIGH] = high
    return RouteOption(name, minutes * 60, RouteRisk(miles, unknown, average))


def names(result):
    return [route.name for route in result.ranking]


def test_agreed_example():
    a = option("Route A", minutes=910, high=50, average=1.14)
    b = option("Route B", minutes=952, high=20, average=0.90)
    c = option("Route C", minutes=880, no_travel=25, average=0.60)

    result = recommend([a, b, c])

    assert names(result) == ["Route B", "Route A", "Route C"]
    assert result.recommended == b
    assert result.reason == "30 fewer High-risk miles than Route A, 42 min longer."


@pytest.mark.parametrize(
    "better, worse, reason",
    [
        # Each winner is worse on every later rule, which proves the order.
        (
            option("X", minutes=700, severe=90, high=90, average=3),
            option("Y", no_travel=1),
            "Avoids the No Travel stretch on Y, 1h 40m longer.",
        ),
        (
            option("X", minutes=700, severe=5, high=90, average=2),
            option("Y", severe=8),
            "3 fewer Severe miles than Y, 1h 40m longer.",
        ),
        (
            option("X", minutes=700, high=5, average=2),
            option("Y", high=8),
            "3 fewer High-risk miles than Y, 1h 40m longer.",
        ),
        (
            option("X", minutes=700, average=0.4),
            option("Y"),
            "Lower average risk than Y (0.4 instead of 0.5), 1h 40m longer.",
        ),
        (
            option("X", minutes=588),
            option("Y"),
            "About the same weather risk as Y, 12 min shorter.",
        ),
        (
            option("X"),
            option("Y"),
            "About the same weather risk as Y, with about the same travel time.",
        ),
    ],
)
def test_rules_apply_in_order(better, worse, reason):
    result = recommend([better, worse])

    assert result.recommended == better
    assert result.reason == reason


def test_input_order_does_not_matter():
    better, worse = option("Better", high=5), option("Worse", high=8)

    assert recommend([worse, better]).recommended == better


def test_a_fraction_of_a_mile_does_not_decide():
    fast = option("Fast", minutes=500, high=20.3)
    slow = option("Slow", minutes=600, high=20.0)

    assert recommend([slow, fast]).recommended == fast


def test_a_tiny_average_risk_difference_does_not_beat_a_much_faster_route():
    # Real case, Seattle to Billings: over 2 hours longer to avoid 0.03 of risk.
    fast = option("Fast", minutes=600, average=0.03)
    slow = option("Slow", minutes=743, average=0.0)

    assert recommend([slow, fast]).recommended == fast


def test_even_a_tiny_no_travel_stretch_blocks_a_route():
    blocked = option("Blocked", minutes=500, no_travel=0.2)
    clear = option("Clear", minutes=600, severe=10)

    assert recommend([blocked, clear]).recommended == clear


def test_unknown_miles_count_as_severe():
    no_data = option("No data", minutes=500, unknown=30)
    known = option("Known", minutes=600, severe=10)

    result = recommend([no_data, known])

    assert result.recommended == known
    assert result.reason == "20 fewer Severe or Unknown miles than No data, 1h 40m longer."


def test_nothing_is_recommended_when_every_route_is_blocked():
    result = recommend([option("Worse", no_travel=40), option("Better", no_travel=10)])

    assert result.recommended is None
    assert result.reason == NO_SAFE_ROUTE
    assert names(result) == ["Better", "Worse"]


def test_nothing_is_recommended_without_any_weather():
    result = recommend(
        [option("X", average=None, unknown=100), option("Y", average=None, unknown=90)]
    )

    assert result.recommended is None
    assert result.reason == NO_WEATHER


def test_single_route():
    only = option("Only")

    assert recommend([only]).recommended == only


def test_no_routes_is_an_error():
    with pytest.raises(ValueError, match="At least one route"):
        recommend([])
