export type WeatherStatus = 'available' | 'too_early' | 'not_applicable' | 'unavailable';

export type WeatherReason =
  'cancelled' | 'past' | 'category' | 'ended' | 'no_location' | 'disabled' | 'beyond_forecast';

export type WeatherCondition = 'clear' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';

export type WeatherConfidence = 'high' | 'medium';

export interface WeatherDay {
  date: string;
  window_start: string;
  window_end: string;
  confidence: WeatherConfidence;
  condition: WeatherCondition | null;
  is_night: boolean;
  temp_min: number;
  temp_max: number;
  feels_min: number | null;
  feels_max: number | null;
  precip_probability_max: number | null;
  precip_mm: number | null;
  gust_max_kmh: number | null;
  uv_max: number | null;
  sunrise: string | null;
  sunset: string | null;
}

export interface EventWeather {
  status: WeatherStatus;
  reason: WeatherReason | null;
  available_from: string | null;
  generated_at: string | null;
  stale: boolean;
  attribution: 'open-meteo';
  days: WeatherDay[];
}

export interface EventWeatherResponse {
  success: boolean;
  data: EventWeather;
}
