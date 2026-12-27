import { describe, expect, it } from 'vitest';
import type { Heatmap } from '../api/types';
import { createHeatRaster, paintHeat, valuesAt } from './heatRaster';

/** Three cells in a row, west to east, with one value per hour and cell. */
function heatmap(...hours: (number | null)[][]): Heatmap {
  const cells: [number, number][] = [
    [40, -100],
    [40, -99.5],
    [40, -99],
  ];
  const layers = { overall: hours, wind: hours, rain: hours, snow: hours };
  return { cells, lat_step: 0.4, lon_step: 0.5, layers } as Heatmap;
}

/** The color at a place, as [red, green, blue, opacity]. */
function colorAt(map: Heatmap, lon: number, hour = 0) {
  const raster = createHeatRaster(map);
  const pixels = new Uint8ClampedArray(raster.width * raster.height * 4);
  paintHeat(raster, valuesAt(map, 'overall', hour), pixels);
  const [west, east] = [raster.corners[0][0], raster.corners[1][0]];
  const x = Math.min(Math.floor(((lon - west) / (east - west)) * raster.width), raster.width - 1);
  const slot = (Math.floor(raster.height / 2) * raster.width + x) * 4;
  return Array.from(pixels.slice(slot, slot + 4));
}

function expectColor(actual: number[], hex: string) {
  const wanted = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  // Pixel centers are slightly beside cell centers, so allow a small difference.
  wanted.forEach((value, i) => expect(Math.abs(actual[i] - value)).toBeLessThan(16));
}

describe('heat raster', () => {
  it('covers the cells plus one step on every side', () => {
    const [topLeft, , bottomRight] = createHeatRaster(heatmap([0, 0, 0])).corners;
    expect(topLeft[0]).toBeCloseTo(-100.5);
    expect(topLeft[1]).toBeCloseTo(40.4);
    expect(bottomRight[0]).toBeCloseTo(-98.5);
    expect(bottomRight[1]).toBeCloseTo(39.6);
  });

  it('puts the color of each level at its own cell', () => {
    const map = heatmap([0, 0, 4]);
    expectColor(colorAt(map, -100), '#4fb286');
    expectColor(colorAt(map, -99), '#4d1a72');
  });

  it('mixes levels between cells: halfway from low to high is moderate', () => {
    expectColor(colorAt(heatmap([0, 2, 2]), -99.75), '#f2c230');
  });

  it('shows missing weather as gray, not as low risk', () => {
    expectColor(colorAt(heatmap([null, null, 0]), -100), '#87939a');
  });

  it('fades out at the edge', () => {
    expect(colorAt(heatmap([3, 3, 3]), -100.49)[3]).toBeLessThan(30);
    expect(colorAt(heatmap([3, 3, 3]), -99.5)[3]).toBeGreaterThan(200);
  });

  it('glides between two hours', () => {
    const map = heatmap([0, 0, null], [2, 4, 1]);
    expect([...valuesAt(map, 'overall', 0.5)]).toEqual([1, 2, NaN]);
    expect([...valuesAt(map, 'overall', 1)]).toEqual([2, 4, 1]);
  });
});
