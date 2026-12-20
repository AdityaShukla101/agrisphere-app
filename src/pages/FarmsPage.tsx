import { useState } from 'react';
import { Plus, Trash2, ArrowRight, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Farm, WorkspaceData } from '../types.ts';

interface FarmsPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
  onOpenFarm: (farmId: number) => void;
}

export function FarmsPage({ data, onRefresh, onOpenFarm }: FarmsPageProps) {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [totalAreaHa, setTotalAreaHa] = useState('4.0');
  const [farmType, setFarmType] = useState('Greenhouse');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await authFetch('/api/farms', {
        method: 'POST',
        body: JSON.stringify({
          name,
          location,
          totalAreaHa: Number(totalAreaHa),
          farmType,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create farm.');
      setName('');
      setLocation('');
      setTotalAreaHa('4.0');
      setNotes('');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create farm.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (farm: Farm) => {
    if (!window.confirm(`Delete "${farm.name}" and all its linked fields, devices, and readings?`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/farms/${farm.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || 'Could not delete farm.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            My farms
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Organize greenhouses, open fields, and orchards with individual crop targets and device assignments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add farm</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {data.farms.length === 0 ? (
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-12 text-center space-y-3">
          <h3 className="font-display text-lg font-semibold text-forest-950">
            No farms registered yet
          </h3>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Create your first farm to start registering fields, crop profiles, and connected ESP32 sensors.
          </p>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900"
          >
            <Plus className="h-4 w-4" />
            <span>Register first farm</span>
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {data.farms.map((farm) => {
            const farmFields = data.fields.filter((f) => f.farmId === farm.id);
            const farmDevices = data.devices.filter((d) => d.farmId === farm.id);
            const online = farmDevices.filter((d) => d.status === 'online').length;
            const activeAlerts = data.alerts.filter(
              (a) => a.farmId === farm.id && a.status === 'active',
            ).length;

            return (
              <article
                key={farm.id}
                className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/9] bg-stone-100 overflow-hidden">
                  {farm.imageUrl ? (
                    <img
                      src={farm.imageUrl}
                      alt={farm.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-forest-100 to-soil-100" />
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <div className="text-xs text-stone-500">
                      {farm.farmType} · {farm.location} · {farm.totalAreaHa.toFixed(1)} ha
                    </div>
                    <h2 className="font-display text-xl font-bold text-forest-950">
                      {farm.name}
                    </h2>
                    {farm.notes && (
                      <p className="text-sm text-stone-600 leading-relaxed">{farm.notes}</p>
                    )}
                    <div className="pt-2 text-xs text-stone-600 font-mono tabular-nums">
                      {farmFields.length} fields · {online}/{farmDevices.length} devices online ·{' '}
                      {activeAlerts} active alert(s)
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-[#eef1ee]">
                    <button
                      type="button"
                      onClick={() => onOpenFarm(farm.id)}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-800 hover:text-forest-950"
                    >
                      <span>Open farm details</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(farm)}
                      className="p-2 text-stone-400 hover:text-red-700 rounded-md transition-colors"
                      aria-label={`Delete ${farm.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4">
          <div className="bg-white rounded-xl border border-[#e3e8e3] w-full max-w-lg p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-forest-950">
                Register new farm
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-stone-500 hover:text-stone-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Farm name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Riverbend Organic Plots"
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Location</label>
                  <input
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City, Region"
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Total area (ha)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={totalAreaHa}
                    onChange={(e) => setTotalAreaHa(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-forest-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Farm type</label>
                <select
                  value={farmType}
                  onChange={(e) => setFarmType(e.target.value)}
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-forest-600"
                >
                  <option>Greenhouse</option>
                  <option>Open Field</option>
                  <option>Orchard</option>
                  <option>Hydroponics</option>
                  <option>Garden</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional description of irrigation layout, growing medium, or water source."
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#d6ddd6] text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Create farm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
