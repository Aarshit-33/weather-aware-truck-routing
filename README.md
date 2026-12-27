# Weather-Aware Truck Routing

Compares three truck routes and recommends the safest one, using the weather forecast for each
place at the time the truck gets there.

**[Open the live app](https://weather-aware-truck-routing-eight-iota.vercel.app)** (the free server may
need a minute to wake up)

![Boston to Atlanta: the app recommends Route B, which takes an hour longer but avoids the High-risk miles of a storm](docs/images/app.png)

- **Three truck routes** with time, distance and miles at each risk level
- **Checkpoints** every 10, 25 or 50 miles, each with its ETA, weather and risk
- **A clear recommendation** and the reason for it
- **A weather heatmap** around the routes, with a slider for the hours after departure

Built with Django, React, TypeScript, MUI and MapLibre.

## How it works

![The browser talks to Django, which asks TomTom for routes and Open-Meteo for weather](docs/images/system.svg)

![The six steps from a trip to a recommendation, with an example](docs/images/trip.svg)

The weather is not checked for one moment, but for the moment the truck arrives at each checkpoint.
A storm that has passed by then does not count against a route.

| Data | Source | Key |
|---|---|---|
| Places, truck routes, driving times | [TomTom](https://developer.tomtom.com) | Free key |
| Hourly forecast, up to 16 days | [Open-Meteo](https://open-meteo.com) | None |
| Background map | [OpenFreeMap](https://openfreemap.org), from OpenStreetMap | None |

## Run it

You need a free [TomTom API key](https://developer.tomtom.com). Copy `backend/.env.example` to
`backend/.env` and put your key in it. The key stays on the server and is never sent to the browser.

### With Docker

```
docker compose up --build
```

Then open http://localhost:8080.

### Without Docker

You need Python 3.10 or newer and Node 22.12 or newer. Use two terminals.

```
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS and Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python manage.py runserver
```

```
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

### Tests and code style

```
cd backend && python -m pytest && ruff check . && ruff format --check .
cd frontend && npm test && npm run lint
```

The tests use made-up answers from the outside services, so they need no key and no internet.
GitHub runs all of this on every push.

## Good to know

- Driving is **nonstop**, without breaks or legal rest times.
- Missing weather is shown as **Unknown** and counts like Severe, so it never makes a route look safer.
- The weather service is free up to a daily limit. If the server has used up its limit, **your browser
  gets the forecasts instead**, with your own limit of roughly 25 trips a day.
- It is a planning aid, not a replacement for official warnings and road closures.

## Read more

| Page | What it covers |
|---|---|
| [Logic](docs/logic.md) | Risk rules, ETAs, risk miles, the recommendation and the heatmap |
| [Architecture](docs/architecture.md) | API, caching, limits, input checks and where to find what in the code |
| [Assumptions and limitations](docs/limitations.md) | What we decided where the brief was open, and what is missing |
| [Deployment](docs/deployment.md) | Putting it online with Render and Vercel |
