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
      notify('La geolocalizzazione non è disponibile in questo browser', 'error');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async position => {
        try {
          await api.weather.setLocation(position.coords.latitude, position.coords.longitude);
          await onRefresh();
          notify('Posizione aggiornata', 'success');
        } catch (caught) {
          notify(caught instanceof ApiError ? caught.message : 'Posizione non salvata', 'error');
        } finally {
          setBusy(false);
        }
      },
      error => {
        setBusy(false);
        notify(
          error.code === error.PERMISSION_DENIED
            ? 'Permesso posizione negato dal browser'
            : 'Impossibile ottenere la posizione',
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
          Meteo
        </h2>
        {weather.configured ? (
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={updateLocation}
            disabled={busy}
            aria-label="Aggiorna posizione meteo"
            title="Aggiorna posizione"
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
              <p className="m-0 text-[10.5px] text-[var(--muted)]">Percepita</p>
              <p className="m-0 mt-0.5 text-[12.5px] font-semibold">{Math.round(data.apparent)}°</p>
            </div>
            <div>
              <p className="m-0 text-[10.5px] text-[var(--muted)]">Pioggia</p>
              <p className="m-0 mt-0.5 text-[12.5px] font-semibold">{data.precipitation}%</p>
            </div>
          </div>
          <p className="mt-3 text-[10.5px] text-[var(--muted)]">
            Aggiornato {formatRelative(data.updatedAt)}
          </p>
        </div>
      ) : (
        <div className="py-1">
          <p className="m-0 text-[13px] leading-relaxed text-[var(--muted)]">
            {weather.stale
              ? 'La posizione salvata ha più di 7 giorni. Aggiornala per riattivare il meteo.'
              : 'Attiva la posizione dal browser per vedere il meteo di oggi.'}
          </p>
          <button type="button" className="btn btn-secondary mt-3" onClick={updateLocation} disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
            {weather.stale ? 'Aggiorna posizione' : 'Attiva meteo'}
          </button>
          <p className="mt-2 text-[10.5px] text-[var(--muted)]">
            La posizione viene usata solo per il meteo e scartata dopo 7 giorni.
          </p>
        </div>
      )}
    </section>
  );
}
