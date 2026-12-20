import type { Field, SensorReading } from '../types.ts';

export function formatTemp(tempC: number | null | undefined, unit: 'C' | 'F'): string {
  if (tempC === null || tempC === undefined || Number.isNaN(tempC)) return '—';
  if (unit === 'F') {
    return `${((tempC * 9) / 5 + 32).toFixed(1)} °F`;
  }
  return `${tempC.toFixed(1)} °C`;
}

export function tempValue(tempC: number | null | undefined, unit: 'C' | 'F'): number | null {
  if (tempC === null || tempC === undefined || Number.isNaN(tempC)) return null;
  return unit === 'F' ? Number(((tempC * 9) / 5 + 32).toFixed(1)) : Number(tempC.toFixed(1));
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatSourceLabel(source: string | null | undefined): string {
  if (source === 'esp32_http') return 'Live ESP32 HTTP';
  if (source === 'esp32_mqtt') return 'Live ESP32 MQTT';
  if (source === 'estimated') return 'Estimated';
  return 'Simulated';
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatTimeLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function averageMetric(
  readings: SensorReading[],
  key: keyof Pick<
    SensorReading,
    | 'airTempC'
    | 'humidityPct'
    | 'soilMoisturePct'
    | 'soilTempC'
    | 'soilPh'
    | 'soilEcDsM'
    | 'lightLux'
    | 'rainfallMm'
  >,
): number | null {
  const values = readings
    .map((r) => r[key])
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function evaluateFieldHealth(
  field: Field,
  reading: SensorReading | undefined,
): { label: 'Optimal' | 'Attention' | 'Critical' | 'No data'; note: string } {
  if (!reading) return { label: 'No data', note: 'Awaiting sensor reading' };
  const issues: string[] = [];
  let critical = false;

  if (reading.soilMoisturePct !== null) {
    if (reading.soilMoisturePct < field.targetMoistureMin - 5) {
      issues.push('Soil moisture critically low');
      critical = true;
    } else if (
      reading.soilMoisturePct < field.targetMoistureMin ||
      reading.soilMoisturePct > field.targetMoistureMax
    ) {
      issues.push('Soil moisture outside target');
    }
  }
  if (reading.airTempC !== null) {
    if (reading.airTempC > field.targetTempMax + 3 || reading.airTempC < field.targetTempMin - 3) {
      issues.push('Air temperature out of safe range');
      critical = true;
    } else if (reading.airTempC > field.targetTempMax || reading.airTempC < field.targetTempMin) {
      issues.push('Air temperature drifting');
    }
  }
  if (field.tankLevelPct < 20) {
    issues.push('Water tank low');
    critical = true;
  }

  if (critical) return { label: 'Critical', note: issues[0] };
  if (issues.length > 0) return { label: 'Attention', note: issues[0] };
  return { label: 'Optimal', note: 'Within crop targets' };
}

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = String(row[h] ?? '');
          return /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
        })
        .join(','),
    ),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
