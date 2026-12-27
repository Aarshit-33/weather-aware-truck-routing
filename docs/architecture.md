# Architecture

[Back to the README](../README.md)

## What happens when you search

1. The browser sends **two requests at once**: one for the main route, one for the full comparison.
2. The main route usually arrives first and is shown in gray, without weather.
3. The comparison replaces it, with three routes, checkpoints and a recommendation.
4. The heatmap loads last, because it shares the weather limit with the routes.

A trip that needs more than 300 forecasts gets them in steps. The page shows an early result and asks
again until everything is there. The recommendation can change on the way, and the page says so.

## API

| Request | Answer |
|---|---|
| `GET /api/places/?q=chica` | Up to 5 places with their position and time zone |
| `POST /api/main-route/` | One route, without weather |
| `POST /api/trips/` | Three routes, checkpoints and the recommendation |
| `POST /api/heatmap/` | Risk for every cell and hour |
| `GET /api/health/` | Whether the server is awake |

All three `POST` requests take the same input:

```json
{
  "origin": { "name": "Chicago, IL", "lat": 41.88, "lon": -87.63 },
  "destination": { "name": "Denver, CO", "lat": 39.74, "lon": -104.98 },
  "departure": "2026-12-28T08:00",
  "load_lb": 42000,
  "interval_miles": 25
}
```

The departure is the local time at the origin.

| Status | Meaning |
|---|---|
| 400 | Wrong input, with a message for each field |
| 422 | No truck route between these places |
| 429 | This visitor has no credits left today |
| 502 | TomTom or Open-Meteo did not answer |

## Input checks

The form checks everything while you type. Django checks it all again, because anyone can skip the form:

- Origin and destination: in the US or Canada, at least 1 mile apart
- Departure: not in the past, at most 13 days ahead
- Load: a whole number from 0 to 80,000 lb
- Interval: 10, 25 or 50 miles

Risk, ETAs and the recommendation are always calculated by Django and never taken from a request.

## Limits and caching

| What | Kept for | Why |
|---|---|---|
| Place searches | 24 hours | Places rarely change |
| Routes | 10 minutes | The three requests of a trip share them |
| Forecasts | 30 minutes | Places within a few miles share one |

Each visitor has **200 trip searches and 200 place searches a day**, counted by IP address. A trip
costs one credit, however many requests it takes. Mistakes cost nothing. Only a hash of the address
is kept, in memory, for up to a day.

The cache and the credits live in the memory of one process. The server therefore runs **one process
with several threads**. More processes would need a shared cache, such as Redis.

## Where to find what

| Backend, `backend/routing/` | |
|---|---|
| `views.py`, `serializers.py` | Requests and input checks |
| `services.py` | Connects the logic to the outside services, with caching |
| `trip_planner.py` | Runs the analysis from start to end |
| `checkpoints.py`, `forecast.py`, `risk.py`, `route_risk.py`, `recommendation.py`, `heatmap.py` | The rules, without network calls |
| `tomtom.py`, `open_meteo.py`, `weather_loader.py` | The outside services |
| `daily_limit.py` | Credits per visitor |

| Frontend, `frontend/src/` | |
|---|---|
| `hooks/useTrip.ts` | Loads a trip step by step |
| `components/` | Form, map, table and time panel |
| `lib/` | Form checks, formats and heatmap drawing |
| `api/` | Requests and types |

Only `tomtom.py` and `open_meteo.py` know those services, so another one can replace them without
touching the rules.
