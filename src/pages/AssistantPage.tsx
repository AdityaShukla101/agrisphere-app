import { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AiChatMessage, WorkspaceData } from '../types.ts';

interface AssistantPageProps {
  data: WorkspaceData;
}

const SUGGESTED_PROMPTS = [
  'Summarize current conditions and highlight any plant stress factors.',
  'Which devices are offline or unreliable, and what should I check first?',
  'Do any fields need irrigation checks based on my crop target ranges?',
  'Explain soil pH and EC readings across my fields in plain language.',
];

export function AssistantPage({ data }: AssistantPageProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [farmFilter, setFarmFilter] = useState<string>('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await authFetch('/api/ai/messages');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load conversation.');
        if (active) setMessages(json.messages ?? []);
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
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;
    setError(null);
    setSending(true);
    setInput('');
    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: trimmed,
          farmId: farmFilter ? Number(farmFilter) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Assistant request failed.');
      setMessages((prev) => [...prev, json.userMessage, json.assistantMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach AI assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Clear your saved AI assistant conversation?')) return;
    try {
      await authFetch('/api/ai/messages', { method: 'DELETE' });
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clear failed.');
    }
  };

  return (
    <div className="space-y-5 flex flex-col min-h-[calc(100vh-10rem)]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
            AI farm assistant
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Grounded analysis of your recorded sensor telemetry, crop thresholds, irrigation state, and device health.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={farmFilter}
            onChange={(e) => setFarmFilter(e.target.value)}
            className="rounded-lg border border-[#d6ddd6] bg-white px-3 py-2 text-sm text-forest-950"
          >
            <option value="">All farms context</option>
            {data.farms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-lg border border-[#d6ddd6] bg-white text-stone-500 hover:text-red-700"
              title="Clear conversation"
              aria-label="Clear conversation"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="flex-1 bg-white border border-[#e3e8e3] rounded-xl flex flex-col overflow-hidden min-h-[420px]">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {loading ? (
            <div className="text-sm text-stone-500 py-10 text-center">
              Loading assistant history...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 space-y-6">
              <div className="space-y-2 text-center">
                <h2 className="font-display text-xl font-semibold text-forest-950">
                  Ask about your fields and sensors
                </h2>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Recommendations are generated strictly from your current database records.
                  The assistant flags simulated demonstration data, stale readings, and offline devices instead of assuming certainty.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => sendPrompt(p)}
                    className="text-left p-4 rounded-xl border border-[#e3e8e3] hover:border-forest-600 hover:bg-forest-50/40 text-sm text-forest-950 transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-forest-800 text-white'
                      : 'bg-[#f5f7f5] border border-[#e3e8e3] text-stone-800'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl px-4 py-3 text-sm bg-[#f5f7f5] border border-[#e3e8e3] text-stone-500">
                Analyzing current farm readings...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="border-t border-[#e8ece8] p-4 bg-[#fafbfa] flex items-center gap-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about irrigation needs, plant stress, pH/EC balance, or device maintenance..."
            disabled={sending}
            className="flex-1 rounded-lg border border-[#d6ddd6] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-forest-800 text-white text-sm font-medium hover:bg-forest-900 disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-4 w-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
