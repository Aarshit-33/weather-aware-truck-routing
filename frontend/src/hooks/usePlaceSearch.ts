import { useEffect, useState } from 'react';
import { searchPlaces } from '../api/client';
import type { Place } from '../api/types';

const MIN_LENGTH = 2;
/** Wait for a pause in typing, because the number of free searches is limited. */
const PAUSE_MS = 400;

interface Result {
  query: string;
  places: Place[];
  error: string | null;
}

export function usePlaceSearch(text: string, isActive: boolean) {
  const query = text.trim();
  const [result, setResult] = useState<Result>({ query: '', places: [], error: null });
  const shouldSearch = isActive && query.length >= MIN_LENGTH;

  useEffect(() => {
    if (!shouldSearch) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const places = await searchPlaces(query, controller.signal);
        setResult({ query, places, error: null });
      } catch (error) {
        if (controller.signal.aborted) return;
        setResult({ query, places: [], error: (error as Error).message });
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, shouldSearch]);

  const isCurrent = result.query === query;
  return {
    places: shouldSearch ? result.places : [],
    error: shouldSearch && isCurrent ? result.error : null,
    isLoading: shouldSearch && !isCurrent,
    isTooShort: query.length < MIN_LENGTH,
  };
}
