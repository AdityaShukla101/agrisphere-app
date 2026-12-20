import { useState } from 'react';
import { Power, OctagonAlert, Save } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatRelativeTime } from '../lib/format.ts';
import type { Field, WorkspaceData } from '../types.ts';

interface IrrigationPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export function IrrigationPage({ data, onRefresh }: IrrigationPageProps) {
  const [selectedFieldId, setSelectedFieldId] = useState<number>(data.fields[0]?.id ?? 0);
  const [durationMin, setDurationMin] = useState(15);
  const [confirmAction, setConfirmAction] = useState<{
    field: Field;
    action: 'start' | 'stop' | 'emergency_stop';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedField = data.fields.find((f) => f.id === selectedFieldId) ?? data.fields[0];

  const [modeDraft, setModeDraft] = useState<'manual' | 'automatic' | 'scheduled'>(
    selectedField?.irrigationMode ?? 'manual',
  );
  const [autoThreshold, setAutoThreshold] = useState(selectedField?.autoThresholdPct ?? 42);
  const [maxPumpMinutes, setMaxPumpMinutes] = useState(selectedField?.maxPumpMinutes ?? 45);
  const [scheduleEnabled, setScheduleEnabled] = useState(selectedField?.scheduleEnabled ?? false);
  const [scheduleTime, setScheduleTime] = useState(selectedField?.scheduleTime ?? '06:30');
  const [scheduleDuration, setScheduleDuration] = useState(selectedField?.scheduleDurationMin ?? 15);

  const selectField = (field: Field) => {
    setSelectedFieldId(field.id);
    setModeDraft(field.irrigationMode);
    setAutoThreshold(field.autoThresholdPct);
    setMaxPumpMinutes(field.maxPumpMinutes);
    setScheduleEnabled(field.scheduleEnabled);
    setScheduleTime(field.scheduleTime);
    setScheduleDuration(field.scheduleDurationMin);
    setFeedback(null);
    setError(null);
  };

  const executeControl = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch('/api/irrigation/control', {
        method: 'POST',
        body: JSON.stringify({
          fieldId: confirmAction.field.id,
          action: confirmAction.action,
          durationMin: confirmAction.action === 'start' ? durationMin : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Command rejected.');
      setFeedback(
        `Simulated command ${json.command.action} queued (${json.command.commandId}). No physical machinery was activated.`,
      );
      setConfirmAction(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Irrigation command failed.');
      setConfirmAction(null);
    } finally {
      setSubmitting(false);
    }
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedField) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/irrigation/config/${selectedField.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          irrigationMode: modeDraft,
          autoThresholdPct: Number(autoThreshold),
          maxPumpMinutes: Number(maxPumpMinutes),
          scheduleEnabled,
          scheduleTime,
          scheduleDurationMin: Number(scheduleDuration),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save configuration.');
      setFeedback(`Saved irrigation thresholds and schedule for ${selectedField.name}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            Smart irrigation
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Simulated pump controls, safety lockouts, moisture thresholds, and schedules. Physical actuators are not connected.
          </p>
        </div>
        {selectedField && (
          <button
            type="button"
            onClick={() =>
              setConfirmAction({ field: selectedField, action: 'emergency_stop' })
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 self-start sm:self-auto whitespace-nowrap"
          >
            <OctagonAlert className="h-4 w-4" />
            <span>Emergency stop</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-900">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Field zone cards */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {data.fields.map((f) => {
          const latest = data.latestByField[f.id];
          const isSelected = selectedField?.id === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => selectField(f)}
              className={`text-left bg-white rounded-xl p-4 border transition-colors ${
                isSelected ? 'border-forest-700 ring-1 ring-forest-700' : 'border-[#e3e8e3] hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 capitalize">{f.irrigationMode}</span>
                <span
                  className={`font-semibold ${
                    f.pumpActive ? 'text-forest-700' : 'text-stone-500'
                  }`}
                >
                  {f.pumpActive ? 'Pump ON (Sim)' : 'Standby'}
                </span>
              </div>
              <div className="mt-1 font-display font-semibold text-forest-950 truncate">
                {f.name}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-stone-400">Moisture</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-forest-950">
                    {latest?.soilMoisturePct?.toFixed(1) ?? '—'}%
                  </div>
                </div>
                <div>
                  <div className="text-stone-400">Tank level</div>
                  <div
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      f.tankLevelPct < 25 ? 'text-red-700' : 'text-forest-950'
                    }`}
                  >
                    {f.tankLevelPct.toFixed(0)}%
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {selectedField && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Manual control */}
          <div className="lg:col-span-5 bg-white border border-[#e3e8e3] rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-forest-950">
                Manual control · {selectedField.name}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Safety lockout engages automatically below 15% water tank reserve.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-stone-600">Water tank reserve</span>
                <span className="font-mono font-semibold tabular-nums text-forest-950">
                  {selectedField.tankLevelPct.toFixed(1)}%
                </span>
              </div>
              <div className="h-3 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    selectedField.tankLevelPct < 25 ? 'bg-red-600' : 'bg-forest-700'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, selectedField.tankLevelPct))}%` }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Cycle duration (minutes · limit {selectedField.maxPumpMinutes} min)
              </label>
              <input
                type="number"
                min={1}
                max={selectedField.maxPumpMinutes}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                disabled={selectedField.pumpActive || submitting}
                onClick={() => setConfirmAction({ field: selectedField, action: 'start' })}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-forest-800 text-white text-sm font-semibold hover:bg-forest-900 disabled:opacity-50"
              >
                <Power className="h-4 w-4" />
                <span>Start pump (Sim)</span>
              </button>
              <button
                type="button"
                disabled={!selectedField.pumpActive || submitting}
                onClick={() => setConfirmAction({ field: selectedField, action: 'stop' })}
                className="flex-1 px-4 py-2.5 rounded-lg border border-[#d6ddd6] bg-white text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
              >
                Stop pump
              </button>
            </div>
          </div>

          {/* Automation & Scheduling */}
          <form
            onSubmit={saveConfig}
            className="lg:col-span-7 bg-white border border-[#e3e8e3] rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-forest-950">
                Automation mode, limits & schedule
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Configure moisture trigger threshold and daily schedule rules.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-2 p-1 bg-stone-100 rounded-lg">
              {(['manual', 'automatic', 'scheduled'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeDraft(m)}
                  className={`py-2 text-xs font-medium rounded-md capitalize transition-colors ${
                    modeDraft === m ? 'bg-white text-forest-950 shadow-sm' : 'text-stone-600'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Auto-trigger below moisture (%)
                </label>
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={autoThreshold}
                  onChange={(e) => setAutoThreshold(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Max pump run limit (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={maxPumpMinutes}
                  onChange={(e) => setMaxPumpMinutes(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#eef1ee] space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-forest-950">
                <input
                  type="checkbox"
                  checked={scheduleEnabled}
                  onChange={(e) => setScheduleEnabled(e.target.checked)}
                  className="rounded border-stone-300 text-forest-700"
                />
                <span>Enable daily irrigation schedule</span>
              </label>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Start time</label>
                  <input
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={scheduleDuration}
                    onChange={(e) => setScheduleDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>Save settings</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History */}
      <section className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e8ece8]">
          <h2 className="font-display text-lg font-semibold text-forest-950">
            Irrigation history
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#f9faf9] text-xs font-medium text-stone-500 border-b border-[#e8ece8]">
              <tr>
                <th className="text-left px-5 py-3">Time</th>
                <th className="text-left px-4 py-3">Field</th>
                <th className="text-left px-4 py-3">Action / mode</th>
                <th className="text-right px-4 py-3">Water (est.)</th>
                <th className="text-right px-4 py-3">Moisture Δ</th>
                <th className="text-left px-5 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ee]">
              {data.irrigationEvents.map((ev) => {
                const field = data.fields.find((f) => f.id === ev.fieldId);
                return (
                  <tr key={ev.id}>
                    <td className="px-5 py-3 font-mono text-xs text-stone-600 whitespace-nowrap">
                      {formatRelativeTime(ev.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-forest-950 whitespace-nowrap">
                      {field?.name ?? `Field #${ev.fieldId}`}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-stone-700 whitespace-nowrap">
                      {ev.action.replace('_', ' ')} · {ev.mode} · {ev.isSimulated ? 'Simulated' : 'Live'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-stone-700">
                      {ev.waterLiters ? `${ev.waterLiters} L` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-stone-700">
                      {ev.moistureBeforePct?.toFixed(1) ?? '—'}% →{' '}
                      {ev.moistureAfterPct?.toFixed(1) ?? '—'}%
                    </td>
                    <td className="px-5 py-3 text-xs text-stone-600">{ev.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Safety confirmation modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4">
          <div className="bg-white rounded-xl border border-[#e3e8e3] w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-forest-950">
              {confirmAction.action === 'emergency_stop'
                ? 'Confirm emergency shutdown'
                : confirmAction.action === 'start'
                  ? 'Confirm simulated irrigation start'
                  : 'Confirm pump stop'}
            </h3>
            <p className="text-sm text-stone-600 leading-relaxed">
              {confirmAction.action === 'emergency_stop'
                ? `This will immediately halt simulated irrigation on ${confirmAction.field.name} and record a safety event.`
                : confirmAction.action === 'start'
                  ? `Run a simulated ${durationMin}-minute cycle on ${confirmAction.field.name}? Current tank reserve is ${confirmAction.field.tankLevelPct.toFixed(0)}%.`
                  : `Stop the active simulated pump on ${confirmAction.field.name}?`}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-[#d6ddd6] text-sm font-medium text-stone-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={executeControl}
                className={`px-4 py-2 rounded-lg text-white text-sm font-semibold ${
                  confirmAction.action === 'emergency_stop'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-forest-800 hover:bg-forest-900'
                }`}
              >
                {submitting ? 'Executing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
