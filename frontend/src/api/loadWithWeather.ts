import { getWeatherForServer } from './browserWeather';
import type { WeatherProgress } from './types';

/** Longer waits mean the daily weather limit is used up, so asking again won't help. */
const LONGEST_WAIT_S = 120;

/** Whether more weather is on its way. */
export function isStillLoading({ next_load_in_seconds: wait }: WeatherProgress): boolean {
  return wait !== null && wait <= LONGEST_WAIT_S;
}

/**
 * Ask for something that needs weather, then keep asking until all of the weather is there.
 *
 * If Django cannot get the weather, this browser tries to get it instead.
 *
 * Calls `onUpdate` with every result. Returns true if the last one is complete.
 */
export async function loadWithWeather<T extends { weather: WeatherProgress }>(
  ask: () => Promise<T>,
  signal: AbortSignal,
  onUpdate: (result: T) => void,
): Promise<boolean> {
  let canHelp = true;
  for (;;) {
    const result = await ask();
    const { weather } = result;
    if (weather.wanted && canHelp) {
      onUpdate({ ...result, weather: { ...weather, next_load_in_seconds: 0 } });
      canHelp = await getWeatherForServer(weather.wanted, signal);
      if (canHelp) continue;
    }
    onUpdate(result);

    const wait = weather.next_load_in_seconds;
    if (wait === null) return true;
    if (!isStillLoading(weather)) return false;
    await sleep(wait * 1000, signal);
  }
}

function sleep(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}
