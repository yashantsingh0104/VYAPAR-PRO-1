import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Boxes,
  Landmark,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext.tsx';
import { formatDate, formatINR, formatINRCompact } from '../lib/formatters.ts';
import type { DashboardSummary, Product, Warehouse } from '../shared/types.ts';
import type { NavKey } from '../components/LayoutShell.tsx';

interface StockEnrichedProduct extends Product {
  stock?: {
    availableStock: number;
    stockValue: number;
    isLowStock: boolean;
  };
}

export function DashboardPage({ onNavigate }: { onNavigate: (key: NavKey, sub?: string) => void }) {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<StockEnrichedProduct[]>([]);
  const [chartMode, setChartMode] = useState<'daily' | 'monthly'>('daily');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, whRes, prodRes] = await Promise.all([
        apiFetch<DashboardSummary>('/api/dashboard'),
        apiFetch<Warehouse[]>('/api/warehouses').catch(() => [] as Warehouse[]),
        apiFetch<StockEnrichedProduct[]>('/api/products').catch(() => [] as StockEnrichedProduct[]),
      ]);
      setData(dashRes);
      setWarehouses(whRes);
      setProducts(prodRes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [activeBusiness?.id, activeBusiness?.businessType, catalogVersion]);

  const utilizationRows = useMemo(() => {
    const whMap = new Map<string, { label: string; qty: number; capacity: number }>();
    for (const wh of warehouses) {
      whMap.set(wh.id, { label: wh.name, qty: 0, capacity: 0 });
    }
    for (const p of products) {
      const cap = Math.max(p.maxDesiredStock || p.minStock * 3 || 50, p.stock?.availableStock ?? p.openingStock ?? 0);
      const entries = Object.entries(p.warehouseStock || {});
      if (entries.length > 0) {
        for (const [whId, qty] of entries) {
          const targetWh = whMap.get(whId);
          if (targetWh) {
            targetWh.qty += Math.max(0, qty);
            targetWh.capacity += cap;
          }
        }
      } else if (warehouses[0]) {
        const targetWh = whMap.get(warehouses[0].id);
        if (targetWh) {
          targetWh.qty += Math.max(0, p.stock?.availableStock ?? p.openingStock ?? 0);
          targetWh.capacity += cap;
        }
      }
    }

    const whRows = Array.from(whMap.values())
      .filter((r) => r.capacity > 0 || warehouses.length > 1)
      .map((r) => ({
        label: r.label,
        pct: r.capacity > 0 ? Math.min(100, Math.round((r.qty / r.capacity) * 100)) : 0,
      }));

    if (whRows.length >= 2) {
      return whRows.slice(0, 5);
    }

    // Group by top spare part categories so utilization bars are always rich & accurate
    const catMap = new Map<string, { qty: number; capacity: number }>();
    for (const p of products) {
      const avail = p.stock?.availableStock ?? p.openingStock ?? 0;
      const cap = Math.max(p.maxDesiredStock || p.minStock * 3 || 50, avail);
      const cur = catMap.get(p.category) || { qty: 0, capacity: 0 };
      cur.qty += avail;
      cur.capacity += cap;
      catMap.set(p.category, cur);
    }
    return Array.from(catMap.entries())
      .map(([label, v]) => ({
        label,
        pct: v.capacity > 0 ? Math.min(100, Math.round((v.qty / v.capacity) * 100)) : 0,
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 4);
  }, [warehouses, products]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 rounded-xl border border-slate-200/80 bg-white animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-80 rounded-xl border border-slate-200/80 bg-white animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-xl border border-slate-200/80 bg-white animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
        <p className="text-sm text-red-700">{error || 'Unable to compute dashboard metrics'}</p>
        <button
          type="button"
          onClick={load}
          className="mt-3 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-medium text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const cashAndBank = data.cashInHand + data.bankBalance;

  const primaryKpis = [
    {
      label: 'TURNOVER (TOTAL SALES)',
      value: formatINR(data.totalSales),
      badge: `↑ ${formatINRCompact(data.totalSalesNetOfGst)}`,
      badgeTone: 'bg-emerald-50 text-emerald-700',
      sub: `Net taxable · Gross profit ${formatINRCompact(data.grossProfit)}`,
      icon: TrendingUp,
    },
    {
      label: 'INVENTORY VALUE',
      value: formatINR(data.totalStockValue),
      badge: `${products.length} SKUs`,
      badgeTone: 'bg-sky-50 text-[#0F294A]',
      sub: `Across ${Math.max(1, warehouses.length)} warehouse${warehouses.length === 1 ? '' : 's'}`,
      icon: Boxes,
    },
    {
      label: 'NET PROFIT',
      value: formatINR(data.netProfit),
      badge: `${data.profitMarginPct >= 0 ? '↑' : '↓'} ${data.profitMarginPct.toFixed(1)}%`,
      badgeTone: data.netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600',
      sub: `COGS ${formatINRCompact(data.cogs)}`,
      icon: ShoppingCart,
    },
    {
      label: 'CASH & BANK POSITION',
      value: formatINR(cashAndBank),
      badge: cashAndBank >= 0 ? 'Active' : 'Deficit',
      badgeTone: cashAndBank >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600',
      sub: `Cash ${formatINRCompact(data.cashInHand)} · Bank ${formatINRCompact(data.bankBalance)}`,
      icon: Landmark,
    },
  ];

  const secondaryStrip = [
    { label: 'Total Purchases', value: formatINR(data.totalPurchases), tone: 'text-slate-900' },
    { label: 'Operating Expenses', value: formatINR(data.totalExpenses), tone: 'text-red-600' },
    { label: 'Customer Outstanding', value: formatINR(data.customerOutstanding), tone: 'text-amber-700' },
    { label: 'Supplier Outstanding', value: formatINR(data.supplierOutstanding), tone: 'text-red-600' },
  ];

  return (
    <div className="space-y-5">
      {/* Header Row matching Meridian ERP Operations Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Operations Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeBusiness?.legalName} · {activeBusiness?.businessType} · GSTIN {activeBusiness?.gstin || 'Unregistered'} ·{' '}
            {activeBusiness?.valuationMethod === 'fifo' ? 'FIFO' : 'Weighted Average'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-[0_1px_2px_rgba(11,25,44,0.04)] whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
            <span>Recalculate</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs font-medium text-[#0B192C] hover:bg-slate-50 shadow-[0_1px_2px_rgba(11,25,44,0.04)] whitespace-nowrap"
          >
            <Bot className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>Ask AI Analyst</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sales', 'new')}
            className="flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#132946] shadow-[0_1px_2px_rgba(11,25,44,0.12)] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(11,25,44,0.05)]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold tracking-wider text-slate-500">{kpi.label}</div>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF3F8] text-[#1E40AF]">
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-2.5 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {kpi.value}
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-xs">
                <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${kpi.badgeTone}`}>
                  {kpi.badge}
                </span>
                <span className="text-slate-500 truncate">{kpi.sub}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main 12-Col Analytics Split: Chart (8 cols) + Warehouse/Stock Utilization (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(11,25,44,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-4">
              <h2 className="text-sm font-semibold text-slate-900">
                {chartMode === 'daily' ? 'Sales Output vs. Purchases' : 'Monthly Income, Expenses & Profit'}
              </h2>
              <div className="flex items-center gap-1 rounded-lg bg-[#EEF3F8] p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setChartMode('daily')}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    chartMode === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('monthly')}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    chartMode === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly P&L
                </button>
              </div>
            </div>

            {chartMode === 'daily' ? (
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#2563EB]" />
                  <span>Sales</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#CBD5E1]" />
                  <span>Purchases</span>
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                Net GST Liability:{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(data.netGstLiability)}
                </span>
              </span>
            )}
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'daily' ? (
                <BarChart data={data.dailySalesSeries} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v: unknown) => formatINR(Number(v))}
                    contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: '#E2E8F0' }}
                  />
                  <Bar dataKey="purchases" name="Purchases" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="sales" name="Sales" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              ) : (
                <LineChart data={data.monthlySalesSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v: unknown) => formatINR(Number(v))}
                    contentStyle={{ fontSize: 12, borderRadius: 10, borderColor: '#E2E8F0' }}
                  />
                  <Line type="monotone" dataKey="income" name="Net Revenue + Income" stroke="#16A34A" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="expenses" name="Operating Expenses" stroke="#DC2626" strokeWidth={2} />
                  <Line type="monotone" dataKey="netProfit" name="Net Profit" stroke="#0B192C" strokeWidth={2.5} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Warehouse / Category Stock Utilization Panel */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(11,25,44,0.05)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-sm font-semibold text-slate-900">
                {warehouses.length >= 2 ? 'Warehouse Utilization' : 'Category Stock Load'}
              </h2>
              <span className="text-xs font-medium text-slate-400">Live</span>
            </div>

            {utilizationRows.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">No active stock lines yet.</div>
            ) : (
              <div className="space-y-4">
                {utilizationRows.map((row) => (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 truncate pr-2">{row.label}</span>
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">{row.pct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#EEF3F8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#3B82F6] transition-all duration-300"
                        style={{ width: `${Math.max(4, row.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {data.pendingOrdersCount} open orders · {data.lowStockProductsCount} low stock
            </span>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
            >
              Manage Stock
            </button>
          </div>
        </div>
      </div>

      {/* Compact Secondary Payables / Receivables Strip */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(11,25,44,0.04)] grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100">
        {secondaryStrip.map((item) => (
          <div key={item.label} className="p-4">
            <div className="text-[11px] font-medium text-slate-500">{item.label}</div>
            <div className={`mt-1 font-mono text-base font-semibold tabular-nums ${item.tone}`}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Full-Width Recent Activity Table matching Reference Bottom Table */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(11,25,44,0.05)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent Transactions & Invoices</h2>
          <div className="flex items-center gap-3 text-xs">
            <span className="hidden sm:inline text-slate-400">
              {data.recentTransactions.length} recent entries
            </span>
            <button
              type="button"
              onClick={() => onNavigate('daybook')}
              className="font-medium text-[#1D4ED8] hover:underline"
            >
              Open Day Book
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="px-5 py-3">Order / Ref</th>
                <th className="px-5 py-3">Party / Account</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#F7F9FC] transition-colors">
                  <td className="px-5 py-3 font-mono font-semibold text-[#1E3A8A] whitespace-nowrap">
                    {tx.reference}
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-900 max-w-[220px] truncate">{tx.party}</td>
                  <td className="px-5 py-3 text-slate-600 whitespace-nowrap">{tx.type}</td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize ${
                        tx.status === 'paid' || tx.status === 'settled' || tx.status === 'recorded'
                          ? 'text-[#1D4ED8]'
                          : tx.status === 'overdue'
                          ? 'text-red-600'
                          : 'text-amber-700'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          tx.status === 'paid' || tx.status === 'settled' || tx.status === 'recorded'
                            ? 'bg-[#2563EB]'
                            : tx.status === 'overdue'
                            ? 'bg-red-600'
                            : 'bg-amber-600'
                        }`}
                      />
                      <span>{tx.status.replace('_', ' ')}</span>
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-500 whitespace-nowrap">{formatDate(tx.date)}</td>
                  <td
                    className={`px-5 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      tx.direction === 'in' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatINR(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Turnover & Net Profit Breakdown */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(11,25,44,0.05)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Monthly Turnover & Net Profit</h2>
            <p className="text-xs text-slate-500 mt-0.5">Month-by-month sales turnover, operating expenses & net profit</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            Full P&L Report
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="px-5 py-3">Month</th>
                <th className="px-5 py-3 text-right">Turnover</th>
                <th className="px-5 py-3 text-right">Net Revenue + Income</th>
                <th className="px-5 py-3 text-right">Expenses</th>
                <th className="px-5 py-3 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.monthlySalesSeries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    No monthly turnover records yet.
                  </td>
                </tr>
              ) : (
                data.monthlySalesSeries.map((row) => (
                  <tr key={row.month} className="hover:bg-[#F7F9FC] transition-colors">
                    <td className="px-5 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{row.month}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-[#0B192C]">
                      {formatINR(row.sales)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700">
                      {formatINR(row.income)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-red-600">
                      {formatINR(row.expenses)}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono tabular-nums font-semibold ${
                        row.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formatINR(row.netProfit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {data.monthlySalesSeries.length > 0 && (
              <tfoot className="bg-[#F7F9FC] border-t border-slate-200/80 font-semibold">
                <tr>
                  <td className="px-5 py-3 text-slate-900">Total</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-[#0B192C]">
                    {formatINR(data.totalSales)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(data.totalSalesNetOfGst + data.totalOtherIncome)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-red-600">
                    {formatINR(data.totalExpenses)}
                  </td>
                  <td
                    className={`px-5 py-3 text-right font-mono tabular-nums ${
                      data.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatINR(data.netProfit)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Low Stock Reorders & Top Products / Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(11,25,44,0.05)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
              <h2 className="text-sm font-semibold text-slate-900">Low-Stock Alerts & Reorder Predictions</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Manage Stock
            </button>
          </div>
          {data.lowStockProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <PackageCheck className="h-6 w-6 text-emerald-600" />
              <span>All products are above minimum stock levels.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F9FC] text-slate-500 border-b border-slate-200/80">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Product</th>
                    <th className="px-4 py-2.5 font-medium text-right">Available</th>
                    <th className="px-4 py-2.5 font-medium text-right">Min</th>
                    <th className="px-4 py-2.5 font-medium text-right">Days Left</th>
                    <th className="px-4 py-2.5 font-medium text-right">Suggested Buy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.lowStockProducts.map((item) => (
                    <tr key={item.productId} className="hover:bg-[#F7F9FC]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{item.sku}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-red-600">
                        {item.availableStock}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{item.minStock}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {item.estimatedDaysRemaining !== null ? `${item.estimatedDaysRemaining}d` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0B192C]">
                        +{item.suggestedPurchaseQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(11,25,44,0.05)] overflow-hidden">
          <div className="border-b border-slate-200/80 px-5 py-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Top-Selling Spare Parts & Customers</h2>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              View Catalog
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F9FC] text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-4 py-2.5 font-medium text-right">Qty Sold</th>
                  <th className="px-4 py-2.5 font-medium text-right">Turnover</th>
                  <th className="px-4 py-2.5 font-medium text-right">Gross Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.topSellingProducts.map((p) => (
                  <tr key={p.productId} className="hover:bg-[#F7F9FC]">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{p.sku}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{p.qtySold}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(p.revenue)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(p.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
