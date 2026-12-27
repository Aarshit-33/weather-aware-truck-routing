"""Shapes results into the JSON that the frontend reads."""

from dataclasses import asdict
from datetime import datetime, timedelta, timezone

from routing.checkpoints import SECONDS_PER_HOUR
from routing.geo import local_timezone
from routing.heatmap import Heatmap, slider_hours
from routing.risk import RiskLevel
from routing.trip_planner import (
    ArrivalWeather,
    CheckpointReport,
    Route,
    RouteReport,
    TripPlan,
    TripRequest,
)
from routing.weather_loader import LoadedWeather


def trip_to_json(trip: TripRequest, plan: TripPlan) -> dict:
    recommended = plan.recommendation.recommended
    return {
        "departure": trip.departure.isoformat(),
        "warnings": plan.warnings,
        "weather": _progress(plan.weather),
        "recommendation": {
            "route": recommended.name if recommended else None,
            "reason": plan.recommendation.reason,
            "ranking": [route.name for route in plan.recommendation.ranking],
        },
        "slider_hours": slider_hours([report.route for report in plan.routes]),
        "routes": [_route(report, trip.departure) for report in plan.routes],
    }


def heatmap_to_json(trip: TripRequest, heatmap: Heatmap) -> dict:
    """Risk levels are numbers here (0 Low to 4 No Travel, null Unknown) to keep it small."""

    def layer(name: str) -> list[list[int | None]]:
        return [[getattr(risk, name) if risk else None for risk in hour] for hour in heatmap.hours]

    return {
        "departure": trip.departure.isoformat(),
        "weather": _progress(heatmap.weather),
        "lat_step": heatmap.grid.lat_step,
        "lon_step": heatmap.grid.lon_step,
        "cells": heatmap.grid.cells,
        # layers[name][hour][cell]
        "layers": {name: layer(name) for name in ("overall", "wind", "rain", "snow")},
    }


def _progress(weather: LoadedWeather) -> dict:
    """While this is not complete, the results are early and can still change.

    Sending the same request again loads the next places.
    """
    return {
        "complete": weather.next_load_in_seconds is None,
        "loaded_places": weather.loaded_places,
        "total_places": weather.total_places,
        "next_load_in_seconds": weather.next_load_in_seconds,
        # What the browser can get by itself, if Open-Meteo refuses to answer this server.
        "wanted": asdict(weather.wanted) if weather.wanted else None,
    }


def main_route_to_json(trip: TripRequest, route: Route) -> dict:
    """A route before its weather is known, to show something as early as possible."""
    return _road("Main route", route, trip.departure)


def _route(report: RouteReport, departure: datetime) -> dict:
    return {
        **_road(report.name, report.route, departure),
        "average_risk": _rounded(report.risk.average, 2),
        "miles_by_level": {
            **{_level(level): round(m, 1) for level, m in report.risk.miles_by_level.items()},
            "unknown": round(report.risk.unknown_miles, 1),
        },
        "checkpoints": [_checkpoint(each) for each in report.checkpoints],
    }


def _road(name: str, route: Route, departure: datetime) -> dict:
    end = route.points[-1]
    arrival = departure.astimezone(timezone.utc) + timedelta(seconds=end.drive_seconds)
    return {
        "name": name,
        "miles": round(end.miles, 1),
        "drive_seconds": round(end.drive_seconds),
        "average_speed_mph": _rounded(_average_speed(end.miles, end.drive_seconds), 1),
        "arrival": _local_time(arrival, end.lat, end.lon),
        "has_ferry": route.has_ferry,
        # Miles and driving seconds let the map color stretches and place the truck.
        "line": [
            [round(p.lon, 5), round(p.lat, 5), round(p.miles, 2), round(p.drive_seconds)]
            for p in route.line
        ],
    }


def _checkpoint(report: CheckpointReport) -> dict:
    point = report.checkpoint
    return {
        "lat": round(point.lat, 5),
        "lon": round(point.lon, 5),
        "miles": round(point.miles, 1),
        "eta": _local_time(point.eta, point.lat, point.lon),
        "speed_mph": _rounded(point.speed_from_previous_mph, 1),
        "risk": _level(report.arrival.risk.overall) if report.arrival else "loading",
        "weather": _weather(report.arrival) if report.arrival else None,
    }


def _weather(arrival: ArrivalWeather) -> dict:
    weather, risk = arrival.weather, arrival.risk
    return {
        "wind": {"mph": _rounded(weather.wind_mph, 1), "risk": _level(risk.wind)},
        "rain": {"in_per_hr": _rounded(weather.rain_in_per_hr, 3), "risk": _level(risk.rain)},
        "snow": {"in_per_hr": _rounded(weather.snow_in_per_hr, 3), "risk": _level(risk.snow)},
        "gusts_mph": _rounded(arrival.gusts_mph, 1),
        "hazards": list(risk.hazards),
        "multiple_hazards": risk.has_multiple_hazards,
    }


def _local_time(moment: datetime, lat: float, lon: float) -> dict:
    local = moment.astimezone(local_timezone(lat, lon))
    return {
        "utc": moment.isoformat(timespec="seconds"),
        "local": local.isoformat(timespec="seconds"),
        "zone": local.tzname(),
    }


def _level(level: RiskLevel | None) -> str:
    return "unknown" if level is None else level.name.lower()


def _average_speed(miles: float, seconds: float) -> float | None:
    return miles / (seconds / SECONDS_PER_HOUR) if seconds else None


def _rounded(value: float | None, digits: int) -> float | None:
    return None if value is None else round(value, digits)
