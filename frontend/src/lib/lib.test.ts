import { describe, expect, it } from 'vitest';
import type { Checkpoint, LinePoint, RiskLevel, Route } from '../api/types';
import { formatDuration, formatLocalTime, formatMiles, hoursLater } from './format';
import { boundsOf, pointAtSecond, riskStretches } from './routeLine';
import { toRequest, validateForm, type TripForm } from './tripForm';

const NOW = new Date('2026-12-28T12:00:00Z');
const FORM: TripForm = {
  origin: { name: 'Chicago, IL', lat: 41.88, lon: -87.63 },
  destination: { name: 'Denver, CO', lat: 39.74, lon: -104.98 },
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

  it('only rejects departures that are wrong in every time zone', () => {
    const check = (departure: string) => validateForm({ ...FORM, departure }, NOW).departure;
    expect(check('2026-12-28T01:00')).toMatch(/past/);
    expect(check('2026-12-28T04:30')).toBeUndefined(); // Still ahead in Los Angeles.
    expect(check('2027-01-10T09:00')).toBeUndefined();
    expect(check('2027-01-11T12:00')).toMatch(/13 days/);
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
    const time = { utc: '2026-12-29T05:46:29+00:00', local: '2026-12-28T22:46:29-07:00', zone: 'MST' };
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
      { risk: 'low', coordinates: [[0, 0], [4, 0], [7.5, 0]] },
      { risk: 'high', coordinates: [[7.5, 0], [10, 0]] },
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
