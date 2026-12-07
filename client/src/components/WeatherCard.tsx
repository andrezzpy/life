import { useState } from 'react';
import { CloudSun, Loader2, MapPin, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../api';
import type { DashboardData } from '../types';
import { formatRelative } from '../lib/format';
import { useToast } from './Toast';

interface WeatherCardProps {
  weather: DashboardData['weather'];
  onRefresh: () => Promise<void> | void;
}

export function WeatherCard({ weather, onRefresh }: WeatherCardProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);

  function updateLocation() {
    if (!navigator.geolocation) {
      notify('Geolocation is not available in this browser', 'error');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async position => {
        try {
          await api.weather.setLocation(position.coords.latitude, position.coords.longitude);
          await onRefresh();
          notify('Location updated', 'success');
        } catch (caught) {
          notify(caught instanceof ApiError ? caught.message : 'Location not saved', 'error');
        } finally {
          setBusy(false);
        }
      },
      error => {
        setBusy(false);
        notify(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission denied by the browser'
            : 'Unable to get your location',
          'error',
        );
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 10 * 60 * 1000 },
    );
  }

  const data = weather.data;
  return (
    <section className="glass-card card-pad" aria-labelledby="weather-title">
      <div className="card-header">
        <h2 id="weather-title" className="card-title">
          <CloudSun size={17} aria-hidden="true" />
          Weather
        </h2>
        {weather.configured ? (
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={updateLocation}
            disabled={busy}
            aria-label="Refresh weather location"
            title="Refresh location"
          >
            {busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
          </button>
        ) : null}
      </div>

      {data ? (
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="m-0 text-[13px] font-medium text-[var(--muted)]">{data.label}</p>
              <p className="weather-temp mt-1">{Math.round(data.temperature)}°</p>
            </div>
            <div className="rounded-2xl bg-[var(--accent-soft)] p-3 text-[var(--accent)]" aria-hidden="true">
              <CloudSun size={27} strokeWidth={1.6} />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--line)] pt-3 text-center">
            <div>
              <p className="m-0 text-[10.5px] text-[var(--muted)]">Min / max</p>
              <p className="m-0 mt-0.5 text-[12.5px] font-semibold">{Math.round(data.min)}° / {Math.round(data.max)}°</p>
            </div>
            <div>
              <p className="m-0 text-[10.5px] text-[var(--muted)]">Feels like</p>
              <p className="m-0 mt-0.5 text-[12.5px] font-semibold">{Math.round(data.apparent)}°</p>
            </div>
            <div>
              <p className="m-0 text-[10.5px] text-[var(--muted)]">Rain</p>
              <p className="m-0 mt-0.5 text-[12.5px] font-semibold">{data.precipitation}%</p>
            </div>
          </div>
          <p className="mt-3 text-[10.5px] text-[var(--muted)]">
            Updated {formatRelative(data.updatedAt)}
          </p>
        </div>
      ) : (
        <div className="py-1">
          <p className="m-0 text-[13px] leading-relaxed text-[var(--muted)]">
            {weather.stale
              ? 'The saved location is more than 7 days old. Refresh it to reactivate weather.'
              : "Enable location from your browser to see today's weather."}
          </p>
          <button type="button" className="btn btn-secondary mt-3" onClick={updateLocation} disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
            {weather.stale ? 'Refresh location' : 'Enable weather'}
          </button>
          <p className="mt-2 text-[10.5px] text-[var(--muted)]">
            Location is used only for weather and discarded after 7 days.
          </p>
        </div>
      )}
    </section>
  );
}
