"""Checks what comes in and shapes what goes out.

The frontend checks its input too, but anyone can call the API directly,
so these are the checks that count.
"""

import math
from datetime import datetime, timedelta, timezone

from rest_framework import serializers

from routing.checkpoints import ALLOWED_INTERVALS_MILES
from routing.geo import country_code, distance_miles, local_timezone
from routing.tomtom import Place
from routing.trip_planner import TripRequest

# Only catches typing mistakes. It is not a legal limit.
MAX_LOAD_LB = 80_000
MIN_TRIP_MILES = 1
COUNTRIES = ("US", "CA")
# The forecast covers 16 days, and the trip itself needs some of them.
MAX_DAYS_AHEAD = 13
# "Now" in the form is already slightly in the past when it arrives here.
PAST_TOLERANCE = timedelta(minutes=5)


class PlaceSearchSerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=100)


def _is_a_number(value: float) -> None:
    if not math.isfinite(value):
        raise serializers.ValidationError("A valid number is required.")


class PlaceSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    lat = serializers.FloatField(min_value=-90, max_value=90, validators=[_is_a_number])
    lon = serializers.FloatField(min_value=-180, max_value=180, validators=[_is_a_number])
    # Only sent, never read: it lets the form check the departure while the user types.
    zone = serializers.SerializerMethodField()

    def validate(self, data: dict) -> dict:
        if country_code(data["lat"], data["lon"]) not in COUNTRIES:
            raise serializers.ValidationError("Choose a place in the US or Canada.")
        return data

    def get_zone(self, place: Place) -> str:
        return local_timezone(place.lat, place.lon).key


class TripSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    # Local time at the origin, without a time zone: 2026-12-28T08:00
    departure = serializers.DateTimeField(input_formats=["%Y-%m-%dT%H:%M"], default_timezone=None)
    load_lb = serializers.IntegerField(min_value=0, max_value=MAX_LOAD_LB)
    interval_miles = serializers.ChoiceField(choices=ALLOWED_INTERVALS_MILES)
    # Only sent after this visitor's browser has uploaded forecasts.
    weather_id = serializers.UUIDField(required=False)

    def validate(self, data: dict) -> dict:
        origin, destination = Place(**data["origin"]), Place(**data["destination"])
        distance = distance_miles((origin.lat, origin.lon), (destination.lat, destination.lon))
        if distance < MIN_TRIP_MILES:
            raise serializers.ValidationError(
                {"destination": ["Destination must be different from the origin."]}
            )
        departure = data["departure"].replace(tzinfo=local_timezone(origin.lat, origin.lon))
        _check_departure(departure)
        return {
            **data,
            "origin": origin,
            "destination": destination,
            "departure": departure,
        }

    def to_trip_request(self) -> TripRequest:
        trip = {name: value for name, value in self.validated_data.items() if name != "weather_id"}
        return TripRequest(**trip)

    def uploaded_weather_id(self) -> str | None:
        weather_id = self.validated_data.get("weather_id")
        return str(weather_id) if weather_id else None


def _check_departure(departure: datetime) -> None:
    now = datetime.now(timezone.utc)
    if departure < now - PAST_TOLERANCE:
        raise serializers.ValidationError({"departure": ["Departure cannot be in the past."]})
    if departure > now + timedelta(days=MAX_DAYS_AHEAD):
        raise serializers.ValidationError(
            {"departure": [f"Departure must be within the next {MAX_DAYS_AHEAD} days."]}
        )
