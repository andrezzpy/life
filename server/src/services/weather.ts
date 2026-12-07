import type { LocationState } from '../settings.js';

export interface WeatherSnapshot {
  temperature: number;
  apparent: number;
  max: number;
  min: number;
  precipitation: number;
  code: number;
  label: string;
  updatedAt: string;
}

interface CacheEntry {
  key: string;
  at: number;
  value: WeatherSnapshot;
}

let cache: CacheEntry | null = null;
const CACHE_MS = 15 * 60 * 1000;
const LOCATION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function weatherLabel(code: number): string {
  return WEATHER_LABELS[code] ?? 'Variable conditions';
}

export function isLocationFresh(location: LocationState | null, maxAgeMs = LOCATION_MAX_AGE_MS): boolean {
  if (!location) return false;
  const updated = new Date(location.updatedAt).getTime();
  return Number.isFinite(updated) && Date.now() - updated <= maxAgeMs;
}

export async function fetchWeather(location: LocationState): Promise<WeatherSnapshot> {
  const key = `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`;
  if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) {
    return cache.value;
  }

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,apparent_temperature,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '1',
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Open-Meteo responded with ${response.status}`);
  }
  const data = await response.json() as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      weather_code?: number;
    };
    daily?: {
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };
  const current = data.current ?? {};
  const daily = data.daily ?? {};
  const code = current.weather_code ?? 0;
  const value: WeatherSnapshot = {
    temperature: current.temperature_2m ?? 0,
    apparent: current.apparent_temperature ?? current.temperature_2m ?? 0,
    max: daily.temperature_2m_max?.[0] ?? current.temperature_2m ?? 0,
    min: daily.temperature_2m_min?.[0] ?? current.temperature_2m ?? 0,
    precipitation: daily.precipitation_probability_max?.[0] ?? 0,
    code,
    label: weatherLabel(code),
    updatedAt: new Date().toISOString(),
  };
  cache = { key, at: Date.now(), value };
  return value;
}
