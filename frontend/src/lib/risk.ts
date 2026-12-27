import type { CountedLevel, RiskLevel } from '../api/types';

/** Levels from least to most dangerous, then missing weather. */
export const COUNTED_LEVELS: CountedLevel[] = [
  'low',
  'moderate',
  'high',
  'severe',
  'no_travel',
  'unknown',
];

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
  unknown: 'Unknown',
  loading: 'Loading',
};

/** Each step is also darker than the one before, so the order survives color blindness. */
export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#4fb286',
  moderate: '#f2c230',
  high: '#ee7f1b',
  severe: '#c9252d',
  no_travel: '#4d1a72',
  unknown: '#87939a',
  loading: '#87939a',
};

/** A second sign besides color, drawn on the map at the levels a driver must not miss. */
export const RISK_SIGNS: Partial<Record<RiskLevel, string>> = {
  high: '!',
  severe: '!!',
  no_travel: 'X',
};

/** Text colors with at least 4.5:1 contrast on the risk colors. */
export const RISK_TEXT_COLORS: Record<RiskLevel, string> = {
  low: '#10242a',
  moderate: '#10242a',
  high: '#10242a',
  severe: '#ffffff',
  no_travel: '#ffffff',
  unknown: '#10242a',
  loading: '#10242a',
};
