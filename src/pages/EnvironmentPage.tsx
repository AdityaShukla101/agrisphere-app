import { useEffect, useState, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import {
  formatShortDate,
  formatSourceLabel,
  formatTemp,
  formatTimeLabel,
  tempValue,
} from '../lib/format.ts';
import type { SensorReading, WorkspaceData } from '../types.ts';

interface EnvironmentPageProps {
  data: WorkspaceData;
}

export function EnvironmentPage({ data }: EnvironmentPageProps) {
  const unit = data.user.unitTemp;
  const [selectedFieldId, setSelectedFieldId] = useState<string>(
    data.fields[0] ? String(data.fields[0].id) : '',
  );
  const [range, setRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFieldId && data.fields[0]) {
      setSelectedFieldId(String(data.fields[0].id));
    }
  }, [data.fields, selectedFieldId]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!selectedFieldId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await authFetch(
          `/api/readings?fieldId=${selectedFieldId}&range=${range}`,
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load sensor history.');
        if (active) setReadings(json.readings ?? []);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Load error.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [selectedFieldId, range, data.recentReadings.length]);

  const activeField = data.fields.find((f) => String(f.id) === selectedFieldId);
  const latest = readings[readings.length - 1] ?? (activeField ? data.latestByField[activeField.id] : undefined);

  const chartSeries = useMemo(
    () =>
      readings.map((r) => ({
        label:
          range === '24h'
            ? formatTimeLabel(r.recordedAt)
            : `${formatShortDate(r.recordedAt)} ${formatTimeLabel(r.recordedAt).slice(0, 5)}`,
        airTemp: tempValue(r.airTempC, unit),
        soilTemp: tempValue(r.soilTempC, unit),
        humidity: r.humidityPct,
        moisture: r.soilMoisturePct,
        ph: r.soilPh,
        ec: r.soilEcDsM,
        light: r.lightLux,
        rain: r.rainfallMm ?? 0,
        source: r.source,
      })),
    [readings, range, unit],
  );

  const cards = [
    { label: 'Air temperature', val: formatTemp(latest?.airTempC, unit), target: activeField ? `${activeField.targetTempMin}–${activeField.targetTempMax} °C` : '—' },
    { label: 'Relative humidity', val: latest?.humidityPct !== null && latest?.humidityPct !== undefined ? `${latest.humidityPct.toFixed(1)} %` : '—', target: activeField ? `${activeField.targetHumidityMin}–${activeField.targetHumidityMax} %` : '—' },
    { label: 'Soil moisture', val: latest?.soilMoisturePct !== null && latest?.soilMoisturePct !== undefined ? `${latest.soilMoisturePct.toFixed(1)} %` : '—', target: activeField ? `${activeField.targetMoistureMin}–${activeField.targetMoistureMax} %` : '—' },
    { label: 'Soil temperature', val: formatTemp(latest?.soilTempC, unit), target: 'Root zone depth' },
    { label: 'Soil pH', val: latest?.soilPh !== null && latest?.soilPh !== undefined ? latest.soilPh.toFixed(2) : '—', target: activeField ? `${activeField.targetPhMin}–${activeField.targetPhMax}` : '—' },
    { label: 'Soil EC', val: latest?.soilEcDsM !== null && latest?.soilEcDsM !== undefined ? `${latest.soilEcDsM.toFixed(2)} dS/m` : '—', target: activeField ? `${activeField.targetEcMin}–${activeField.targetEcMax}` : '—' },
    { label: 'Light intensity', val: latest?.lightLux !== null && latest?.lightLux !== undefined ? `${Math.round(latest.lightLux).toLocaleString()} lux` : '—', target: 'Solar sensor' },
    { label: 'Rainfall', val: latest?.rainfallMm !== null && latest?.rainfallMm !== undefined ? `${latest.rainfallMm.toFixed(1)} mm` : '—', target: 'Interval gauge' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            Environmental monitoring
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Real-time and historical readings across all 8 metrics. Source:{' '}
            <strong className="font-medium text-forest-900">
              {formatSourceLabel(latest?.source)}
            </strong>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedFieldId}
            onChange={(e) => setSelectedFieldId(e.target.value)}
            className="rounded-lg border border-[#d6ddd6] bg-white px-3 py-2 text-sm text-forest-950"
          >
            {data.fields.map((f) => {
              const fm = data.farms.find((x) => x.id === f.farmId);
              return (
                <option key={f.id} value={f.id}>
                  {fm?.name} — {f.name}
                </option>
              );
            })}
          </select>

          <div className="flex items-center p-1 bg-stone-200/60 rounded-lg">
            {(['24h', '7d', '30d'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  range === r ? 'bg-white text-forest-950 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* 8 Sensor cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-white border border-[#e3e8e3] rounded-xl p-4">
            <div className="text-xs text-stone-500">{c.label}</div>
            <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-forest-950">
              {c.val}
            </div>
            <div className="mt-1 text-xs text-stone-400">{c.target}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-12 text-center text-sm text-stone-500">
          Loading sensor readings...
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-forest-950 mb-1">
              Temperature & humidity
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              Air vs. soil temperature (°{unit}) and relative humidity (%)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b726d' }} minTickGap={24} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="airTemp" name={`Air Temp (°${unit})`} stroke="#9a6b3e" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="soilTemp" name={`Soil Temp (°${unit})`} stroke="#5c4b3c" strokeWidth={1.8} strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="humidity" name="Humidity (%)" stroke="#2b7052" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-forest-950 mb-1">
              Soil moisture trend
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              Volumetric water content (%) · {formatSourceLabel(latest?.source)}
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b726d' }} minTickGap={24} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="moisture" name="Soil Moisture (%)" stroke="#1f6f54" strokeWidth={2.2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-forest-950 mb-1">
              Soil chemistry (pH & EC)
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              Root-zone pH balance and electrical conductivity (dS/m)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b726d' }} minTickGap={24} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="ph" name="Soil pH" stroke="#358a65" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="ec" name="EC (dS/m)" stroke="#a16207" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-forest-950 mb-1">
              Light intensity & rainfall
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              Measured light exposure (lux) and interval precipitation (mm)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartSeries.slice(-24)} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b726d' }} minTickGap={20} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="light" name="Light (lux)" fill="#5f9c7e" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
