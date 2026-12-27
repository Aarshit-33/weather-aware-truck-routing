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
 * Calls `onUpdate` with every result. Returns true if the last one is complete.
 */
export async function loadWithWeather<T extends { weather: WeatherProgress }>(
  ask: () => Promise<T>,
  signal: AbortSignal,
  onUpdate: (result: T) => void,
): Promise<boolean> {
  for (;;) {
    const result = await ask();
    onUpdate(result);

    const wait = result.weather.next_load_in_seconds;
    if (wait === null) return true;
    if (!isStillLoading(result.weather)) return false;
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
