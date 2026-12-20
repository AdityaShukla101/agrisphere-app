import { useState } from 'react';
import { Plus, Trash2, Code2, X, Copy, Check } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatRelativeTime } from '../lib/format.ts';
import type { IoTDevice, WorkspaceData } from '../types.ts';

interface DevicesPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

interface IntegrationSpec {
  httpEndpoint: string;
  authHeader: string;
  sampleJsonPayload: Record<string, unknown>;
  mqttTopics: { telemetry: string; status: string; commands: string };
}

export function DevicesPage({ data, onRefresh }: DevicesPageProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'warning' | 'offline'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [farmId, setFarmId] = useState(data.farms[0]?.id ?? 0);
  const [fieldId, setFieldId] = useState<string>('');
  const [deviceType, setDeviceType] = useState('Soil Node');
  const [hardwarePlatform, setHardwarePlatform] = useState('ESP32-WROOM-32');
  const [protocol, setProtocol] = useState<'HTTP' | 'MQTT'>('HTTP');
  const [isSimulated, setIsSimulated] = useState(true);
  const [locationLabel, setLocationLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<{ deviceUid: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [specModal, setSpecModal] = useState<{ device: IoTDevice; spec: IntegrationSpec } | null>(null);

  const filteredDevices = data.devices.filter((d) =>
    statusFilter === 'all' ? true : d.status === statusFilter,
  );
  const availableFields = data.fields.filter((f) => f.farmId === Number(farmId));

  const onlineCount = data.devices.filter((d) => d.status === 'online').length;
  const warningCount = data.devices.filter((d) => d.status === 'warning').length;
  const offlineCount = data.devices.filter((d) => d.status === 'offline').length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/devices', {
        method: 'POST',
        body: JSON.stringify({
          farmId: Number(farmId),
          fieldId: fieldId ? Number(fieldId) : null,
          name,
          deviceType,
          hardwarePlatform,
          protocol,
          isSimulated,
          locationLabel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not register device.');
      setCreatedKey({ deviceUid: json.device.deviceUid, key: json.plainApiKey });
      setName('');
      setLocationLabel('');
      setShowAdd(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register device.');
    } finally {
      setSaving(false);
    }
  };

  const handleReassignField = async (deviceId: number, nextFieldId: string) => {
    try {
      const res = await authFetch(`/api/devices/${deviceId}`, {
        method: 'PATCH',
        body: JSON.stringify({ fieldId: nextFieldId ? Number(nextFieldId) : null }),
      });
      if (!res.ok) throw new Error('Could not update field assignment.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleRemove = async (d: IoTDevice) => {
    if (!window.confirm(`Remove device "${d.name}" (${d.deviceUid})?`)) return;
    try {
      const res = await authFetch(`/api/devices/${d.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not remove device.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openIntegrationSpec = async (device: IoTDevice) => {
    setError(null);
    try {
      const res = await authFetch(`/api/devices/${device.id}/integration`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load integration spec.');
      setSpecModal({ device, spec: json.integration });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load spec.');
    }
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            Connected devices
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Monitor device health, field assignments, and ESP32 HTTP/MQTT integration endpoints.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFarmId(data.farms[0]?.id ?? 0);
            setShowAdd(true);
          }}
          disabled={data.farms.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-50 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add device</span>
        </button>
      </div>

      {/* Fleet summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
          <div className="text-xs text-stone-500">Total registered</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-forest-950">
            {data.devices.length}
          </div>
        </div>
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
          <div className="text-xs text-stone-500">Online</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-forest-700">
            {onlineCount}
          </div>
        </div>
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
          <div className="text-xs text-stone-500">Warning / low battery</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {warningCount}
          </div>
        </div>
        <div className="bg-white border border-[#e3e8e3] rounded-xl p-4">
          <div className="text-xs text-stone-500">Offline</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-red-700">
            {offlineCount}
          </div>
        </div>
      </div>

      {createdKey && (
        <div className="rounded-xl border border-forest-200 bg-forest-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-sm font-semibold text-forest-950">
              Device registered: {createdKey.deviceUid}
            </div>
            <p className="text-xs text-stone-700">
              Save this device API key now for ESP32 HTTP ingestion (<code className="font-mono">X-Device-Key</code>). It will not be shown again.
            </p>
            <div className="font-mono text-xs bg-white border border-[#d6ddd6] rounded px-3 py-1.5 inline-block break-all">
              {createdKey.key}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy(createdKey.key)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-forest-800 text-white text-xs font-medium"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy key'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCreatedKey(null)}
              className="px-3 py-2 rounded-lg border border-[#d6ddd6] bg-white text-xs font-medium text-stone-700"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-1 p-1 bg-stone-200/60 rounded-lg w-fit">
        {(['all', 'online', 'warning', 'offline'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
              statusFilter === s
                ? 'bg-white text-forest-950 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Devices table */}
      <section className="bg-white border border-[#e3e8e3] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#f9faf9] text-xs font-medium text-stone-500 border-b border-[#e8ece8]">
              <tr>
                <th className="text-left px-5 py-3">Device / Hardware</th>
                <th className="text-left px-4 py-3">Assigned field</th>
                <th className="text-left px-4 py-3">Status & mode</th>
                <th className="text-left px-4 py-3">Protocol</th>
                <th className="text-right px-4 py-3">Battery / RSSI</th>
                <th className="text-right px-4 py-3">Last seen</th>
                <th className="text-right px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ee]">
              {filteredDevices.map((d) => {
                const farmFields = data.fields.filter((f) => f.farmId === d.farmId);
                return (
                  <tr key={d.id} className="hover:bg-[#fafbfa]">
                    <td className="px-5 py-3">
                      <div className="font-medium text-forest-950">{d.name}</div>
                      <div className="text-xs text-stone-500 font-mono">
                        {d.deviceUid} · {d.hardwarePlatform}
                      </div>
                      {d.locationLabel && (
                        <div className="text-xs text-stone-400">{d.locationLabel}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={d.fieldId ?? ''}
                        onChange={(e) => handleReassignField(d.id, e.target.value)}
                        className="rounded-md border border-[#d6ddd6] bg-white px-2.5 py-1.5 text-xs text-stone-800 max-w-[190px]"
                      >
                        <option value="">Unassigned</option>
                        {farmFields.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div
                        className={`text-xs font-semibold capitalize ${
                          d.status === 'online'
                            ? 'text-forest-700'
                            : d.status === 'warning'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {d.status}
                      </div>
                      <div className="text-xs text-stone-500">
                        {d.isSimulated ? 'Simulated node' : 'Live hardware'}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-700">
                      {d.protocol}
                      <div className="text-stone-400">Key {d.apiKeyPrefix}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-stone-700">
                      {d.batteryPct !== null ? `${Math.round(d.batteryPct)}%` : '—'} ·{' '}
                      {d.rssiDbm !== null ? `${d.rssiDbm} dBm` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-stone-600 whitespace-nowrap">
                      {formatRelativeTime(d.lastSeenAt)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openIntegrationSpec(d)}
                          title="ESP32 integration guide"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#d6ddd6] text-xs font-medium text-forest-800 hover:bg-forest-50"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          <span>ESP32</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(d)}
                          title="Remove device"
                          className="p-1.5 text-stone-400 hover:text-red-700 rounded-md"
                          aria-label={`Remove ${d.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredDevices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-stone-500">
                    No devices match the selected status filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Device Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4">
          <div className="bg-white rounded-xl border border-[#e3e8e3] w-full max-w-lg p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-forest-950">Register IoT device</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1 text-stone-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Device name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. West Bed Soil Probe"
                  className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Farm</label>
                  <select
                    value={farmId}
                    onChange={(e) => {
                      setFarmId(Number(e.target.value));
                      setFieldId('');
                    }}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white"
                  >
                    {data.farms.map((fm) => (
                      <option key={fm.id} value={fm.id}>
                        {fm.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Field assignment</label>
                  <select
                    value={fieldId}
                    onChange={(e) => setFieldId(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Unassigned</option>
                    {availableFields.map((fl) => (
                      <option key={fl.id} value={fl.id}>
                        {fl.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Device type</label>
                  <select
                    value={deviceType}
                    onChange={(e) => setDeviceType(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white"
                  >
                    <option>Soil Node</option>
                    <option>Weather Station</option>
                    <option>Pump Controller</option>
                    <option>Greenhouse Hub</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Protocol</label>
                  <select
                    value={protocol}
                    onChange={(e) => setProtocol(e.target.value as 'HTTP' | 'MQTT')}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm bg-white"
                  >
                    <option value="HTTP">HTTP REST</option>
                    <option value="MQTT">MQTT Topic</option>
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Hardware platform</label>
                  <input
                    value={hardwarePlatform}
                    onChange={(e) => setHardwarePlatform(e.target.value)}
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Location note</label>
                  <input
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="Row 3 north post"
                    className="w-full rounded-lg border border-[#d6ddd6] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={isSimulated}
                  onChange={(e) => setIsSimulated(e.target.checked)}
                  className="rounded border-stone-300 text-forest-700 focus:ring-forest-600"
                />
                <span>Start as simulated node (uncheck when deploying real ESP32 hardware)</span>
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-lg border border-[#d6ddd6] text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-60"
                >
                  {saving ? 'Registering...' : 'Register device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ESP32 Integration Spec Modal */}
      {specModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4">
          <div className="bg-white rounded-xl border border-[#e3e8e3] w-full max-w-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-forest-950">
                  ESP32 integration guide
                </h2>
                <p className="text-xs text-stone-500 font-mono">{specModal.device.deviceUid}</p>
              </div>
              <button type="button" onClick={() => setSpecModal(null)} className="p-1 text-stone-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              This node is currently marked <strong>{specModal.device.isSimulated ? 'Simulated' : 'Live hardware'}</strong>.
              When flashing physical ESP32 firmware, send authenticated JSON telemetry to the HTTP ingestion route below; AgriSphere automatically switches the device source from simulated to live upon its first verified reading.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <div className="font-semibold text-stone-800 mb-1">HTTP Endpoint</div>
                <pre className="bg-[#f5f7f5] border border-[#e3e8e3] rounded-lg p-3 font-mono overflow-x-auto">
{`POST ${specModal.spec.httpEndpoint}
Content-Type: application/json
${specModal.spec.authHeader}`}
                </pre>
              </div>
              <div>
                <div className="font-semibold text-stone-800 mb-1">Sample JSON Telemetry Payload</div>
                <pre className="bg-[#f5f7f5] border border-[#e3e8e3] rounded-lg p-3 font-mono overflow-x-auto">
                  {JSON.stringify(specModal.spec.sampleJsonPayload, null, 2)}
                </pre>
              </div>
              <div>
                <div className="font-semibold text-stone-800 mb-1">MQTT Broker Topic Architecture (Future Bridge)</div>
                <pre className="bg-[#f5f7f5] border border-[#e3e8e3] rounded-lg p-3 font-mono overflow-x-auto">
{`Publish telemetry: ${specModal.spec.mqttTopics.telemetry}
Publish status:    ${specModal.spec.mqttTopics.status}
Subscribe cmds:    ${specModal.spec.mqttTopics.commands}`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
