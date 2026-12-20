import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatRelativeTime } from '../lib/format.ts';
import type { AlertItem, WorkspaceData } from '../types.ts';

interface AlertsPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export function AlertsPage({ data, onRefresh }: AlertsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'acknowledged' | 'resolved'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = data.alerts.filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
    return true;
  });

  const updateStatus = async (alert: AlertItem, status: 'active' | 'acknowledged' | 'resolved') => {
    setBusyId(alert.id);
    setError(null);
    try {
      const res = await authFetch(`/api/alerts/${alert.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || 'Could not update alert.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
          Alerts & notifications
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Review threshold violations, offline devices, water reserve warnings, and recommended actions.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center p-1 bg-stone-200/60 rounded-lg">
          {(['all', 'active', 'acknowledged', 'resolved'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                statusFilter === s ? 'bg-white text-forest-950 shadow-sm' : 'text-stone-600'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'all' | 'critical' | 'warning' | 'info')}
          className="rounded-lg border border-[#d6ddd6] bg-white px-3 py-2 text-xs font-medium text-stone-700"
        >
          <option value="all">All severities</option>
          <option value="critical">Critical only</option>
          <option value="warning">Warning only</option>
          <option value="info">Info only</option>
        </select>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#e3e8e3] rounded-xl p-12 text-center text-sm text-stone-500">
            No alerts match your current filters.
          </div>
        ) : (
          filtered.map((a) => {
            const farm = data.farms.find((f) => f.id === a.farmId);
            const field = data.fields.find((f) => f.id === a.fieldId);
            const Icon =
              a.severity === 'critical'
                ? AlertTriangle
                : a.severity === 'warning'
                  ? AlertTriangle
                  : a.status === 'resolved'
                    ? CheckCircle2
                    : Info;
            return (
              <div
                key={a.id}
                className="bg-white border border-[#e3e8e3] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Icon
                      className={`h-4 w-4 ${
                        a.severity === 'critical'
                          ? 'text-red-700'
                          : a.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-forest-700'
                      }`}
                    />
                    <span
                      className={`font-semibold capitalize ${
                        a.severity === 'critical'
                          ? 'text-red-700'
                          : a.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-forest-700'
                      }`}
                    >
                      {a.severity}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">·</span>
                    <span className="text-stone-600">{farm?.name ?? 'Farm'}</span>
                    {field && (
                      <>
                        <span aria-hidden="true" className="text-stone-300">·</span>
                        <span className="text-stone-600">{field.name}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-stone-300">·</span>
                    <span className="font-mono tabular-nums text-stone-500">
                      {formatRelativeTime(a.createdAt)}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">·</span>
                    <span className="text-stone-500 capitalize">
                      {a.status} · {a.isSimulated ? 'Simulated' : 'Live'}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-forest-950">
                    {a.title}
                  </h3>
                  <p className="text-sm text-stone-600">{a.message}</p>
                  <p className="text-xs text-forest-800 pt-1">
                    Recommended action: {a.recommendedAction}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {a.status === 'active' && (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => updateStatus(a, 'acknowledged')}
                      className="px-3 py-1.5 rounded-lg border border-[#d6ddd6] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50"
                    >
                      Acknowledge
                    </button>
                  )}
                  {a.status !== 'resolved' ? (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => updateStatus(a, 'resolved')}
                      className="px-3 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-medium hover:bg-forest-900"
                    >
                      Mark resolved
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => updateStatus(a, 'active')}
                      className="px-3 py-1.5 rounded-lg border border-[#d6ddd6] bg-white text-xs font-medium text-stone-600 hover:bg-stone-50"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
