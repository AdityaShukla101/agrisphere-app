import { useState } from 'react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  evaluateFieldHealth,
  formatRelativeTime,
  formatSourceLabel,
  formatTemp,
} from '../lib/format.ts';
import type { Farm, Field, WorkspaceData } from '../types.ts';

interface FarmDetailPageProps {
  farm: Farm;
  data: WorkspaceData;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

export function FarmDetailPage({ farm, data, onBack, onRefresh }: FarmDetailPageProps) {
  const unit = data.user.unitTemp;
  const farmFields = data.fields.filter((f) => f.farmId === farm.id);
  const farmDevices = data.devices.filter((d) => d.farmId === farm.id);

  const [showFieldModal, setShowFieldModal] = useState(false);
  const [name, setName] = useState('');
  const [areaHa, setAreaHa] = useState('1.5');
  const [soilType, setSoilType] = useState('Loam');
  const [cropType, setCropType] = useState(data.cropProfiles[0]?.cropName || 'Heirloom Tomato');
  const [plantingDate, setPlantingDate] = useState('2026-11-01');
  const [growthStage, setGrowthStage] = useState('Vegetative');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddField = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const profile = data.cropProfiles.find((p) => p.cropName === cropType);
    try {
      const res = await authFetch('/api/fields', {
        method: 'POST',
        body: JSON.stringify({
          farmId: farm.id,
          name,
          areaHa: Number(areaHa),
          soilType,
          cropType,
          plantingDate,
          growthStage,
          targetMoistureMin: profile?.targetMoistureMin ?? 45,
          targetMoistureMax: profile?.targetMoistureMax ?? 70,
          targetTempMin: profile?.targetTempMin ?? 18,
          targetTempMax: profile?.targetTempMax ?? 28,
          targetHumidityMin: profile?.targetHumidityMin ?? 55,
          targetHumidityMax: profile?.targetHumidityMax ?? 75,
          targetPhMin: profile?.targetPhMin ?? 6.0,
          targetPhMax: profile?.targetPhMax ?? 7.0,
          targetEcMin: profile?.targetEcMin ?? 1.2,
          targetEcMax: profile?.targetEcMax ?? 2.4,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not register field.');
      setName('');
      setShowFieldModal(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create field.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteField = async (f: Field) => {
    if (!window.confirm(`Remove field "${f.name}"?`)) return;
    try {
      const res = await authFetch(`/api/fields/${f.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete field.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-forest-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Farms</span>
        </button>
      </div>

      {/* Hero banner */}
      <div className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 aspect-[16/9] lg:aspect-auto bg-stone-100">
          {farm.imageUrl ? (
            <img
              src={farm.imageUrl}
              alt={farm.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-forest-50" />
          )}
        </div>
        <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs text-stone-500">
              {farm.farmType} · {farm.location}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest-950">
              {farm.name}
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              {farm.notes || 'No operational notes recorded yet.'}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#eef1ee]">
            <div>
              <div className="text-xs text-stone-500">Total area</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-forest-950">
                {farm.totalAreaHa.toFixed(1)} ha
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Fields</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-forest-950">
                {farmFields.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Devices</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-forest-950">
                {farmDevices.length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Fields list */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-forest-950">
              Your fields
            </h2>
            <p className="text-xs text-stone-500">
              Quick check on soil moisture, temperature, and water reserves for each plot.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFieldModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-forest-800 text-white text-xs font-medium hover:bg-forest-900 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add field</span>
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {farmFields.map((f) => {
            const latest = data.latestByField[f.id];
            const health = evaluateFieldHealth(f, latest);
            const verdictLabel =
              health.label === 'Critical'
                ? 'Needs attention now'
                : health.label === 'Attention'
                  ? 'Check soon'
                  : health.label === 'Optimal'
                    ? 'Healthy'
                    : 'Waiting for data';
            const moistureLow =
              latest?.soilMoisturePct !== null &&
              latest?.soilMoisturePct !== undefined &&
              latest.soilMoisturePct < f.targetMoistureMin;
            const tankLow = f.tankLevelPct < 25;
            const plainSummary =
              moistureLow && tankLow
                ? 'Soil is dry and water tank is running low — refill the tank before watering.'
                : moistureLow
                  ? 'Soil is drier than this crop likes — consider watering soon.'
                  : tankLow
                    ? 'Water tank is running low — plan a refill soon.'
                    : health.label === 'Optimal'
                      ? 'Moisture, temperature, and water reserve all look good.'
                      : health.note;
            return (
              <div key={f.id} className="bg-white border border-[#e3e8e3] rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-stone-500">
                      {f.cropType} · {f.growthStage} · {f.areaHa} ha
                    </div>
                    <h3 className="font-display text-lg font-semibold text-forest-950 mt-0.5">
                      {f.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        health.label === 'Critical'
                          ? 'text-red-700'
                          : health.label === 'Attention'
                            ? 'text-amber-700'
                            : 'text-forest-700'
                      }`}
                    >
                      {verdictLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteField(f)}
                      className="p-1.5 text-stone-400 hover:text-red-700 rounded-md"
                      aria-label={`Delete ${f.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-stone-700 leading-relaxed">{plainSummary}</p>

                <div className="grid grid-cols-3 gap-3 text-xs pt-3 border-t border-[#eef1ee]">
                  <div>
                    <div className="text-stone-500">Soil moisture</div>
                    <div
                      className={`font-mono text-base font-semibold tabular-nums ${
                        moistureLow ? 'text-red-700' : 'text-forest-950'
                      }`}
                    >
                      {latest?.soilMoisturePct?.toFixed(1) ?? '—'}%
                    </div>
                    <div className="text-stone-400">
                      Best: {f.targetMoistureMin}–{f.targetMoistureMax}%
                    </div>
                  </div>
                  <div>
                    <div className="text-stone-500">Air temp</div>
                    <div className="font-mono text-base font-semibold tabular-nums text-forest-950">
                      {formatTemp(latest?.airTempC, unit)}
                    </div>
                    <div className="text-stone-400">
                      Best: {f.targetTempMin}–{f.targetTempMax}°C
                    </div>
                  </div>
                  <div>
                    <div className="text-stone-500">Water tank</div>
                    <div
                      className={`font-mono text-base font-semibold tabular-nums ${
                        tankLow ? 'text-red-700' : 'text-forest-950'
                      }`}
                    >
                      {f.tankLevelPct.toFixed(0)}%
                    </div>
                    <div className="text-stone-400 capitalize">
                      Watering: {f.irrigationMode}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-stone-500 flex items-center justify-between pt-2 border-t border-[#eef1ee]">
                  <span>Soil: {f.soilType} · Planted {f.plantingDate || '—'}</span>
                  <span>
                    {formatSourceLabel(latest?.source) === 'Simulated'
                      ? 'Demo reading'
                      : formatSourceLabel(latest?.source)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Farm sensors in plain language */}
      <section className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e8ece8]">
          <h2 className="font-display text-lg font-semibold text-forest-950">
            Sensors in this farm
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            These sensors automatically send readings for your fields above. Technical setup is in Connected Devices.
          </p>
        </div>
        {farmDevices.length === 0 ? (
          <div className="p-6 text-sm text-stone-500">No sensors are placed in this farm yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#f9faf9] text-xs font-medium text-stone-500 border-b border-[#e8ece8]">
                <tr>
                  <th className="text-left px-5 py-3">Sensor</th>
                  <th className="text-left px-4 py-3">Placed in</th>
                  <th className="text-left px-4 py-3">Working?</th>
                  <th className="text-right px-5 py-3">Last update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ee]">
                {farmDevices.map((d) => {
                  const f = farmFields.find((fl) => fl.id === d.fieldId);
                  const purpose =
                    d.deviceType === 'Soil Node'
                      ? 'Checks soil moisture & nutrients'
                      : d.deviceType === 'Weather Station'
                        ? 'Checks air temp, light & rainfall'
                        : d.deviceType === 'Pump Controller'
                          ? 'Checks water tank & pump'
                          : 'Checks greenhouse climate';
                  const statusLabel =
                    d.status === 'online'
                      ? 'Working well'
                      : d.status === 'warning'
                        ? d.batteryPct !== null && d.batteryPct < 35
                          ? `Low battery (${Math.round(d.batteryPct)}%)`
                          : 'Check sensor soon'
                        : 'Not sending data';
                  return (
                    <tr key={d.id}>
                      <td className="px-5 py-3">
                        <div className="font-medium text-forest-950">{d.name}</div>
                        <div className="text-xs text-stone-500">{purpose}</div>
                      </td>
                      <td className="px-4 py-3 text-stone-700">{f?.name || 'Not assigned'}</td>
                      <td className="px-4 py-3 text-xs">
                        <div
                          className={`font-semibold ${
                            d.status === 'online'
                              ? 'text-forest-700'
                              : d.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {statusLabel}
                        </div>
                        <div className="text-stone-400">
                          {d.isSimulated ? 'Demo data' : 'Real sensor'}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-stone-600 tabular-nums whitespace-nowrap">
                        {d.status === 'offline'
                          ? `No update for ${formatRelativeTime(d.lastSeenAt).replace(' ago', '')}`
                          : formatRelativeTime(d.lastSeenAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showFieldModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4">
          <div className="bg-white rounded-xl border border-[#e3e8e3] w-full max-w-lg p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-forest-950">Register field</h2>
              <button type="button" onClick={() => setShowFieldModal(false)} className="p-1 text-stone-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddField} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Field name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. East Block — Herbs"
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Area (ha)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={areaHa}
                    onChange={(e) => setAreaHa(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-forest-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Soil type</label>
                  <input
                    value={soilType}
                    onChange={(e) => setSoilType(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Crop profile</label>
                  <select
                    value={cropType}
                    onChange={(e) => setCropType(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-forest-600"
                  >
                    {data.cropProfiles.map((cp) => (
                      <option key={cp.id} value={cp.cropName}>
                        {cp.cropName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Growth stage</label>
                  <select
                    value={growthStage}
                    onChange={(e) => setGrowthStage(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-forest-600"
                  >
                    <option>Seedling</option>
                    <option>Vegetative</option>
                    <option>Flowering</option>
                    <option>Fruiting</option>
                    <option>Harvest</option>
                    <option>Mature Canopy</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Planting date</label>
                <input
                  type="date"
                  value={plantingDate}
                  onChange={(e) => setPlantingDate(e.target.value)}
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFieldModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#d6ddd6] text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Register field'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
