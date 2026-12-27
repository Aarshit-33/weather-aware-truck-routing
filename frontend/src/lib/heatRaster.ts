import type { Heatmap, HeatLayerName } from '../api/types';
import { RISK_COLORS } from './risk';

/** Canvas pixels per grid cell. The map smooths the rest. */
const PIXELS_PER_CELL = 8;
const LEVELS = [
  RISK_COLORS.low,
  RISK_COLORS.moderate,
  RISK_COLORS.high,
  RISK_COLORS.severe,
  RISK_COLORS.no_travel,
].map(toRgb);
const UNKNOWN = toRgb(RISK_COLORS.unknown);

type Corner = [number, number];

/** Everything about the picture that stays the same while the hour changes. */
export interface HeatRaster {
  width: number;
  height: number;
  /** Top left, top right, bottom right, bottom left, as [longitude, latitude]. */
  corners: [Corner, Corner, Corner, Corner];
  /** For every pixel, its 4 surrounding cells (-1: no cell there) and how much each counts. */
  neighbors: Int32Array;
  weights: Float32Array;
}

/** Work out once which cells every pixel is mixed from. */
export function createHeatRaster({ cells, lat_step, lon_step }: Heatmap): HeatRaster {
  const rows = cells.map(([lat]) => Math.round(lat / lat_step));
  const columns = cells.map(([, lon]) => Math.round(lon / lon_step));
  // One empty cell on every side, so that the colors fade out at the edge.
  const top = Math.max(...rows) + 1;
  const bottom = Math.min(...rows) - 1;
  const left = Math.min(...columns) - 1;
  const right = Math.max(...columns) + 1;
  const cellAt = new Map(rows.map((row, cell) => [`${row},${columns[cell]}`, cell]));

  const width = (right - left) * PIXELS_PER_CELL;
  const height = (top - bottom) * PIXELS_PER_CELL;
  const neighbors = new Int32Array(width * height * 4);
  const weights = new Float32Array(width * height * 4);
  const [topY, bottomY] = [toMercator(top * lat_step), toMercator(bottom * lat_step)];

  let slot = 0;
  for (let y = 0; y < height; y++) {
    // The map stretches toward the poles, so pixel rows are not evenly spaced in latitude.
    const lat = fromMercator(topY + ((bottomY - topY) * (y + 0.5)) / height);
    const row = Math.floor(lat / lat_step);
    const rowShare = lat / lat_step - row;
    for (let x = 0; x < width; x++) {
      const position = left + (x + 0.5) / PIXELS_PER_CELL;
      const column = Math.floor(position);
      const columnShare = position - column;
      for (const [r, c, weight] of [
        [row, column, (1 - rowShare) * (1 - columnShare)],
        [row, column + 1, (1 - rowShare) * columnShare],
        [row + 1, column, rowShare * (1 - columnShare)],
        [row + 1, column + 1, rowShare * columnShare],
      ]) {
        neighbors[slot] = cellAt.get(`${r},${c}`) ?? -1;
        weights[slot++] = weight;
      }
    }
  }

  const [west, east] = [left * lon_step, right * lon_step];
  const [north, south] = [top * lat_step, bottom * lat_step];
  return {
    width,
    height,
    corners: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
    neighbors,
    weights,
  };
}

/** The risk of every cell at an hour, which may lie between two hours. NaN: unknown. */
export function valuesAt(heatmap: Heatmap, layer: HeatLayerName, hour: number): Float32Array {
  const hours = heatmap.layers[layer];
  const before = hours[Math.floor(hour)];
  const after = hours[Math.ceil(hour)];
  const share = hour - Math.floor(hour);
  return Float32Array.from(before, (value, cell) => {
    const next = after[cell];
    return value === null || next === null ? NaN : value + (next - value) * share;
  });
}

/** Fill the picture with colors, 4 numbers (red, green, blue, opacity) per pixel. */
export function paintHeat(raster: HeatRaster, values: Float32Array, pixels: Uint8ClampedArray) {
  const { neighbors, weights } = raster;
  for (let slot = 0; slot < neighbors.length; slot += 4) {
    let covered = 0;
    let known = 0;
    let total = 0;
    for (let i = slot; i < slot + 4; i++) {
      if (neighbors[i] === -1) continue;
      covered += weights[i];
      const value = values[neighbors[i]];
      if (Number.isNaN(value)) continue;
      known += weights[i];
      total += weights[i] * value;
    }

    // Missing weather is gray. It must never look like low risk.
    const isKnown = known > 0 && known >= covered / 2;
    const level = isKnown ? total / known : 0;
    const lower = Math.min(Math.floor(level), LEVELS.length - 2);
    for (let channel = 0; channel < 3; channel++) {
      const from = LEVELS[lower][channel];
      const to = LEVELS[lower + 1][channel];
      pixels[slot + channel] = isKnown ? from + (to - from) * (level - lower) : UNKNOWN[channel];
    }
    pixels[slot + 3] = covered * 255;
  }
}

function toRgb(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

function toMercator(lat: number): number {
  return Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
}

function fromMercator(y: number): number {
  return (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;
}
