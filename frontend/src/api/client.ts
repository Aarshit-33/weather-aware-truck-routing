import { uploadedWeather } from './browserWeather';
import type { Heatmap, Place, Road, Trip, TripRequest, WeatherUpload } from './types';

const BASE_URL = import.meta.env.VITE_API_URL ?? '';

/** An answer the API gave on purpose, with a message that can be shown to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** Messages for single form fields, such as { departure: "..." }. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Resolves when the server is awake and answers. */
export async function checkServer(signal: AbortSignal): Promise<void> {
  await request('/api/health/', { signal });
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  return request(`/api/places/?q=${encodeURIComponent(query)}`, { signal });
}

/** Only the main route, without weather. Much faster than the full comparison. */
export async function findMainRoute(trip: TripRequest, signal: AbortSignal): Promise<Road> {
  return post('/api/main-route/', trip, signal);
}

export async function planTrip(trip: TripRequest, signal: AbortSignal): Promise<Trip> {
  return post('/api/trips/', { ...trip, ...uploadedWeather() }, signal);
}

export async function findHeatmap(trip: TripRequest, signal: AbortSignal): Promise<Heatmap> {
  return post('/api/heatmap/', { ...trip, ...uploadedWeather() }, signal);
}

export async function uploadWeather(weather: WeatherUpload, signal: AbortSignal): Promise<void> {
  await post('/api/weather/', weather, signal);
}

function post<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

async function request<T>(path: string, options: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE_URL + path, options);
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError('The server is not reachable. Check your connection and try again.');
  }
  if (response.ok) return response.json();

  const body = await response.json().catch(() => null);
  if (response.status === 400 && body) {
    throw new ApiError('Check the highlighted fields.', fieldMessages(body));
  }
  throw new ApiError(body?.detail ?? 'Something went wrong on the server. Try again.');
}

function fieldMessages(body: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(body).map(([field, errors]) => [field, firstMessage(errors)]),
  );
}

/** Django nests messages in lists and objects. One message per field is enough. */
function firstMessage(errors: unknown): string {
  if (typeof errors === 'string') return errors;
  if (errors && typeof errors === 'object') return firstMessage(Object.values(errors)[0]);
  return 'This value is not valid.';
}
