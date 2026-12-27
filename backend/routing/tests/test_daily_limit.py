import pytest

TRIPS_USED_UP = {"detail": "You have used all 2 trip searches for today. Try again tomorrow."}
PLACES_USED_UP = {"detail": "You have used all 2 place searches for today. Try again tomorrow."}


@pytest.fixture(autouse=True)
def two_credits(settings):
    settings.DAILY_CREDITS = 2


def test_a_visitor_can_search_until_the_credits_are_used_up(post, tomtom):
    assert [post(load_lb=load).status_code for load in (1, 2, 3)] == [200, 200, 429]
    assert post(load_lb=3).json() == TRIPS_USED_UP
    assert len(tomtom.calls) == 2


def test_all_requests_for_one_trip_cost_one_credit(post):
    for _ in range(3):
        for url in ("/api/main-route/", "/api/trips/", "/api/heatmap/"):
            assert post(url).status_code == 200

    assert post(load_lb=1).status_code == 200
    assert post(load_lb=2).status_code == 429


@pytest.mark.parametrize("url", ["/api/main-route/", "/api/trips/", "/api/heatmap/"])
def test_every_trip_address_is_limited(post, url):
    assert [post(url, load_lb=load).status_code for load in (1, 2, 3)] == [200, 200, 429]


def test_a_trip_that_was_already_paid_still_works_afterwards(post):
    assert [post(load_lb=load).status_code for load in (1, 2, 3, 1)] == [200, 200, 429, 200]


def test_mistakes_in_the_form_cost_nothing(post):
    for _ in range(5):
        assert post(load_lb=-1).status_code == 400

    assert post().status_code == 200


def test_place_searches_have_their_own_credits(client, post, tomtom):
    tomtom.search_places = lambda query: []

    def search(text):
        return client.get("/api/places/", {"q": text})

    assert [search(text).status_code for text in ("aa", "bb", " AA ")] == [200, 200, 200]
    assert search("cc").status_code == 429
    assert search("cc").json() == PLACES_USED_UP
    assert post().status_code == 200


def test_every_visitor_has_their_own_credits(client, tomtom):
    tomtom.search_places = lambda query: []

    def search(text, address):
        return client.get("/api/places/", {"q": text}, REMOTE_ADDR=address).status_code

    assert [search(text, "1.1.1.1") for text in ("aa", "bb", "cc")] == [200, 200, 429]
    assert search("cc", "2.2.2.2") == 200


def test_a_made_up_address_gives_no_new_credits(client, tomtom):
    tomtom.search_places = lambda query: []

    codes = [
        client.get("/api/places/", {"q": text}, HTTP_X_FORWARDED_FOR=f"9.9.9.{number}").status_code
        for number, text in enumerate(("aa", "bb", "cc"))
    ]

    assert codes == [200, 200, 429]


def test_the_credits_come_back_the_next_day(post, monkeypatch):
    from datetime import datetime, timedelta

    from routing import daily_limit

    assert [post(load_lb=load).status_code for load in (1, 2, 3)] == [200, 200, 429]

    class Tomorrow(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime.now(tz) + timedelta(days=1)

    monkeypatch.setattr(daily_limit, "datetime", Tomorrow)
    assert post(load_lb=3).status_code == 200
