import { describe, expect, it } from 'vitest';
import type { Checkpoint, LinePoint, RiskLevel, Route } from '../api/types';
import {
  formatDuration,
  formatLocalTime,
  formatMiles,
  formatShortTime,
  hoursLater,
} from './format';
import { boundsOf, pointAtSecond, riskStretches } from './routeLine';
import { departureLimits, isLoadText, toRequest, validateForm, type TripForm } from './tripForm';

const NOW = new Date('2026-12-28T12:00:00Z');
const FORM: TripForm = {
  origin: { name: 'Chicago, IL', lat: 41.88, lon: -87.63, zone: 'America/Chicago' },
  destination: { name: 'Denver, CO', lat: 39.74, lon: -104.98, zone: 'America/Denver' },
  departure: '2026-12-29T08:00',
  load: '42,000',
  interval: 25,
};

describe('validateForm', () => {
  it('accepts a complete form', () => {
    expect(validateForm(FORM, NOW)).toEqual({});
    expect(toRequest(FORM)).toMatchObject({ load_lb: 42_000, interval_miles: 25 });
  });

  it('lists every empty field from top to bottom', () => {
    const empty = { origin: null, destination: null, departure: '', load: '', interval: 25 };
    expect(Object.keys(validateForm(empty, NOW))).toEqual([
      'origin',
      'destination',
      'departure',
      'load_lb',
    ]);
  });

  it('rejects the same origin and destination', () => {
    expect(validateForm({ ...FORM, destination: FORM.origin }, NOW)).toHaveProperty('destination');
  });

  it.each(['-5', '12.5', 'heavy', '4,2000', '80,001'])('rejects a load of %s', (load) => {
    expect(validateForm({ ...FORM, load }, NOW)).toHaveProperty('load_lb');
  });

  it.each(['0', '42000', '80,000'])('accepts a load of %s', (load) => {
    expect(validateForm({ ...FORM, load }, NOW)).toEqual({});
  });

  it('checks the departure on the clock at the origin', () => {
    // It is 6:00 AM in Chicago.
    const check = (departure: string) => validateForm({ ...FORM, departure }, NOW).departure;
    expect(check('')).toMatch(/date and time/);
    expect(check('2026-12-28T05:59')).toMatch(/past/);
    expect(check('2026-12-28T06:00')).toBeUndefined();
    expect(check('2027-01-10T06:00')).toBeUndefined();
    expect(check('2027-01-10T06:01')).toMatch(/13 days/);
  });

  it('allows every time that is right in some time zone before an origin is chosen', () => {
    expect(departureLimits(null, NOW)).toEqual({
      min: '2026-12-28T02:00', // Honolulu
      max: '2027-01-10T08:30', // St. John's
    });
  });

  it('keeps letters and signs out of the load field', () => {
    expect(['', '4', '42,', '42,000'].every(isLoadText)).toBe(true);
    expect(['4a', '-5', '12.5', '4e3', '+4', '4 2'].some(isLoadText)).toBe(false);
  });
});

describe('format', () => {
  it('formats durations and miles', () => {
    expect(formatDuration(56_768)).toBe('15h 46m');
    expect(formatDuration(2520)).toBe('42 min');
    expect(formatDuration(3599)).toBe('1h 0m');
    expect(formatMiles(1006.3)).toBe('1,006 mi');
    expect(formatMiles(4.25)).toBe('4.3 mi');
  });

  it('shows the clock at the place, not at the user', () => {
    const time = {
      utc: '2026-12-29T05:46:29+00:00',
      local: '2026-12-28T22:46:29-07:00',
      zone: 'MST',
    };
    expect(formatLocalTime(time)).toBe('Mon, Dec 28, 10:46 PM MST');
  });
});

describe('riskStretches', () => {
  const line: LinePoint[] = [
    [0, 0, 0, 0],
    [4, 0, 40, 2400],
    [10, 0, 100, 6000],
  ];
  const route = (...risks: RiskLevel[]) => {
    const checkpoints = risks.map((risk, i) => ({ risk, miles: (100 * i) / (risks.length - 1) }));
    return { line, miles: 100, checkpoints: checkpoints as Checkpoint[] } as Route;
  };

  it('changes color halfway between checkpoints', () => {
    expect(riskStretches(route('low', 'low', 'high'))).toEqual([
      {
        risk: 'low',
        coordinates: [
          [0, 0],
          [4, 0],
          [7.5, 0],
        ],
      },
      {
        risk: 'high',
        coordinates: [
          [7.5, 0],
          [10, 0],
        ],
      },
    ]);
  });

  it('keeps a route with one level in one piece', () => {
    expect(riskStretches(route('low', 'low', 'low'))).toHaveLength(1);
  });

  it('finds the box around all lines', () => {
    expect(boundsOf([line, [[-3, 5, 0, 0]]])).toEqual([-3, 0, 10, 5]);
  });
});

describe('time slider', () => {
  it('shows the clock at the origin, also past midnight', () => {
    const departure = { utc: '', local: '2026-12-30T12:04:00-08:00', zone: 'PST' };
    expect(formatLocalTime(hoursLater(departure, 0))).toBe('Wed, Dec 30, 12:04 PM PST');
    expect(formatLocalTime(hoursLater(departure, 13))).toBe('Thu, Dec 31, 1:04 AM PST');
    expect(formatShortTime(departure)).toBe('Wed\n12:04 PM');
  });

  it('places the truck by driving time and keeps it at the end after arriving', () => {
    // The first half is slow: 1 hour for 20 miles, then 1 hour for 60 miles.
    const line: LinePoint[] = [
      [0, 40, 0, 0],
      [1, 40, 20, 3600],
      [4, 40, 80, 7200],
    ];
    expect(pointAtSecond(line, 0)).toEqual([0, 40]);
    expect(pointAtSecond(line, 1800)).toEqual([0.5, 40]);
    expect(pointAtSecond(line, 5400)).toEqual([2.5, 40]);
    expect(pointAtSecond(line, 90_000)).toEqual([4, 40]);
  });
});
