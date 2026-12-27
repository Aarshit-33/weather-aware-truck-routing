import { beforeEach, expect, it, vi } from 'vitest';
import { planTrip } from './client';
import { loadWithWeather } from './loadWithWeather';
import type { Trip, TripRequest, WantedWeather } from './types';

const signal = new AbortController().signal;
const places = Array.from({ length: 150 }, (_, i): [number, number] => [40 + i / 10, -90]);
const params = { start_hour: '2026-12-28T00:00', wind_speed_unit: 'mph' };
const HOURS_TO_WAIT = 50_000;

const refused = {
  loaded_places: 0,
  next_load_in_seconds: HOURS_TO_WAIT,
  wanted: { places, params },
};
const complete = { loaded_places: 150, next_load_in_seconds: null, wanted: null };

const fetchMock = vi.fn<typeof fetch>();
let openMeteoStatus = 200;
/** How often Open-Meteo is busy before it answers, and how long it asks to wait. */
let busy = { times: 0, seconds: '50000' };
/** What Django answers to every next trip request. */
let answers: { next_load_in_seconds: number | null; wanted: WantedWeather | null }[] = [];

function sentTo(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes(path));
}

beforeEach(() => {
  openMeteoStatus = 200;
  busy = { times: 0, seconds: '50000' };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    if (String(url).includes('/api/trips/')) {
      return Response.json({ weather: answers.shift() });
    }
    if (String(url).includes('/api/weather/')) return Response.json({ saved: 150 });
    if (openMeteoStatus === 429 || busy.times-- > 0) {
      return new Response('{}', { status: 429, headers: { 'Retry-After': busy.seconds } });
    }
    const count = new URL(String(url)).searchParams.get('latitude')!.split(',').length;
    const answer = { hourly: { time: [1, 2], rain: [0, 0.1] } };
    return Response.json(Array(count).fill(answer));
  });
  vi.stubGlobal('fetch', fetchMock);
});

function load(updates: Trip[] = []) {
  return loadWithWeather(
    () => planTrip({} as TripRequest, signal),
    signal,
    (trip) => updates.push(trip),
  );
}

it('gets the weather itself when Django is refused', async () => {
  answers = [refused, complete];
  const updates: Trip[] = [];

  expect(await load(updates)).toBe(true);
  // While the browser is getting it, the page shows that the weather is on its way.
  expect(updates.map((trip) => trip.weather.next_load_in_seconds)).toEqual([0, null]);

  expect(sentTo('open-meteo.com')).toHaveLength(2); // 100 places, then 50
  const upload = JSON.parse(String(sentTo('/api/weather/')[0][1]?.body));
  expect(upload.places).toEqual(places);
  expect(upload.hourly).toHaveLength(150);
  expect(upload.hourly[0]).toEqual({ rain: [0, 0.1] });

  const nextTrip = JSON.parse(String(sentTo('/api/trips/')[1][1]?.body));
  expect(nextTrip.weather_id).toBe(upload.weather_id);
});

it('says that the limit is used up when this visitor is refused too', async () => {
  answers = [refused];
  openMeteoStatus = 429;
  const updates: Trip[] = [];

  expect(await load(updates)).toBe(false);
  expect(updates.at(-1)?.weather.next_load_in_seconds).toBe(HOURS_TO_WAIT);
  expect(sentTo('/api/weather/')).toHaveLength(0);
});

it('waits when only the limit per minute is reached', async () => {
  vi.useFakeTimers();
  answers = [refused, complete];
  busy = { times: 2, seconds: '40' };
  const done = load();

  await vi.advanceTimersByTimeAsync(39_000);
  expect(sentTo('/api/weather/')).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await done).toBe(true);
  expect(sentTo('/api/weather/')).toHaveLength(1);
  vi.useRealTimers();
});

it('does not contact Open-Meteo when Django has the weather', async () => {
  answers = [complete];

  expect(await load()).toBe(true);
  expect(sentTo('open-meteo.com')).toHaveLength(0);
});
