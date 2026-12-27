import pytest
from django.core.cache import cache

from routing import services
from routing.tomtom import Place, RoutingError

CHICAGO = Place("Chicago, IL", 41.88, -87.63)


class FakeTomTom:
    def __init__(self):
        self.searches = []
        self.error = None

    def search_places(self, query):
        self.searches.append(query)
        if self.error:
            raise self.error
        return [CHICAGO]


@pytest.fixture
def tomtom(monkeypatch):
    fake = FakeTomTom()
    monkeypatch.setattr(services, "tomtom_client", lambda: fake)
    cache.clear()
    return fake


def test_returns_matching_places(client, tomtom):
    response = client.get("/api/places/", {"q": "Chica"})

    assert response.status_code == 200
    assert response.json() == [
        {"name": "Chicago, IL", "lat": 41.88, "lon": -87.63, "zone": "America/Chicago"}
    ]


@pytest.mark.parametrize("params", [{}, {"q": ""}, {"q": "   "}, {"q": "c"}, {"q": "c" * 101}])
def test_bad_input_is_rejected_before_calling_tomtom(client, tomtom, params):
    response = client.get("/api/places/", params)

    assert response.status_code == 400
    assert "q" in response.json()
    assert tomtom.searches == []


def test_repeated_searches_use_the_cache(client, tomtom):
    for query in ["Chicago IL", "  chicago   il "]:
        client.get("/api/places/", {"q": query})

    assert tomtom.searches == ["chicago il"]


def test_tomtom_failure_gives_a_clear_error_and_is_not_cached(client, tomtom):
    tomtom.error = RoutingError("The routing service is not reachable. Try again.")
    response = client.get("/api/places/", {"q": "Chicago"})

    assert response.status_code == 502
    assert response.json() == {"detail": "The routing service is not reachable. Try again."}

    tomtom.error = None
    assert client.get("/api/places/", {"q": "Chicago"}).status_code == 200


def test_only_get_is_allowed(client, tomtom):
    assert client.post("/api/places/").status_code == 405
