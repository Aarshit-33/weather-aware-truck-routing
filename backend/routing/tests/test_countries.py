import pytest

from routing.geo import country_code

PARIS = {"name": "Paris", "lat": 48.85, "lon": 2.35}
TIJUANA = {"name": "Tijuana", "lat": 32.5, "lon": -117.0}
ATLANTIC = {"name": "Ocean", "lat": 35.0, "lon": -50.0}


@pytest.mark.parametrize(
    "lat, lon, country",
    [
        (41.88, -87.63, "US"),
        (61.2, -149.9, "US"),
        (21.3, -157.86, "US"),
        (32.71, -117.16, "US"),  # San Diego, close to the border
        (42.33, -83.05, "US"),  # Detroit, across the river from Canada
        (42.30, -83.02, "CA"),  # Windsor
        (47.56, -52.71, "CA"),
        (32.5, -117.0, "MX"),
        (48.85, 2.35, "FR"),
        (35.0, -50.0, None),
    ],
)
def test_finds_the_country(lat, lon, country):
    assert country_code(lat, lon) == country


@pytest.mark.parametrize("field", ["origin", "destination"])
@pytest.mark.parametrize("place", [PARIS, TIJUANA, ATLANTIC])
def test_places_outside_the_us_and_canada_are_rejected(post, tomtom, field, place):
    response = post(**{field: place})

    assert response.status_code == 400
    assert response.json() == {
        field: {"non_field_errors": ["Choose a place in the US or Canada."]}
    }
    assert tomtom.calls == []
