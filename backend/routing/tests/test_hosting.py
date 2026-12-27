SITE = "https://trucks.example"


def test_health_check_answers_without_costing_credits(client, settings):
    settings.DAILY_CREDITS = 0

    assert client.get("/api/health/").json() == {"status": "ok"}


def test_only_our_own_website_may_call_the_api_from_a_browser(client, settings):
    settings.CORS_ALLOWED_ORIGINS = [SITE]

    ours = client.get("/api/health/", HTTP_ORIGIN=SITE)
    other = client.get("/api/health/", HTTP_ORIGIN="https://other.example")

    assert ours["Access-Control-Allow-Origin"] == SITE
    assert "Access-Control-Allow-Origin" not in other


def test_an_unknown_host_name_is_rejected(client):
    assert client.get("/api/health/", HTTP_HOST="other.example").status_code == 400
