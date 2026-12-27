import type { LocalTime } from '../api/types';

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function formatMiles(miles: number): string {
  const digits = miles > 0 && miles < 10 ? 1 : 0;
  return `${miles.toLocaleString('en-US', { maximumFractionDigits: digits })} mi`;
}

const CLOCK = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});

const SHORT_CLOCK = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});

/** Only the day and the time, on two lines for narrow columns. */
export function formatShortTime({ local }: LocalTime): string {
  return SHORT_CLOCK.format(new Date(`${local.slice(0, 19)}Z`)).replace(' ', '\n');
}

/**
 * Show the time on the clock at that place, wherever the user's computer is.
 *
 * The offset is cut off and the rest is read as UTC, so the browser converts nothing.
 */
export function formatLocalTime({ local, zone }: LocalTime): string {
  return `${formatClock(local)} ${zone}`;
}

export function formatClock(local: string): string {
  return CLOCK.format(new Date(`${local.slice(0, 19)}Z`));
}

export function formatPounds(pounds: number): string {
  return `${pounds.toLocaleString('en-US')} lb`;
}

/** The same clock some hours later. It keeps its time zone, also if the clocks change. */
export function hoursLater(time: LocalTime, hours: number): LocalTime {
  const later = new Date(`${time.local.slice(0, 19)}Z`).getTime() + hours * 3_600_000;
  return { ...time, local: new Date(later).toISOString() };
}
