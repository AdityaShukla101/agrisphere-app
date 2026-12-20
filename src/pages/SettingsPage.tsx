import { useState } from 'react';
import { Save } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { WorkspaceData } from '../types.ts';

interface SettingsPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export function SettingsPage({ data, onRefresh }: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(data.user.displayName ?? '');
  const [unitTemp, setUnitTemp] = useState<'C' | 'F'>(data.user.unitTemp);
  const [timezone, setTimezone] = useState(data.user.timezone || 'UTC');
  const [notificationsEmail, setNotificationsEmail] = useState(data.user.notificationsEmail);
  const [notificationsAlerts, setNotificationsAlerts] = useState(data.user.notificationsAlerts);
  const [autoRefreshSec, setAutoRefreshSec] = useState(data.user.autoRefreshSec || 60);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          unitTemp,
          timezone,
          notificationsEmail,
          notificationsAlerts,
          autoRefreshSec: Number(autoRefreshSec),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save preferences.');
      setSavedMsg('Preferences saved to your account.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
          Settings
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Manage your grower profile, measurement units, timezone, and alert preferences.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-900">
          {savedMsg}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-[#e3e8e3] rounded-xl p-6 space-y-5">
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Account email</label>
          <input
            disabled
            value={data.user.email}
            className="w-full rounded-lg border border-[#e3e8e3] bg-stone-50 px-3 py-2 text-sm text-stone-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Display name</label>
          <input
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Temperature unit</label>
            <select
              value={unitTemp}
              onChange={(e) => setUnitTemp(e.target.value as 'C' | 'F')}
              className="w-full rounded-lg border border-[#d6ddd6] bg-white px-3 py-2 text-sm"
            >
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-lg border border-[#d6ddd6] bg-white px-3 py-2 text-sm"
            >
              <option value="UTC">UTC</option>
              <option value="America/Los_Angeles">America/Los_Angeles</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
              <option value="Asia/Kolkata">Asia/Kolkata</option>
              <option value="Asia/Tokyo">Asia/Tokyo</option>
              <option value="Australia/Sydney">Australia/Sydney</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Dashboard polling interval (seconds)
          </label>
          <input
            type="number"
            min={15}
            max={600}
            value={autoRefreshSec}
            onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
            className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono"
          />
        </div>

        <div className="pt-2 border-t border-[#eef1ee] space-y-3">
          <label className="flex items-center gap-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={notificationsAlerts}
              onChange={(e) => setNotificationsAlerts(e.target.checked)}
              className="rounded border-stone-300 text-forest-700"
            />
            <span>Show critical threshold alerts inside dashboard</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={notificationsEmail}
              onChange={(e) => setNotificationsEmail(e.target.checked)}
              className="rounded border-stone-300 text-forest-700"
            />
            <span>Enable email digest preference for daily farm reports</span>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save preferences'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
