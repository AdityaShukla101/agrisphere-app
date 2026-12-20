import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import type { PageRoute, WorkspaceData } from '../types.ts';
import {
  averageMetric,
  evaluateFieldHealth,
  formatRelativeTime,
  formatSourceLabel,
  formatTemp,
  formatTimeLabel,
  tempValue,
} from '../lib/format.ts';

interface DashboardPageProps {
  data: WorkspaceData;
  onNavigate: (route: PageRoute) => void;
  onOpenFarm: (farmId: number) => void;
}

export function DashboardPage({ data, onNavigate, onOpenFarm }: DashboardPageProps) {
  const unit = data.user.unitTemp;

  const latestReadings = useMemo(
    () => Object.values(data.latestByField),
    [data.latestByField],
  );

  const onlineDevices = data.devices.filter((d) => d.status === 'online').length;
  const warningDevices = data.devices.filter((d) => d.status === 'warning').length;
  const offlineDevices = data.devices.filter((d) => d.status === 'offline').length;
  const activeAlerts = data.alerts.filter((a) => a.status === 'active');

  const avgAirTemp = averageMetric(latestReadings, 'airTempC');
  const avgHumidity = averageMetric(latestReadings, 'humidityPct');
  const avgMoisture = averageMetric(latestReadings, 'soilMoisturePct');
  const avgSoilTemp = averageMetric(latestReadings, 'soilTempC');
  const avgPh = averageMetric(latestReadings, 'soilPh');
  const avgEc = averageMetric(latestReadings, 'soilEcDsM');
  const avgLight = averageMetric(latestReadings, 'lightLux');
  const totalRain24h = data.recentReadings.reduce((sum, r) => sum + (r.rainfallMm ?? 0), 0);

  const hasSimulated = latestReadings.some((r) => r.source === 'simulated');

  const overallHealth = useMemo(() => {
    const statuses = data.fields.map((f) => evaluateFieldHealth(f, data.latestByField[f.id]).label);
    if (statuses.includes('Critical') || offlineDevices > 0) {
      return { label: 'Needs attention', detail: `${activeAlerts.length} active alert(s)` };
    }
    if (statuses.includes('Attention') || warningDevices > 0) {
      return { label: 'Watch closely', detail: 'Minor parameter drift detected' };
    }
    return { label: 'Healthy', detail: 'All tracked fields within targets' };
  }, [data.fields, data.latestByField, offlineDevices, warningDevices, activeAlerts.length]);

  // Build 24h chart series averaging across fields per timestamp bucket
  const chartData = useMemo(() => {
    const buckets = new Map<
      string,
      { ts: string; tempSum: number; tempN: number; moistSum: number; moistN: number; humSum: number; humN: number }
    >();
    const sorted = [...data.recentReadings].sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime(),
    );
    for (const r of sorted) {
      const key = r.recordedAt.slice(0, 13);
      const b = buckets.get(key) ?? {
        ts: r.recordedAt,
        tempSum: 0,
        tempN: 0,
        moistSum: 0,
        moistN: 0,
        humSum: 0,
        humN: 0,
      };
      if (r.airTempC !== null) {
        b.tempSum += r.airTempC;
        b.tempN += 1;
      }
      if (r.soilMoisturePct !== null) {
        b.moistSum += r.soilMoisturePct;
        b.moistN += 1;
      }
      if (r.humidityPct !== null) {
        b.humSum += r.humidityPct;
        b.humN += 1;
      }
      buckets.set(key, b);
    }
    return Array.from(buckets.values()).map((b) => ({
      time: formatTimeLabel(b.ts),
      temp: b.tempN ? tempValue(b.tempSum / b.tempN, unit) : null,
      moisture: b.moistN ? Number((b.moistSum / b.moistN).toFixed(1)) : null,
      humidity: b.humN ? Number((b.humSum / b.humN).toFixed(1)) : null,
    }));
  }, [data.recentReadings, unit]);

  const metrics = [
    { label: 'Air temperature', value: formatTemp(avgAirTemp, unit), sub: 'Canopy average' },
    { label: 'Air humidity', value: avgHumidity !== null ? `${avgHumidity.toFixed(1)} %` : '—', sub: 'Relative humidity' },
    { label: 'Soil moisture', value: avgMoisture !== null ? `${avgMoisture.toFixed(1)} %` : '—', sub: 'Root-zone VWC' },
    { label: 'Soil temperature', value: formatTemp(avgSoilTemp, unit), sub: '15 cm depth' },
    { label: 'Soil pH', value: avgPh !== null ? avgPh.toFixed(2) : '—', sub: 'Acidity balance' },
    { label: 'Electrical conductivity', value: avgEc !== null ? `${avgEc.toFixed(2)} dS/m` : '—', sub: 'Salinity & nutrients' },
    { label: 'Light intensity', value: avgLight !== null ? `${Math.round(avgLight).toLocaleString()} lux` : '—', sub: 'Solar irradiance' },
    { label: 'Rainfall (24h)', value: `${totalRain24h.toFixed(1)} mm`, sub: 'Cumulative gauge' },
  ];

  return (
    <div className="space-y-8">
      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            Farm operations overview
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {data.farms.length} farms · {data.fields.length} registered fields ·{' '}
            {hasSimulated ? 'Demonstration readings labeled Simulated' : 'Live telemetry connected'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <span>Ask AI Farm Assistant</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Primary KPI summary row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">Registered farms & fields</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-forest-950">
            {data.farms.length} / {data.fields.length}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {data.farms.reduce((s, f) => s + f.totalAreaHa, 0).toFixed(1)} ha total area
          </div>
        </div>

        <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">Connected IoT devices</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-forest-950">
            {data.devices.length}
          </div>
          <div className="mt-1 text-xs text-stone-500 tabular-nums">
            {onlineDevices} online · {warningDevices} warning · {offlineDevices} offline
          </div>
        </div>

        <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">Overall farm health</div>
          <div className="mt-2 font-display text-xl font-bold text-forest-950">
            {overallHealth.label}
          </div>
          <div className="mt-1 text-xs text-stone-500">{overallHealth.detail}</div>
        </div>

        <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">Active alerts</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-forest-950">
            {activeAlerts.length}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="mt-1 text-xs font-medium text-forest-700 hover:text-forest-900 hover:underline"
          >
            Review alert queue
          </button>
        </div>
      </section>

      {/* 8 Environmental Sensor Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-forest-950">
            Environmental readings
          </h2>
          <span className="text-xs text-stone-500">
            Source: {hasSimulated ? 'Simulated demonstration data' : 'Mixed hardware & simulated'}
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {metrics.map((m) => (
            <div key={m.label} className="bg-white border border-[#e3e8e3] rounded-xl p-4">
              <div className="text-xs text-stone-500">{m.label}</div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-forest-950">
                {m.value}
              </div>
              <div className="mt-1 text-xs text-stone-400">{m.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Chart + Alerts split */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#e3e8e3] rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-forest-950">
                Recent soil moisture & temperature trend
              </h2>
              <p className="text-xs text-stone-500">
                Last 24 hours across active fields · Simulated baseline series
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('environment')}
              className="text-xs font-medium text-forest-700 hover:underline self-start sm:self-auto"
            >
              Open full monitor
            </button>
          </div>
          <div className="h-72 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="moistureFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2b7052" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2b7052" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#9a6b3e" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#9a6b3e" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #d9dfd9',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="moisture"
                    name="Soil moisture (%)"
                    stroke="#2b7052"
                    strokeWidth={2}
                    fill="url(#moistureFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="temp"
                    name={`Air temp (°${unit})`}
                    stroke="#9a6b3e"
                    strokeWidth={2}
                    fill="url(#tempFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-stone-500">
                No readings yet. Trigger a simulated cycle to populate charts.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#e3e8e3] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-forest-950">
              Priority alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-forest-700 hover:underline"
            >
              View all
            </button>
          </div>
          {activeAlerts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-stone-500 py-8 text-center">
              No active alerts across your farms.
            </div>
          ) : (
            <div className="divide-y divide-[#eef1ee] flex-1">
              {activeAlerts.slice(0, 4).map((alert) => (
                <div key={alert.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <AlertTriangle
                      className={`h-3.5 w-3.5 shrink-0 ${
                        alert.severity === 'critical' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    />
                    <span
                      className={`font-semibold capitalize ${
                        alert.severity === 'critical' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span className="text-stone-500 font-mono tabular-nums">
                      {formatRelativeTime(alert.createdAt)}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-forest-950">{alert.title}</div>
                  <p className="text-xs text-stone-600 leading-relaxed">{alert.recommendedAction}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Field summary table */}
      <section className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e8ece8] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-forest-950">
              Field conditions snapshot
            </h2>
            <p className="text-xs text-stone-500">Latest recorded sensor reading per registered field</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('farms')}
            className="text-xs font-medium text-forest-700 hover:underline whitespace-nowrap"
          >
            Manage farms
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#f9faf9] text-xs font-medium text-stone-500 border-b border-[#e8ece8]">
              <tr>
                <th className="text-left px-5 py-3">Field / Crop</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Soil moisture</th>
                <th className="text-right px-4 py-3">Air temp</th>
                <th className="text-right px-4 py-3">Humidity</th>
                <th className="text-right px-4 py-3">pH / EC</th>
                <th className="text-left px-5 py-3">Data source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ee]">
              {data.fields.map((field) => {
                const farm = data.farms.find((fm) => fm.id === field.farmId);
                const r = data.latestByField[field.id];
                const health = evaluateFieldHealth(field, r);
                return (
                  <tr
                    key={field.id}
                    onClick={() => onOpenFarm(field.farmId)}
                    className="hover:bg-[#f7faf8] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-forest-950">{field.name}</div>
                      <div className="text-xs text-stone-500">
                        {farm?.name} · {field.cropType} · {field.growthStage}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div
                        className={`text-xs font-semibold ${
                          health.label === 'Critical'
                            ? 'text-red-700'
                            : health.label === 'Attention'
                              ? 'text-amber-700'
                              : health.label === 'Optimal'
                                ? 'text-forest-700'
                                : 'text-stone-500'
                        }`}
                      >
                        {health.label}
                      </div>
                      <div className="text-xs text-stone-500">{health.note}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-900">
                      {r?.soilMoisturePct !== null && r?.soilMoisturePct !== undefined
                        ? `${r.soilMoisturePct.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-900">
                      {formatTemp(r?.airTempC, unit)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-900">
                      {r?.humidityPct !== null && r?.humidityPct !== undefined
                        ? `${r.humidityPct.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                      {r?.soilPh !== null && r?.soilPh !== undefined ? r.soilPh.toFixed(2) : '—'} /{' '}
                      {r?.soilEcDsM !== null && r?.soilEcDsM !== undefined ? r.soilEcDsM.toFixed(2) : '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-stone-600 whitespace-nowrap">
                      {formatSourceLabel(r?.source)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
