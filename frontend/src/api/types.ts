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
  /** Time zone, such as America/Chicago. */
  zone: string;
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
  /** Set when Open-Meteo refuses Django, so that the browser can get these forecasts. */
  wanted: WantedWeather | null;
}

export interface WantedWeather {
  /** [latitude, longitude] */
  places: [number, number][];
  /** What to ask Open-Meteo for, apart from the places. */
  params: { start_hour: string } & Record<string, string>;
}

export interface WeatherUpload {
  weather_id: string;
  start_hour: string;
  places: [number, number][];
  /** One entry per place, with the names and units of Open-Meteo. */
  hourly: Record<string, (number | null)[]>[];
}

export interface Trip {
  departure: string;
  warnings: string[];
  weather: WeatherProgress;
  recommendation: { route: string | null; reason: string; ranking: string[] };
  /** Last hour of the time slider: 48, or more for longer trips. */
  slider_hours: number;
  routes: Route[];
}

export type HeatLayerName = 'overall' | 'wind' | 'rain' | 'snow';

/** Risk in the area around the routes for every hour of the slider. */
export interface Heatmap {
  weather: WeatherProgress;
  lat_step: number;
  lon_step: number;
  /** Cell centers: [latitude, longitude] */
  cells: [number, number][];
  /** layers[name][hour][cell]: 0 (Low) to 4 (No Travel), null: unknown */
  layers: Record<HeatLayerName, (number | null)[][]>;
}
