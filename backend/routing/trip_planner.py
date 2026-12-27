"""Runs the whole trip analysis: checkpoints, weather, risk, recommendation."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime

from routing.checkpoints import Checkpoint, RoutePoint, build_checkpoints
from routing.open_meteo import HourlyForecast
from routing.recommendation import Recommendation, RouteOption, recommend
from routing.risk import RiskAssessment, Weather, assess_risk
from routing.route_risk import RouteRisk, summarize_risk
from routing.tomtom import EMPTY_TRUCK_LB, ROUTE_COUNT, Place
from routing.weather_loader import LoadedWeather, WeatherLoader

# US Interstate limit for truck, trailer and load together (23 CFR 658.17).
FEDERAL_GROSS_LIMIT_LB = 80_000
OVERWEIGHT_WARNING = (
    "This load probably puts the truck over the 80,000 lb federal limit. A permit may be required."
)


@dataclass(frozen=True)
class TripRequest:
    origin: Place
    destination: Place
    departure: datetime  # Includes the origin's time zone.
    load_lb: int
    interval_miles: int


@dataclass(frozen=True)
class Route:
    points: list[RoutePoint]
    line: list[RoutePoint]  # The same road with fewer points, for drawing.
    has_ferry: bool


@dataclass(frozen=True)
class ArrivalWeather:
    weather: Weather
    gusts_mph: float | None
    risk: RiskAssessment


@dataclass(frozen=True)
class CheckpointReport:
    checkpoint: Checkpoint
    arrival: ArrivalWeather | None  # None while the weather is still loading.


@dataclass(frozen=True)
class RouteReport:
    name: str
    route: Route
    checkpoints: list[CheckpointReport]
    risk: RouteRisk


@dataclass(frozen=True)
class TripPlan:
    routes: list[RouteReport]
    recommendation: Recommendation
    weather: LoadedWeather
    warnings: list[str]


def plan_trip(trip: TripRequest, routes: Sequence[Route], loader: WeatherLoader) -> TripPlan:
    checkpoints = [
        build_checkpoints(route.points, trip.interval_miles, trip.departure) for route in routes
    ]
    # All routes are loaded together, so shared roads are only asked for once.
    weather = loader.load([(c.lat, c.lon) for each in checkpoints for c in each], trip.departure)
    forecasts = iter(weather.forecasts)  # Same order as the checkpoints.

    reports = []
    # Not strict: there can be fewer than three routes.
    for letter, route, route_checkpoints in zip("ABC", routes, checkpoints, strict=False):
        checkpoint_reports = [
            CheckpointReport(c, _arrival_weather(c, next(forecasts), trip.load_lb))
            for c in route_checkpoints
        ]
        risk = _route_risk(checkpoint_reports)
        reports.append(RouteReport(f"Route {letter}", route, checkpoint_reports, risk))

    options = [RouteOption(r.name, r.route.points[-1].drive_seconds, r.risk) for r in reports]
    return TripPlan(reports, recommend(options), weather, _warnings(trip, reports))


def _arrival_weather(
    checkpoint: Checkpoint, forecast: HourlyForecast | None, load_lb: int
) -> ArrivalWeather | None:
    if forecast is None:
        return None
    weather = forecast.weather_at(checkpoint.eta)
    return ArrivalWeather(
        weather=weather,
        gusts_mph=forecast.gusts_at(checkpoint.eta),
        risk=assess_risk(weather, load_lb),
    )


def _route_risk(reports: Sequence[CheckpointReport]) -> RouteRisk:
    """Score the loaded checkpoints, as if the others were not there.

    The two ends always count, so the miles add up to the whole route. Without
    weather they are Unknown.
    """
    ends = (reports[0], reports[-1])
    scored = [report for report in reports if report.arrival or report in ends]
    return summarize_risk(
        [report.checkpoint.miles for report in scored],
        [report.arrival.risk.overall if report.arrival else None for report in scored],
    )


def _warnings(trip: TripRequest, routes: Sequence[RouteReport]) -> list[str]:
    warnings = []
    if trip.load_lb + EMPTY_TRUCK_LB > FEDERAL_GROSS_LIMIT_LB:
        warnings.append(OVERWEIGHT_WARNING)
    if len(routes) < ROUTE_COUNT:
        found = "1 route was" if len(routes) == 1 else f"{len(routes)} routes were"
        warnings.append(f"Only {found} found for this trip.")
    return warnings
