"""Ranks the routes and explains why the best one won."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import NamedTuple

from routing.risk import RiskLevel
from routing.route_risk import RouteRisk

NO_SAFE_ROUTE = "No safe route at this time. Delay your departure."
NO_WEATHER = "No route can be recommended without weather data."


@dataclass(frozen=True)
class RouteOption:
    name: str
    drive_seconds: float
    risk: RouteRisk


@dataclass(frozen=True)
class Recommendation:
    ranking: list[RouteOption]  # Best first.
    recommended: RouteOption | None  # None when no route can be called safe.
    reason: str


class RankKey(NamedTuple):
    """Compared from top to bottom: a later field only matters if all earlier ones tie.

    Miles and average risk are rounded so that a tiny difference never decides the winner.
    """

    is_blocked: bool  # Any No Travel at all, even a stretch that rounds to 0 miles.
    no_travel_miles: int
    severe_miles: int  # Includes Unknown miles, so missing data can't help a route win.
    high_miles: int
    average_risk: float
    drive_seconds: float


def recommend(routes: Sequence[RouteOption]) -> Recommendation:
    if not routes:
        raise ValueError("At least one route is needed.")

    ranking = sorted(routes, key=_rank_key)
    best = ranking[0]
    if _rank_key(best).is_blocked:
        return Recommendation(ranking, None, NO_SAFE_ROUTE)
    if best.risk.average is None:
        return Recommendation(ranking, None, NO_WEATHER)
    if len(ranking) == 1:
        return Recommendation(ranking, best, "Only one route is available.")
    return Recommendation(ranking, best, _explain(best, ranking[1]))


def _rank_key(route: RouteOption) -> RankKey:
    risk = route.risk
    miles = risk.miles_by_level
    return RankKey(
        is_blocked=miles[RiskLevel.NO_TRAVEL] > 0,
        no_travel_miles=round(miles[RiskLevel.NO_TRAVEL]),
        severe_miles=round(miles[RiskLevel.SEVERE] + risk.unknown_miles),
        high_miles=round(miles[RiskLevel.HIGH]),
        average_risk=float("inf") if risk.average is None else round(risk.average, 1),
        drive_seconds=route.drive_seconds,
    )


def _explain(best: RouteOption, runner_up: RouteOption) -> str:
    """Name the first rule that separated the two routes, then the time difference."""
    winner, loser = _rank_key(best), _rank_key(runner_up)
    time = _time_difference(best, runner_up)

    if loser.is_blocked:
        return f"Avoids the No Travel stretch on {runner_up.name}, {time}."
    if winner.severe_miles != loser.severe_miles:
        label = "Severe or Unknown" if runner_up.risk.unknown_miles else "Severe"
        fewer = loser.severe_miles - winner.severe_miles
        return f"{fewer} fewer {label} miles than {runner_up.name}, {time}."
    if winner.high_miles != loser.high_miles:
        fewer = loser.high_miles - winner.high_miles
        return f"{fewer} fewer High-risk miles than {runner_up.name}, {time}."
    if winner.average_risk != loser.average_risk:
        averages = f"{winner.average_risk} instead of {loser.average_risk}"
        return f"Lower average risk than {runner_up.name} ({averages}), {time}."
    return f"About the same weather risk as {runner_up.name}, {time}."


def _time_difference(best: RouteOption, other: RouteOption) -> str:
    minutes = round((best.drive_seconds - other.drive_seconds) / 60)
    if minutes == 0:
        return "with about the same travel time"
    hours, rest = divmod(abs(minutes), 60)
    duration = f"{hours}h {rest}m" if hours else f"{rest} min"
    return f"{duration} {'longer' if minutes > 0 else 'shorter'}"
