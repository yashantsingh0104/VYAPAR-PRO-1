import { useEffect, useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatINR } from '../lib/formatters.ts';
import type { DashboardSummary } from '../shared/types.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
}

const SUGGESTED_QUESTIONS = [
  'What is my profit today and overall net profit?',
  'Which product sells the most?',
  'Which products need purchasing?',
  'How much do customers owe me?',
  'Which supplier received the highest payment?',
  'What are my monthly expenses?',
  'Which customers have overdue payments?',
];

export function AiAssistantPage() {
  const { activeBusiness, apiFetch } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hello! I am your VyaparPro Business Analyst for ${activeBusiness?.name || 'your workspace'}. Ask me about profits, top-selling products, reorder quantities, overdue customer invoices, supplier payments, or GST liabilities—all answered directly from your live database records.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    apiFetch<DashboardSummary>('/api/dashboard').then(setSnapshot).catch(() => {});
  }, [activeBusiness?.id]);

  const askQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await apiFetch<{ answer: string }>('/api/ai-assistant', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      setMessages((prev) => [...prev, { id: `a_${Date.now()}`, role: 'assistant', text: res.answer }]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'error',
          text: err instanceof Error ? err.message : 'Unable to reach AI Business Assistant.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">AI Business Assistant</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Grounded in {activeBusiness?.name} live transactions, inventory, ledgers & GST records
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chat Column */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white flex flex-col h-[620px]">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#0F294A] text-white flex items-center justify-center">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900">VyaparPro Financial & Inventory Analyst</div>
              <div className="text-[11px] text-slate-500">Live database context attached automatically</div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#0F294A] text-white'
                      : m.role === 'error'
                      ? 'border border-red-200 bg-red-50 text-red-700'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                  Analyzing live ledger & inventory records...
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askQuestion(q)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askQuestion(input);
              }}
              className="flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question about your sales, profit, stock, or parties..."
                className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#0F294A]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#163866] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ask</span>
              </button>
            </form>
          </div>
        </div>

        {/* Live Context Sidebar */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900">Verified Live Context</h2>
          {snapshot ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Net Profit</span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {formatINR(snapshot.netProfit)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Total Sales (Incl. GST)</span>
                <span className="font-mono font-semibold tabular-nums">{formatINR(snapshot.totalSales)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Customer Outstanding</span>
                <span className="font-mono font-semibold text-amber-700 tabular-nums">
                  {formatINR(snapshot.customerOutstanding)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Supplier Outstanding</span>
                <span className="font-mono font-semibold text-red-600 tabular-nums">
                  {formatINR(snapshot.supplierOutstanding)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Stock Valuation</span>
                <span className="font-mono font-semibold tabular-nums">{formatINR(snapshot.totalStockValue)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Low-Stock Items</span>
                <span className="font-mono font-semibold text-red-600 tabular-nums">
                  {snapshot.lowStockProductsCount}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-600">Net GST Liability</span>
                <span className="font-mono font-semibold tabular-nums">{formatINR(snapshot.netGstLiability)}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400">Loading snapshot...</div>
          )}
        </div>
      </div>
    </div>
  );
}
