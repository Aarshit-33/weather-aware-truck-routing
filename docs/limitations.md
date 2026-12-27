# Assumptions and limitations

[Back to the README](../README.md)

## What we decided where the brief was open

| Question | Decision |
|---|---|
| Breaks and rest times | Not included. Driving is nonstop, so real long trips take longer. |
| No Travel in the ranking | The brief starts with Severe miles. No Travel is worse, so it comes first. |
| Missing weather | Counts like Severe, so missing data never helps a route to win. |
| Several hazards at once | Marked, but the worst one still sets the level. |
| Average risk | Rounded to one decimal, so that a tiny difference never beats a much shorter time. |
| Trips over 48 hours | The slider goes on until the last truck arrives, up to 96 hours. |
| Weight of the empty truck | 35,000 lb, a typical tractor and trailer. |
| Heavy loads | A warning above 45,000 lb, because truck and load then pass the federal limit of 80,000 lb. Above 80,000 lb of load, the form assumes a typing mistake. |

## Limitations

- **Free weather limit.** Open-Meteo allows 10,000 forecasts a day per internet address. When the
  server's limit is used up, the browser gets the forecasts with the visitor's own limit, enough for
  roughly 25 trips a day. If that is used up too, routes appear without weather and without a recommendation.
- **Limit per minute.** Open-Meteo also allows only 600 forecasts a minute. Several trips in a row can reach
  that. The app then waits until it can continue, usually less than a minute.
- **Weather from the browser cannot be verified.** It is only used for that visitor. See
  [Architecture](architecture.md#when-the-server-gets-no-weather).
- **Forecasts are uncertain**, more so for later days. They cover 16 days, so the end of a long trip
  that starts late can be Unknown.
- **Places within a few miles share a forecast.** Very local weather, such as on a mountain pass, can be missed.
- **The heatmap is coarser than the checkpoints**, especially on long trips. For a decision, use the checkpoints.
- **Very long trips** can take about 30 seconds, because TomTom needs that long.
- **Fewer than three routes** are possible where there are few roads. The app then says so.
- **Ferries** are mentioned, but waiting for one is not included.
- **Truck details** are limited to weight and speed. Height, length and dangerous goods are not considered.
- **US and Canada only.**
- **Credits are counted by IP address.** People in the same office share them, and a restart of the server resets them.

## What could come next

- Rest stops according to the US hours-of-service rules
- Comparing departure times, to find a safer moment to leave
- A shared cache, to run several servers
