import uuid
from datetime import datetime, timedelta, timezone

import pytest

from routing.browser_weather import MAX_UPLOAD_BYTES

ME, SOMEONE_ELSE = str(uuid.uuid4()), str(uuid.uuid4())
SERIES = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall")


def calm(hours=121, **changes):
    return {
        name: [5] * hours if name.startswith("wind") else [0] * hours for name in SERIES
    } | changes


@pytest.fixture
def upload(client):
    def send(wanted=None, hourly=None, **changes):
        wanted = wanted or {
            "places": [[41.9, -87.6]],
            "params": {"start_hour": f"{datetime.now(timezone.utc):%Y-%m-%dT00:00}"},
        }
        body = {
            "weather_id": ME,
            "start_hour": wanted["params"]["start_hour"],
            "places": wanted["places"],
            "hourly": hourly or [calm()] * len(wanted["places"]),
            **changes,
        }
        return client.post("/api/weather/", body, content_type="application/json")

    return send


def test_the_browser_can_help_when_the_server_is_refused(post, open_meteo, upload):
    open_meteo.busy = True
    before = post().json()
    assert before["recommendation"]["route"] is None

    wanted = before["weather"]["wanted"]
    assert len(wanted["places"]) == before["weather"]["total_places"]
    assert wanted["params"]["wind_speed_unit"] == "mph"
    assert upload(wanted).json() == {"saved": len(wanted["places"])}

    after = post(weather_id=ME).json()
    assert after["weather"]["complete"]
    assert after["weather"]["wanted"] is None
    assert after["recommendation"]["route"] == "Route A"
    # The upload was for the whole trip, so nothing is left to ask.
    assert open_meteo.places == []


def test_the_risk_is_calculated_from_the_uploaded_weather(post, open_meteo, upload):
    open_meteo.busy = True
    wanted = post().json()["weather"]["wanted"]
    upload(wanted, [calm(wind_speed_10m=[38] * 121)] * len(wanted["places"]))

    trip = post(weather_id=ME, load_lb=42_000).json()
    assert {c["risk"] for route in trip["routes"] for c in route["checkpoints"]} == {"severe"}


def test_uploaded_weather_is_never_used_for_someone_else(post, open_meteo, upload):
    open_meteo.busy = True
    upload(post().json()["weather"]["wanted"])

    assert post(weather_id=SOMEONE_ELSE).json()["weather"]["loaded_places"] == 0
    assert post().json()["weather"]["loaded_places"] == 0


def test_our_own_forecasts_win_over_uploaded_ones(post, open_meteo, upload):
    open_meteo.busy = True
    wanted = post().json()["weather"]["wanted"]
    upload(wanted, [calm(wind_speed_10m=[60] * 121)] * len(wanted["places"]))

    open_meteo.busy = False
    post()  # Someone else's trip fills the shared cache.
    assert post(weather_id=ME).json()["recommendation"]["route"]


def test_the_heatmap_uses_uploaded_weather_too(post, open_meteo, upload):
    open_meteo.busy = True
    heatmap = "/api/heatmap/"
    upload(post(heatmap).json()["weather"]["wanted"])

    assert post(heatmap, weather_id=ME).json()["weather"]["complete"]


def test_nothing_is_wanted_while_the_server_gets_its_own_weather(post):
    assert post().json()["weather"]["wanted"] is None


def test_missing_values_become_unknown(post, open_meteo, upload):
    open_meteo.busy = True
    wanted = post().json()["weather"]["wanted"]
    assert upload(wanted, [calm(rain=[None] * 121)] * len(wanted["places"])).status_code == 200

    trip = post(weather_id=ME).json()
    assert trip["routes"][0]["checkpoints"][0]["risk"] == "unknown"


@pytest.mark.parametrize(
    "changes",
    [
        {"hourly": [calm(wind_speed_10m=[-1] * 121)]},
        {"hourly": [calm(wind_speed_10m=[900] * 121)]},
        {"hourly": [calm(rain=["a lot"] * 121)]},
        {"hourly": [calm(rain=[0] * 5)]},
        {"hourly": [calm(hours=122)]},
        {"hourly": [calm(hours=0)]},
        {"hourly": [{"rain": [0]}]},
        {"hourly": ["storm"]},
        {"hourly": [calm(), calm()]},
        {"places": [[95, 0]]},
        {"places": [[41, None]]},
        {"places": ["Chicago"]},
        {"places": [[1, 2, 3]]},
        {"places": [[41, -87]] * 301},
        {"places": []},
        {"start_hour": "2026-01-01T00:00"},
        {"start_hour": "tomorrow"},
        {"weather_id": "me"},
    ],
)
def test_impossible_uploads_are_rejected(upload, changes):
    assert upload(**changes).status_code == 400


def test_huge_uploads_are_rejected_unread(client):
    body = "x" * (MAX_UPLOAD_BYTES + 1)
    response = client.post("/api/weather/", body, content_type="application/json")

    assert response.status_code == 413


def test_uploads_are_limited(upload, settings):
    settings.DAILY_CREDITS = 1
    start = {"start_hour": f"{datetime.now(timezone.utc) + timedelta(days=1):%Y-%m-%dT00:00}"}

    assert upload().status_code == 200
    assert upload({"places": [[42, -88]], "params": start}).status_code == 429
