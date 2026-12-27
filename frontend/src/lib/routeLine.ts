import type { LinePoint, RiskLevel, Route } from '../api/types';

type Coordinate = [number, number];

export interface RiskStretch {
  risk: RiskLevel;
  coordinates: Coordinate[];
}

/**
 * Cut a route into stretches of one risk level.
 *
 * As in the backend, a checkpoint covers half the distance to its neighbor on each side.
 */
export function riskStretches({ line, checkpoints, miles }: Route): RiskStretch[] {
  const stretches: RiskStretch[] = [];
  let start = 0;
  checkpoints.forEach((checkpoint, index) => {
    const next = checkpoints[index + 1];
    if (next && next.risk === checkpoint.risk) return;

    const end = next ? (checkpoint.miles + next.miles) / 2 : miles;
    stretches.push({ risk: checkpoint.risk, coordinates: sliceLine(line, start, end) });
    start = end;
  });
  return stretches;
}

/** The part of the line between two mile marks. */
export function sliceLine(line: LinePoint[], from: number, to: number): Coordinate[] {
  const inside = line.filter((point) => point[2] > from && point[2] < to);
  return [
    pointAtMile(line, from),
    ...inside.map(([lon, lat]): Coordinate => [lon, lat]),
    pointAtMile(line, to),
  ];
}

/** Find a mile mark on the line, estimating between its two neighbors. */
export function pointAtMile(line: LinePoint[], mile: number): Coordinate {
  return pointAt(line, mile, 2);
}

/** Where the truck is after some seconds of driving. It stays at the end once it arrives. */
export function pointAtSecond(line: LinePoint[], second: number): Coordinate {
  return pointAt(line, second, 3);
}

/** `measure` says what is counted along the line: 2 for miles, 3 for seconds. */
function pointAt(line: LinePoint[], value: number, measure: 2 | 3): Coordinate {
  const index = line.findIndex((point) => point[measure] >= value);
  if (index === 0) return [line[0][0], line[0][1]];
  if (index === -1) return [line[line.length - 1][0], line[line.length - 1][1]];

  const [before, after] = [line[index - 1], line[index]];
  const [lonA, latA] = before;
  const [lonB, latB] = after;
  const share = (value - before[measure]) / (after[measure] - before[measure]);
  return [lonA + (lonB - lonA) * share, latA + (latB - latA) * share];
}

/** The box around all lines: [west, south, east, north]. */
export function boundsOf(lines: LinePoint[][]): [number, number, number, number] {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const line of lines) {
    for (const [lon, lat] of line) {
      west = Math.min(west, lon);
      south = Math.min(south, lat);
      east = Math.max(east, lon);
      north = Math.max(north, lat);
    }
  }
  return [west, south, east, north];
}
