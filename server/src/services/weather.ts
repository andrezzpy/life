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
  0: 'Sereno',
  1: 'Prevalentemente sereno',
  2: 'Parzialmente nuvoloso',
  3: 'Nuvoloso',
  45: 'Nebbia',
  48: 'Nebbia con brina',
  51: 'Pioviggine leggera',
  53: 'Pioviggine',
  55: 'Pioviggine intensa',
  56: 'Pioviggine gelata',
  57: 'Pioviggine gelata intensa',
  61: 'Pioggia leggera',
  63: 'Pioggia',
  65: 'Pioggia intensa',
  66: 'Pioggia gelata',
  67: 'Pioggia gelata intensa',
  71: 'Neve leggera',
  73: 'Neve',
  75: 'Neve intensa',
  77: 'Granelli di neve',
  80: 'Rovesci leggeri',
  81: 'Rovesci',
  82: 'Rovesci intensi',
  85: 'Rovesci di neve',
  86: 'Rovesci di neve intensi',
  95: 'Temporale',
  96: 'Temporale con grandine',
  99: 'Temporale forte con grandine',
};

export function weatherLabel(code: number): string {
  return WEATHER_LABELS[code] ?? 'Condizioni variabili';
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
    timezone: 'Europe/Rome',
    forecast_days: '1',
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Open-Meteo ha risposto ${response.status}`);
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
