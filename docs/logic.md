# Logic

[Back to the README](../README.md)

## 1. Routes

Django asks TomTom for a truck route and two alternatives. The request includes the departure time,
the total weight (load plus 35,000 lb for the empty truck) and a top speed of 65 mph.

If there are fewer than three, or the trip is over 3,000 miles in a straight line, Django asks for
detours that pass on each side of the direct line. If there is no road at that point, it tries two others.

Code: [`tomtom.py`](../backend/routing/tomtom.py)

## 2. Checkpoints and ETAs

There is a checkpoint at the start, at every 10, 25 or 50 miles, and at the destination.
The ETA is the departure plus TomTom's driving time up to that point.

Code: [`checkpoints.py`](../backend/routing/checkpoints.py)

## 3. The weather on arrival

Open-Meteo reports wind as a reading at the full hour, but rain and snow as the total of the hour before.

**Example:** for an arrival at 1:20 PM, the app uses the wind at 1 PM (the nearest reading) and the
rain and snow of the 2 PM value (which covers 1 to 2 PM).

Code: [`forecast.py`](../backend/routing/forecast.py)

## 4. Risk at a checkpoint

| Risk | Wind (mph) | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|
| Low | under 25 | under 0.10 | under 0.5 |
| Moderate | 25 to 35 | 0.10 to 0.25 | 0.5 to 1 |
| High | 35 to 45 | 0.25 to 0.50 | 1 to 2 |
| Severe | 45 to 55 | 0.50 to 1.00 | 2 to 3 |
| No Travel | 55 or more | over 1.00 | over 3 |

A value on the edge of two levels gets the higher one. Only exactly 1.00 in/hr of rain and 3 in/hr of
snow are still Severe, because the brief says "greater than" for No Travel.

**Heavy loads make wind more dangerous:**

| Wind | Load | Risk |
|---|---|---|
| 35 to 45 mph | over 40,000 lb | Severe instead of High |
| 45 to 55 mph | over 30,000 lb | No Travel instead of Severe |

**The worst of the three sets the risk.** Two or more at Moderate or above are marked as "Multiple
hazards", but do not raise the level. Gusts are shown, but do not count.

If a value is missing, the risk is Unknown, because it could hide something worse.

Code: [`risk.py`](../backend/routing/risk.py)

## 5. Risk of a whole route

![Each checkpoint covers half the distance to its neighbors](images/risk-miles.svg)

The average goes from 0 (all Low) to 4 (all No Travel). Unknown miles are not part of it.

Code: [`route_risk.py`](../backend/routing/route_risk.py)

## 6. The recommendation

The routes are compared from top to bottom. A later rule only matters if all earlier ones are equal.

1. No **No Travel** miles, or else the fewest
2. Fewest **Severe** miles, including Unknown ones
3. Fewest **High** miles
4. Lowest **average risk**, rounded to one decimal
5. Shortest **time**

**Example:** Route A has 20 Severe miles and takes 15 hours. Route B has none and takes 17 hours.
Route B wins at rule 2, and its longer time no longer matters.

If even the best route has a No Travel stretch, the app recommends none and suggests leaving later.

Code: [`recommendation.py`](../backend/routing/recommendation.py)

## 7. The heatmap

A checkpoint shows the weather when the truck is there. The heatmap shows the **whole area at one
moment**, which you pick with the slider. Hour 0 is the departure.

- It covers at least 50 miles to each side of all routes, in cells of about 27 miles. Long trips get
  bigger cells, so there are never more than 300.
- It uses the same risk rules and the same load as the checkpoints.
- The slider covers 48 hours, as in the brief. For longer trips it goes on until the last truck
  arrives, up to 96 hours.
- All hours are loaded at once. Moving the slider only redraws the picture in the browser.

Code: [`heatmap.py`](../backend/routing/heatmap.py), [`heatRaster.ts`](../frontend/src/lib/heatRaster.ts)
