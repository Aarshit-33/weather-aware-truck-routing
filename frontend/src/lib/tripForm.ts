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

/** From top to bottom, so the first error is the first on the page. */
export const FORM_FIELDS = ['origin', 'destination', 'departure', 'load_lb'] as const;
export type FormField = (typeof FORM_FIELDS)[number];
export type FormErrors = Partial<Record<FormField, string>>;

/** Check the form before sending it. Django checks everything again. */
export function validateForm(form: TripForm, now: Date): FormErrors {
  const errors: FormErrors = {
    origin: form.origin ? undefined : 'Choose a place from the list.',
    destination: checkDestination(form),
    departure: checkDeparture(form, now),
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
 * The first and last departure that can be entered, as time on the clock at the origin.
 *
 * Without an origin the time zone is unknown. Then the limits are those of the most
 * western and most eastern zone, so nothing is rejected that could still be right.
 */
export function departureLimits(origin: Place | null, now: Date): { min: string; max: string } {
  const last = new Date(now.getTime() + MAX_DAYS_AHEAD * 24 * 3_600_000);
  return {
    min: clockIn(origin?.zone ?? 'Pacific/Honolulu', now),
    max: clockIn(origin?.zone ?? 'America/St_Johns', last),
  };
}

/** The time there, written like the date field does: 2026-12-28T08:00 */
function clockIn(zone: string, moment: Date): string {
  // Sweden writes dates in this order: 2026-12-28 08:00
  const format = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return format.format(moment).replace(' ', 'T');
}

function checkDeparture({ origin, departure }: TripForm, now: Date): string | undefined {
  if (!departure) return 'Enter a date and time.';
  // Written this way, an earlier time also comes first in the alphabet.
  const { min, max } = departureLimits(origin, now);
  if (departure < min) return 'Departure cannot be in the past.';
  if (departure > max) return `Departure must be within the next ${MAX_DAYS_AHEAD} days.`;
}

/** Whether the load field may contain this text while the user is typing. */
export function isLoadText(text: string): boolean {
  return /^[\d,]*$/.test(text);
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
