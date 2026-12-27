import type { Place, TripRequest } from '../api/types';

export const INTERVALS_MILES = [10, 25, 50];
export const MAX_LOAD_LB = 80_000;
const MAX_DAYS_AHEAD = 13;

export interface TripForm {
  origin: Place | null;
  destination: Place | null;
  departure: string;
  load: string;
  interval: number;
}

export type FormField = 'origin' | 'destination' | 'departure' | 'load_lb';
export type FormErrors = Partial<Record<FormField, string>>;

/**
 * Check the form before sending it. Django checks everything again.
 *
 * Fields are listed from top to bottom, so the first error is the first on the page.
 */
export function validateForm(form: TripForm, now: Date): FormErrors {
  const errors: FormErrors = {
    origin: form.origin ? undefined : 'Choose a place from the list.',
    destination: checkDestination(form),
    departure: checkDeparture(form.departure, now),
    load_lb: checkLoad(form.load),
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

export function toRequest(form: TripForm): TripRequest {
  if (!form.origin || !form.destination) throw new Error('The form was not validated.');
  return {
    origin: form.origin,
    destination: form.destination,
    departure: form.departure,
    load_lb: parseLoad(form.load),
    interval_miles: form.interval,
  };
}

function checkDestination({ origin, destination }: TripForm): string | undefined {
  if (!destination) return 'Choose a place from the list.';
  if (origin && origin.lat === destination.lat && origin.lon === destination.lon) {
    return 'Destination must be different from the origin.';
  }
}

/**
 * The time is local to the origin, and the browser doesn't know that time zone.
 * So this only rejects what is wrong in every US and Canadian zone (UTC-10 to UTC-2:30).
 * Django knows the zone and does the exact check.
 */
function checkDeparture(departure: string, now: Date): string | undefined {
  const asUtc = Date.parse(`${departure}Z`);
  if (Number.isNaN(asUtc)) return 'Enter a date and time.';

  const hour = 3_600_000;
  const latest = asUtc + 10 * hour;
  const earliest = asUtc + 2.5 * hour;
  if (latest < now.getTime()) return 'Departure cannot be in the past.';
  if (earliest > now.getTime() + MAX_DAYS_AHEAD * 24 * hour) {
    return `Departure must be within the next ${MAX_DAYS_AHEAD} days.`;
  }
}

function checkLoad(load: string): string | undefined {
  if (!load.trim()) return 'Enter the load weight.';
  const pounds = parseLoad(load);
  if (Number.isNaN(pounds)) return 'Enter a whole number, such as 42,000.';
  if (pounds > MAX_LOAD_LB) return `Enter at most ${MAX_LOAD_LB.toLocaleString('en-US')} lb.`;
}

/** Accepts "42000" and "42,000". Anything else is NaN. */
function parseLoad(load: string): number {
  const text = load.trim();
  return /^(\d+|\d{1,3}(,\d{3})+)$/.test(text) ? Number(text.replaceAll(',', '')) : NaN;
}
