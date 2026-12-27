/** The JSON sent to and received from the Django API. */

export type RiskLevel =
  | 'low'
  | 'moderate'
  | 'high'
  | 'severe'
  | 'no_travel'
  | 'unknown'
  | 'loading';

/** Levels that a stretch of road can be counted under. */
export type CountedLevel = Exclude<RiskLevel, 'loading'>;

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface TripRequest {
  origin: Place;
  destination: Place;
  /** Local time at the origin, without a time zone: 2026-12-28T08:00 */
  departure: string;
  load_lb: number;
  interval_miles: number;
}

export interface LocalTime {
  utc: string;
  local: string;
  zone: string;
}

export interface ArrivalWeather {
  wind: { mph: number | null; risk: CountedLevel };
  rain: { in_per_hr: number | null; risk: CountedLevel };
  snow: { in_per_hr: number | null; risk: CountedLevel };
  gusts_mph: number | null;
  hazards: string[];
  multiple_hazards: boolean;
}

export interface Checkpoint {
  lat: number;
  lon: number;
  miles: number;
  eta: LocalTime;
  speed_mph: number | null;
  risk: RiskLevel;
  /** null while the weather is still loading. */
  weather: ArrivalWeather | null;
}

/** [longitude, latitude, miles from the start, driving seconds from the start] */
export type LinePoint = [number, number, number, number];

/** A route before its weather is known. */
export interface Road {
  name: string;
  miles: number;
  drive_seconds: number;
  average_speed_mph: number | null;
  arrival: LocalTime;
  has_ferry: boolean;
  line: LinePoint[];
}

export interface Route extends Road {
  average_risk: number | null;
  miles_by_level: Record<CountedLevel, number>;
  checkpoints: Checkpoint[];
}

export interface WeatherProgress {
  complete: boolean;
  loaded_places: number;
  total_places: number;
  next_load_in_seconds: number | null;
}

export interface Trip {
  departure: string;
  warnings: string[];
  weather: WeatherProgress;
  recommendation: { route: string | null; reason: string; ranking: string[] };
  routes: Route[];
}

export type HeatLayerName = 'overall' | 'wind' | 'rain' | 'snow';

/** Risk in the area around the routes for hours 0 to 48. */
export interface Heatmap {
  weather: WeatherProgress;
  lat_step: number;
  lon_step: number;
  /** Cell centers: [latitude, longitude] */
  cells: [number, number][];
  /** layers[name][hour][cell]: 0 (Low) to 4 (No Travel), null: unknown */
  layers: Record<HeatLayerName, (number | null)[][]>;
}
