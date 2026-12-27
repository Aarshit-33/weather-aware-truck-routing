import { uploadWeather } from './client';
import type { WantedWeather } from './types';
import { LONGEST_WAIT_S, sleep } from './wait';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const PLACES_PER_REQUEST = 100;
const TOO_MANY_REQUESTS = 429;
/** Two trips within a minute can reach the limit per minute, so wait for the next one. */
const MOST_WAITS = 3;

type Hourly = Record<string, (number | null)[]>;

/** Random, so nobody else can use or change the forecasts that this browser uploads. */
const weatherId = crypto.randomUUID?.();
let hasUploaded = false;

/** Added to every trip, so that Django finds the forecasts from this browser. */
export function uploadedWeather(): { weather_id?: string } {
  return hasUploaded ? { weather_id: weatherId } : {};
}

/**
 * Get forecasts for Django, using this visitor's own free limit.
 *
 * Only needed when Open-Meteo refuses Django, because it shares its internet address with
 * other apps. Returns false if Open-Meteo refuses this visitor as well.
 */
export async function getWeatherForServer(
  { places, params }: WantedWeather,
  signal: AbortSignal,
): Promise<boolean> {
  if (!weatherId) return false;
  try {
    const batches = [];
    for (let i = 0; i < places.length; i += PLACES_PER_REQUEST) {
      batches.push(fetchForecasts(places.slice(i, i + PLACES_PER_REQUEST), params, signal));
    }
    const hourly = (await Promise.all(batches)).flat();
    const { start_hour } = params;
    await uploadWeather({ weather_id: weatherId, start_hour, places, hourly }, signal);
    hasUploaded = true;
    return true;
  } catch (error) {
    if (signal.aborted) throw error;
    return false;
  }
}

async function fetchForecasts(
  places: WantedWeather['places'],
  params: WantedWeather['params'],
  signal: AbortSignal,
): Promise<Hourly[]> {
  const query = new URLSearchParams({
    ...params,
    latitude: places.map(([latitude]) => latitude).join(),
    longitude: places.map(([, longitude]) => longitude).join(),
  });
  let response = await fetch(`${FORECAST_URL}?${query}`, { signal });
  for (let waits = 0; response.status === TOO_MANY_REQUESTS && waits < MOST_WAITS; waits++) {
    const seconds = Number(response.headers.get('Retry-After') ?? 60);
    if (!(seconds <= LONGEST_WAIT_S)) break;
    await sleep(seconds * 1000, signal);
    response = await fetch(`${FORECAST_URL}?${query}`, { signal });
  }
  if (!response.ok) throw new Error(`Open-Meteo answered with error ${response.status}`);

  const answer: { hourly: Hourly } | { hourly: Hourly }[] = await response.json();
  // Django already knows the hours, so leaving them out makes the upload smaller.
  return [answer].flat().map(({ hourly: { time: _, ...series } }) => series);
}
