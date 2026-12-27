import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, findHeatmap, findMainRoute, planTrip } from '../api/client';
import { loadWithWeather } from '../api/loadWithWeather';
import type { Heatmap, Road, Trip, TripRequest } from '../api/types';

export interface TripState {
  request: TripRequest | null;
  /** Arrives first, without weather, so the driver sees something early. */
  mainRoute: Road | null;
  trip: Trip | null;
  heatmap: Heatmap | null;
  heatmapProblem: string | null;
  /** True until the full comparison arrives. */
  isLoading: boolean;
  error: ApiError | null;
  /** Something the user should know about an early result. */
  notice: string | null;
}

const EMPTY: TripState = {
  request: null,
  mainRoute: null,
  trip: null,
  heatmap: null,
  heatmapProblem: null,
  isLoading: false,
  error: null,
  notice: null,
};

const LIMIT_REACHED =
  'The weather limit for today is used up, so some checkpoints are missing. Try again later.';

const HEATMAP_LIMIT_REACHED = 'The weather limit is used up, so parts of the heatmap are missing.';

/** Loads a trip, then its heatmap, and keeps both up to date while more weather arrives. */
export function useTrip() {
  const [state, setState] = useState<TripState>(EMPTY);
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const search = useCallback(async (request: TripRequest) => {
    current.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    current.current = controller;
    const isReplaced = () => current.current !== controller || signal.aborted;
    const update = (change: Partial<TripState>) =>
      setState((previous) => ({ ...previous, ...change }));
    setState({ ...EMPTY, request, isLoading: true });

    let hasTrip = false;
    const mainRoute = findMainRoute(request, signal).then(
      (road) => update({ mainRoute: road }),
      (error) => {
        // Without a main route there won't be others, so say so now instead of waiting.
        if (!hasTrip) throw error;
      },
    );
    const comparison = loadWithWeather(
      () => planTrip(request, signal),
      signal,
      (trip) => {
        hasTrip = true;
        setState((previous) => ({
          ...previous,
          trip,
          isLoading: false,
          notice: winnerChange(previous.trip, trip) ?? previous.notice,
        }));
      },
    );

    try {
      const [isComplete] = await Promise.all([comparison, mainRoute]);
      if (!isComplete) update({ notice: LIMIT_REACHED });
    } catch (error) {
      if (isReplaced()) return;
      controller.abort();
      const shown = error instanceof ApiError ? error : new ApiError('Something went wrong.');
      setState((previous) =>
        // Routes that are already on screen stay there.
        previous.trip
          ? {
              ...previous,
              notice: `Some weather could not be loaded. ${shown.message}`,
              heatmapProblem: 'The heatmap could not be loaded.',
            }
          : { ...previous, isLoading: false, error: shown },
      );
      return;
    }

    // Afterwards, because both share the same weather limit and the routes matter more.
    try {
      const isComplete = await loadWithWeather(
        () => findHeatmap(request, signal),
        signal,
        (heatmap) => update({ heatmap }),
      );
      if (!isComplete) update({ heatmapProblem: HEATMAP_LIMIT_REACHED });
    } catch {
      if (!isReplaced()) update({ heatmapProblem: 'The heatmap could not be loaded.' });
    }
  }, []);

  return { ...state, search };
}

function winnerChange(before: Trip | null, after: Trip): string | null {
  const old = before?.recommendation.route;
  const now = after.recommendation.route;
  if (!old || old === now) return null;
  return now
    ? `More weather has loaded, and the recommendation changed from ${old} to ${now}.`
    : `More weather has loaded, and ${old} is no longer recommended.`;
}
