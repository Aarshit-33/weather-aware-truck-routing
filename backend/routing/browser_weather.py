"""Forecasts that the visitor's browser downloaded, for when Open-Meteo refuses this server.

Open-Meteo limits every internet address, and free hosting shares its address with other
apps. The visitor's own address usually still has forecasts left.

Django cannot know whether these forecasts are true, only whether they are possible. They
are therefore kept under a random id of this visitor and never used for anyone else.
"""

from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
from rest_framework import serializers

from routing.open_meteo import HourlyForecast, Location, parse_forecast
from routing.weather_loader import MAX_NEW_PLACES, WINDOW_DAYS

# About twice the size of a real upload.
MAX_UPLOAD_BYTES = 3_000_000
MAX_HOURS = WINDOW_DAYS * 24 + 1

# Above the records ever measured, so only impossible values are rejected.
HIGHEST_VALUES = {
    "wind_speed_10m": 260,  # mph
    "wind_gusts_10m": 260,
    "rain": 20,  # inches per hour
    "showers": 20,
    "snowfall": 20,
}


class BrowserWeatherSerializer(serializers.Serializer):
    weather_id = serializers.UUIDField()
    # Always midnight UTC, because that is where our forecasts start.
    start_hour = serializers.DateTimeField(
        input_formats=["%Y-%m-%dT00:00"], default_timezone=timezone.utc
    )
    places = serializers.ListField(min_length=1, max_length=MAX_NEW_PLACES)
    hourly = serializers.ListField(min_length=1, max_length=MAX_NEW_PLACES)

    def validate_start_hour(self, start: datetime) -> datetime:
        if abs(start - datetime.now(timezone.utc)) > timedelta(days=16):
            raise serializers.ValidationError("This day is outside of the forecast.")
        return start

    def validate_places(self, places: list) -> list[Location]:
        try:
            values = np.array(places, dtype=float)
        except (TypeError, ValueError):
            raise serializers.ValidationError("A list of positions is required.") from None
        # Written this way, "not a number" is rejected as well.
        if values.shape != (len(places), 2) or not (np.abs(values) <= (90, 180)).all():
            raise serializers.ValidationError("A list of positions is required.")
        return [(lat, lon) for lat, lon in values.round(1).tolist()]

    def validate(self, data: dict) -> dict:
        if len(data["places"]) != len(data["hourly"]):
            raise serializers.ValidationError({"hourly": ["Every place needs a forecast."]})
        return data

    def forecasts(self) -> dict[Location, HourlyForecast]:
        data = self.validated_data
        return {
            place: parse_forecast(hourly, data["start_hour"])
            for place, hourly in zip(data["places"], data["hourly"], strict=True)
        }

    def validate_hourly(self, hourly: list) -> list[dict]:
        return [_checked(each) for each in hourly]


def _checked(hourly: Any) -> dict:
    """The five series of one place, if all of them are lists of possible numbers."""
    try:
        values = np.array([hourly[name] for name in HIGHEST_VALUES], dtype=float)
    except (KeyError, TypeError, ValueError):
        raise serializers.ValidationError("Every forecast needs five lists of numbers.") from None
    if values.ndim != 2 or not 1 <= values.shape[1] <= MAX_HOURS:
        raise serializers.ValidationError("Every forecast needs five lists of numbers.")

    highest = np.array(list(HIGHEST_VALUES.values()))[:, None]
    is_missing = np.isnan(values)  # Allowed. It becomes Unknown.
    if not (is_missing | ((values >= 0) & (values <= highest))).all():
        raise serializers.ValidationError("A forecast has a value that is not possible.")

    cleaned = np.where(is_missing, None, values.astype(object)).tolist()
    return dict(zip(HIGHEST_VALUES, cleaned, strict=True))
