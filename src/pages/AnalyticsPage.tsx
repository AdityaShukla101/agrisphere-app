import { useEffect, useState } from 'react';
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
import { Download } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { downloadCsv, formatShortDate, tempValue } from '../lib/format.ts';
import type { WorkspaceData } from '../types.ts';

interface AnalyticsPageProps {
  data: WorkspaceData;
}

interface AnalyticsResponse {
  range: string;
  dailyTrends: Array<{
    date: string;
    avgTempC: number | null;
    avgHumidityPct: number | null;
    avgMoisturePct: number | null;
    rainfallMm: number;
  }>;
  farmComparison: Array<{
    farmId: number;
    farmName: string;
    avgTempC: number;
    avgMoisturePct: number;
    avgHumidityPct: number;
    waterLiters: number;
    deviceUptimePct: number;
    deviceCount: number;
    readingCount: number;
  }>;
  totalIrrigationRuns: number;
}

export function AnalyticsPage({ data }: AnalyticsPageProps) {
  const unit = data.user.unitTemp;
  const [range, setRange] = useState<'7d' | '30d'>('30d');
  const [report, setReport] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await authFetch(`/api/analytics?range=${range}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load analytics.');
        if (active) setReport(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Load failed.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [range]);

  const trendSeries =
    report?.dailyTrends.map((d) => ({
      date: formatShortDate(`${d.date}T12:00:00Z`),
      temp: tempValue(d.avgTempC, unit),
      humidity: d.avgHumidityPct,
      moisture: d.avgMoisturePct,
      rain: d.rainfallMm,
    })) ?? [];

  const handleExport = () => {
    if (!report) return;
    downloadCsv(`agrisphere-report-${range}.csv`, report.dailyTrends);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            Analytics & reports
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Historical environmental trends, irrigation usage, farm-wise comparisons, and device uptime.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center p-1 bg-stone-200/60 rounded-lg">
            {(['7d', '30d'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  range === r ? 'bg-white text-forest-950 shadow-sm' : 'text-stone-600'
                }`}
              >
                {r === '7d' ? 'Weekly (7d)' : 'Monthly (30d)'}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!report || report.dailyTrends.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#d6ddd6] bg-white text-xs font-medium text-forest-900 hover:bg-forest-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading || !report ? (
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-12 text-center text-sm text-stone-500">
          Building historical report...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
              <div className="text-xs text-stone-500">Days analyzed</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-forest-950">
                {report.dailyTrends.length}
              </div>
            </div>
            <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
              <div className="text-xs text-stone-500">Irrigation runs</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-forest-950">
                {report.totalIrrigationRuns}
              </div>
            </div>
            <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
              <div className="text-xs text-stone-500">Estimated water used</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-forest-950">
                {report.farmComparison.reduce((s, f) => s + f.waterLiters, 0).toLocaleString()} L
              </div>
            </div>
            <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
              <div className="text-xs text-stone-500">Average device uptime</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-forest-950">
                {report.farmComparison.length
                  ? Math.round(
                      report.farmComparison.reduce((s, f) => s + f.deviceUptimePct, 0) /
                        report.farmComparison.length,
                    )
                  : 0}
                %
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-forest-950 mb-1">
                Daily environmental averages
              </h2>
              <p className="text-xs text-stone-500 mb-4">
                Soil moisture (%), humidity (%), and air temperature (°{unit}) · Simulated history
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendSeries} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#6b726d' }} minTickGap={16} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Line type="monotone" dataKey="moisture" name="Soil Moisture (%)" stroke="#2b7052" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="humidity" name="Humidity (%)" stroke="#5f9c7e" strokeWidth={1.8} dot={false} />
                    <Line type="monotone" dataKey="temp" name={`Temp (°${unit})`} stroke="#9a6b3e" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#e3e8e3] rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-forest-950 mb-1">
                Daily rainfall totals
              </h2>
              <p className="text-xs text-stone-500 mb-4">Cumulative gauge precipitation (mm)</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendSeries} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e9ede9" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#6b726d' }} minTickGap={16} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#6b726d' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="rain" name="Rainfall (mm)" fill="#358a65" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <section className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e8ece8]">
              <h2 className="font-display text-lg font-semibold text-forest-950">
                Farm-wise comparison
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f9faf9] text-xs font-medium text-stone-500 border-b border-[#e8ece8]">
                  <tr>
                    <th className="text-left px-5 py-3">Farm</th>
                    <th className="text-right px-4 py-3">Avg temp</th>
                    <th className="text-right px-4 py-3">Avg moisture</th>
                    <th className="text-right px-4 py-3">Avg humidity</th>
                    <th className="text-right px-4 py-3">Water used (est.)</th>
                    <th className="text-right px-4 py-3">Device uptime</th>
                    <th className="text-right px-5 py-3">Records</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ee]">
                  {report.farmComparison.map((row) => (
                    <tr key={row.farmId}>
                      <td className="px-5 py-3 font-medium text-forest-950">{row.farmName}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                        {tempValue(row.avgTempC, unit)} °{unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                        {row.avgMoisturePct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                        {row.avgHumidityPct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                        {row.waterLiters.toLocaleString()} L
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                        {row.deviceUptimePct}% ({row.deviceCount} dev)
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-stone-500">
                        {row.readingCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
