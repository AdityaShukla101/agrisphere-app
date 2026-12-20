import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { CropProfile, Field, WorkspaceData } from '../types.ts';

interface CropsPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export function CropsPage({ data, onRefresh }: CropsPageProps) {
  const [showModal, setShowModal] = useState(false);
  const [cropName, setCropName] = useState('');
  const [category, setCategory] = useState('Vegetable');
  const [moistMin, setMoistMin] = useState(50);
  const [moistMax, setMoistMax] = useState(70);
  const [tempMin, setTempMin] = useState(18);
  const [tempMax, setTempMax] = useState(27);
  const [humMin, setHumMin] = useState(55);
  const [humMax, setHumMax] = useState(75);
  const [phMin, setPhMin] = useState(6.0);
  const [phMax, setPhMax] = useState(6.8);
  const [ecMin, setEcMin] = useState(1.4);
  const [ecMax, setEcMax] = useState(2.4);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/crops', {
        method: 'POST',
        body: JSON.stringify({
          cropName,
          category,
          targetMoistureMin: Number(moistMin),
          targetMoistureMax: Number(moistMax),
          targetTempMin: Number(tempMin),
          targetTempMax: Number(tempMax),
          targetHumidityMin: Number(humMin),
          targetHumidityMax: Number(humMax),
          targetPhMin: Number(phMin),
          targetPhMax: Number(phMax),
          targetEcMin: Number(ecMin),
          targetEcMax: Number(ecMax),
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save crop profile.');
      setCropName('');
      setNotes('');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfile = async (cp: CropProfile) => {
    if (!window.confirm(`Delete crop profile "${cp.cropName}"?`)) return;
    try {
      await authFetch(`/api/crops/${cp.id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleAssignStage = async (field: Field, patch: Partial<Field>) => {
    try {
      const res = await authFetch(`/api/fields/${field.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Could not update field crop settings.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            Crop management
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Maintain environmental requirement profiles and assign planting dates and growth stages to individual fields.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>New crop profile</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Field crop assignments */}
      <section className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e8ece8]">
          <h2 className="font-display text-lg font-semibold text-forest-950">
            Active field plantings
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#f9faf9] text-xs font-medium text-stone-500 border-b border-[#e8ece8]">
              <tr>
                <th className="text-left px-5 py-3">Field</th>
                <th className="text-left px-4 py-3">Assigned crop</th>
                <th className="text-left px-4 py-3">Growth stage</th>
                <th className="text-left px-4 py-3">Planting date</th>
                <th className="text-right px-5 py-3">Target moisture / temp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ee]">
              {data.fields.map((f) => (
                <tr key={f.id}>
                  <td className="px-5 py-3 font-medium text-forest-950">{f.name}</td>
                  <td className="px-4 py-3">
                    <select
                      value={f.cropType}
                      onChange={(e) => {
                        const cp = data.cropProfiles.find((p) => p.cropName === e.target.value);
                        handleAssignStage(f, {
                          cropType: e.target.value,
                          ...(cp
                            ? {
                                targetMoistureMin: cp.targetMoistureMin,
                                targetMoistureMax: cp.targetMoistureMax,
                                targetTempMin: cp.targetTempMin,
                                targetTempMax: cp.targetTempMax,
                                targetHumidityMin: cp.targetHumidityMin,
                                targetHumidityMax: cp.targetHumidityMax,
                                targetPhMin: cp.targetPhMin,
                                targetPhMax: cp.targetPhMax,
                                targetEcMin: cp.targetEcMin,
                                targetEcMax: cp.targetEcMax,
                              }
                            : {}),
                        });
                      }}
                      className="rounded-md border border-[#d6ddd6] bg-white px-2.5 py-1.5 text-xs"
                    >
                      {data.cropProfiles.map((cp) => (
                        <option key={cp.id} value={cp.cropName}>
                          {cp.cropName}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={f.growthStage}
                      onChange={(e) => handleAssignStage(f, { growthStage: e.target.value })}
                      className="rounded-md border border-[#d6ddd6] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option>Seedling</option>
                      <option>Vegetative</option>
                      <option>Flowering</option>
                      <option>Fruiting</option>
                      <option>Harvest</option>
                      <option>Mature Canopy</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="date"
                      value={f.plantingDate || ''}
                      onChange={(e) => handleAssignStage(f, { plantingDate: e.target.value })}
                      className="rounded-md border border-[#d6ddd6] px-2.5 py-1.5 text-xs font-mono"
                    />
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-stone-700 whitespace-nowrap">
                    {f.targetMoistureMin}–{f.targetMoistureMax}% · {f.targetTempMin}–{f.targetTempMax}°C
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Crop profiles library */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-forest-950">
          Environmental crop profiles
        </h2>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.cropProfiles.map((cp) => (
            <div key={cp.id} className="bg-white border border-[#e3e8e3] rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-stone-500">{cp.category}</div>
                    <h3 className="font-display text-lg font-semibold text-forest-950">
                      {cp.cropName}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteProfile(cp)}
                    className="p-1 text-stone-400 hover:text-red-700"
                    aria-label={`Delete ${cp.cropName}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs pt-2 border-t border-[#eef1ee] font-mono tabular-nums text-stone-700">
                  <div>Moisture: {cp.targetMoistureMin}–{cp.targetMoistureMax}%</div>
                  <div>Temp: {cp.targetTempMin}–{cp.targetTempMax}°C</div>
                  <div>Humidity: {cp.targetHumidityMin}–{cp.targetHumidityMax}%</div>
                  <div>pH: {cp.targetPhMin}–{cp.targetPhMax}</div>
                  <div>EC: {cp.targetEcMin}–{cp.targetEcMax}</div>
                  <div>Light: {(cp.lightTargetLux / 1000).toFixed(0)}k lux</div>
                </div>
              </div>
              {cp.notes && (
                <p className="text-xs text-stone-600 leading-relaxed pt-2 border-t border-[#eef1ee]">
                  {cp.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4">
          <div className="bg-white rounded-xl border border-[#e3e8e3] w-full max-w-lg p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-forest-950">New crop profile</h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-stone-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProfile} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Crop name</label>
                  <input required value={cropName} onChange={(e) => setCropName(e.target.value)} className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Category</label>
                  <input required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label>Moisture Min %<input type="number" value={moistMin} onChange={(e) => setMoistMin(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>Moisture Max %<input type="number" value={moistMax} onChange={(e) => setMoistMax(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>Temp Min °C<input type="number" value={tempMin} onChange={(e) => setTempMin(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>Temp Max °C<input type="number" value={tempMax} onChange={(e) => setTempMax(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>Humidity Min %<input type="number" value={humMin} onChange={(e) => setHumMin(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>Humidity Max %<input type="number" value={humMax} onChange={(e) => setHumMax(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>pH Min<input type="number" step="0.1" value={phMin} onChange={(e) => setPhMin(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>pH Max<input type="number" step="0.1" value={phMax} onChange={(e) => setPhMax(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>EC Min<input type="number" step="0.1" value={ecMin} onChange={(e) => setEcMin(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
                <label>EC Max<input type="number" step="0.1" value={ecMax} onChange={(e) => setEcMax(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#d6ddd6] px-3 py-1.5 font-mono" /></label>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Agronomy notes</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#d6ddd6] text-sm font-medium text-stone-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900">
                  {saving ? 'Saving...' : 'Create profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
