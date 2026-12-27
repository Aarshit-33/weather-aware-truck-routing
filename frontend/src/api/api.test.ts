import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, planTrip } from './client';
import { loadWithWeather } from './loadWithWeather';
import type { Trip, TripRequest } from './types';

const REQUEST = {} as TripRequest;
const signal = new AbortController().signal;

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function tripReply(wait: number | null) {
  return reply({ weather: { complete: wait === null, next_load_in_seconds: wait } });
}

const fetchMock = vi.fn<typeof fetch>();

function loadTrip(signal: AbortSignal, onUpdate: (trip: Trip) => void) {
  return loadWithWeather(() => planTrip(REQUEST, signal), signal, onUpdate);
}

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.useRealTimers());

it('keeps loading until the weather is complete', async () => {
  fetchMock
    .mockResolvedValueOnce(tripReply(1))
    .mockResolvedValueOnce(tripReply(30))
    .mockResolvedValueOnce(tripReply(null));
  const updates: Trip[] = [];
  const done = loadTrip(signal, (trip) => updates.push(trip));

  await vi.advanceTimersByTimeAsync(1_000);
  expect(updates).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(29_000);
  expect(updates).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(1_000);

  expect(await done).toBe(true);
  expect(updates).toHaveLength(3);
});

it('stops when the wait is too long', async () => {
  fetchMock.mockResolvedValueOnce(tripReply(3600));

  expect(await loadTrip(signal, () => {})).toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('stops asking after a new search replaces this one', async () => {
  fetchMock.mockResolvedValue(tripReply(5));
  const controller = new AbortController();
  const done = loadTrip(controller.signal, () => {});
  const outcome = done.then(
    () => 'finished',
    () => 'stopped',
  );

  await vi.advanceTimersByTimeAsync(1_000);
  controller.abort();
  expect(await outcome).toBe('stopped');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('turns Django field errors into one message per field', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ departure: ['Departure cannot be in the past.'], origin: { lat: ['Too big.'] } }, 400),
  );

  const error = await planTrip(REQUEST, signal).catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error.fields).toEqual({
    departure: 'Departure cannot be in the past.',
    origin: 'Too big.',
  });
});

it('shows the reason when there is no route', async () => {
  fetchMock.mockResolvedValueOnce(reply({ detail: 'No truck route was found.' }, 422));
  await expect(planTrip(REQUEST, signal)).rejects.toThrow('No truck route was found.');
});

it('explains when the server cannot be reached', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(planTrip(REQUEST, signal)).rejects.toThrow('not reachable');
});
