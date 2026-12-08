import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, Plus, Printer, Search, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { exportTableToPdf, exportToExcel } from '../lib/exporters.ts';
import { formatDate, formatINR } from '../lib/formatters.ts';
import type { Account, Category, IncomeExpense } from '../shared/types.ts';

type EntryKind =
  | 'sale'
  | 'purchase'
  | 'payment_in'
  | 'payment_out'
  | 'income'
  | 'expense'
  | 'sales_return'
  | 'purchase_return';

interface DayBookEntry {
  id: string;
  date: string;
  createdAt: string;
  entryKind: EntryKind;
  typeLabel: string;
  reference: string;
  party: string;
  category: string;
  paymentMethod: string;
  accountName: string;
  cashIn: number;
  cashOut: number;
  debit: number;
  credit: number;
  netAmount: number;
  gstAmount: number;
  status: string;
  notes: string;
}

interface DaySummary {
  date: string;
  transactionCount: number;
  salesTotal: number;
  purchasesTotal: number;
  paymentsInTotal: number;
  paymentsOutTotal: number;
  directIncomeTotal: number;
  expensesTotal: number;
  expenseGstTotal: number;
  expenseCount: number;
  netCashFlow: number;
  entries: DayBookEntry[];
  expenses: IncomeExpense[];
}

interface ExpenseCategoryBreakdown {
  category: string;
  count: number;
  netAmount: number;
  gstAmount: number;
  totalAmount: number;
  sharePct: number;
}

interface DayBookResponse {
  entries: DayBookEntry[];
  dailySummaries: DaySummary[];
  expenseBreakdown: ExpenseCategoryBreakdown[];
  expenseEntries: IncomeExpense[];
  availableDates: string[];
  totals: {
    totalTransactions: number;
    activeDays: number;
    totalSales: number;
    totalPurchases: number;
    totalPaymentsIn: number;
    totalPaymentsOut: number;
    totalDirectIncome: number;
    totalExpenses: number;
    totalExpenseNet: number;
    totalExpenseGst: number;
    expenseCount: number;
    totalCashIn: number;
    totalCashOut: number;
    netCashFlow: number;
  };
}

type TypeFilter = 'all' | 'expenses' | 'sales' | 'purchases' | 'payments' | 'returns';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export function DayBookPage() {
  const { activeBusiness, apiFetch } = useAuth();

  const [dateMode, setDateMode] = useState<'all' | 'single' | 'range'>('all');
  const [selectedDate, setSelectedDate] = useState(TODAY_ISO);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'daily' | 'expenses'>('daily');

  const [data, setData] = useState<DayBookResponse | null>(null);
  const [accounts, setAccounts] = useState<{ account: Account; balance: number }[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick Add Expense Modal State
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState('');
  const [expenseForm, setExpenseForm] = useState({
    category: 'Electricity',
    date: TODAY_ISO,
    amount: '',
    gstAmount: '0',
    accountId: '',
    partyOrVendor: '',
    reference: '',
    receiptName: '',
    notes: '',
  });

  const loadDayBook = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (dateMode === 'single' && selectedDate) {
        params.set('date', selectedDate);
      } else if (dateMode === 'range') {
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);
      }
      const query = params.toString();
      const [dbRes, accRes, catRes] = await Promise.all([
        apiFetch<DayBookResponse>(`/api/day-book${query ? `?${query}` : ''}`),
        apiFetch<{ account: Account; balance: number }[]>('/api/accounts'),
        apiFetch<Category[]>('/api/categories'),
      ]);
      setData(dbRes);
      setAccounts(accRes);
      setCategories(catRes);
      if (accRes.length > 0) {
        setExpenseForm((prev) => (prev.accountId ? prev : { ...prev, accountId: accRes[0].account.id }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Day Book records');
    } finally {
      setLoading(false);
    }
  }, [activeBusiness?.id, apiFetch, dateMode, fromDate, selectedDate, toDate]);

  useEffect(() => {
    loadDayBook();
  }, [loadDayBook]);

  const matchesFilter = useCallback(
    (entry: DayBookEntry) => {
      if (typeFilter === 'expenses' && entry.entryKind !== 'expense' && entry.entryKind !== 'income') return false;
      if (typeFilter === 'sales' && entry.entryKind !== 'sale') return false;
      if (typeFilter === 'purchases' && entry.entryKind !== 'purchase') return false;
      if (typeFilter === 'payments' && entry.entryKind !== 'payment_in' && entry.entryKind !== 'payment_out') return false;
      if (typeFilter === 'returns' && entry.entryKind !== 'sales_return' && entry.entryKind !== 'purchase_return') {
        return false;
      }

      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        entry.reference.toLowerCase().includes(q) ||
        entry.party.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.typeLabel.toLowerCase().includes(q) ||
        entry.accountName.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q)
      );
    },
    [search, typeFilter]
  );

  const filteredDailySummaries = useMemo(() => {
    if (!data) return [];
    return data.dailySummaries
      .map((day) => ({
        ...day,
        filteredEntries: day.entries.filter(matchesFilter),
      }))
      .filter((day) => day.filteredEntries.length > 0);
  }, [data, matchesFilter]);

  const filteredFlatEntries = useMemo(() => {
    if (!data) return [];
    return data.entries.filter(matchesFilter);
  }, [data, matchesFilter]);

  const filteredExpenseEntries = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.expenseEntries.filter((e) => {
      if (!q) return true;
      return (
        e.category.toLowerCase().includes(q) ||
        (e.partyOrVendor || '').toLowerCase().includes(q) ||
        e.accountName.toLowerCase().includes(q) ||
        (e.reference || '').toLowerCase().includes(q) ||
        (e.notes || '').toLowerCase().includes(q)
      );
    });
  }, [data, search]);

  const openExpenseModal = (presetDate?: string) => {
    setExpenseError('');
    setExpenseForm((prev) => ({
      ...prev,
      date: presetDate || (dateMode === 'single' && selectedDate ? selectedDate : TODAY_ISO),
      amount: '',
      gstAmount: '0',
      partyOrVendor: '',
      reference: '',
      receiptName: '',
      notes: '',
    }));
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseError('');
    const amt = Number(expenseForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpenseError('Enter a valid expense amount greater than 0.');
      return;
    }
    if (!expenseForm.category.trim()) {
      setExpenseError('Expense category is required.');
      return;
    }
    if (!expenseForm.accountId) {
      setExpenseError('Select a payment account.');
      return;
    }
    setSavingExpense(true);
    try {
      await apiFetch('/api/income-expenses', {
        method: 'POST',
        body: JSON.stringify({
          entryType: 'expense',
          category: expenseForm.category.trim(),
          date: expenseForm.date || TODAY_ISO,
          amount: amt,
          gstAmount: Math.max(0, Number(expenseForm.gstAmount) || 0),
          accountId: expenseForm.accountId,
          partyOrVendor: expenseForm.partyOrVendor.trim(),
          reference: expenseForm.reference.trim(),
          receiptName: expenseForm.receiptName.trim(),
          notes: expenseForm.notes.trim(),
        }),
      });
      setExpenseModalOpen(false);
      await loadDayBook();
    } catch (err: unknown) {
      setExpenseError(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSavingExpense(false);
    }
  };

  const applyPresetToday = () => {
    setDateMode('single');
    setSelectedDate(TODAY_ISO);
  };

  const applyPresetLast7Days = () => {
    const end = new Date();
    const start = new Date(end.getTime() - 6 * 86400000);
    setDateMode('range');
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  };

  const applyPresetAll = () => {
    setDateMode('all');
    setFromDate('');
    setToDate('');
  };

  const periodSubtitle =
    dateMode === 'single'
      ? formatDate(selectedDate)
      : dateMode === 'range'
      ? `${fromDate ? formatDate(fromDate) : 'Beginning'} to ${toDate ? formatDate(toDate) : 'Present'}`
      : 'All Recorded Dates';

  const handleExportExcel = () => {
    if (activeTab === 'expenses') {
      exportToExcel({
        sheetName: 'PerExpenseRegister',
        rows: filteredExpenseEntries.map((e) => ({
          Date: e.date,
          Category: e.category,
          VendorOrPayee: e.partyOrVendor || '-',
          Account: e.accountName,
          Method: e.paymentMethod,
          NetExpense: e.netAmount,
          GSTInput: e.gstAmount,
          TotalPaid: e.amount,
          Reference: e.reference || '',
          Notes: e.notes || '',
        })),
        filename: 'vyaparpro-daybook-expenses',
      });
      return;
    }

    exportToExcel({
      sheetName: 'DayBook',
      rows: filteredFlatEntries.map((row) => ({
        Date: row.date,
        Type: row.typeLabel,
        Reference: row.reference,
        PartyOrCategory: row.party,
        Account: row.accountName,
        Mode: row.paymentMethod,
        DebitOrIn: row.debit,
        CreditOrOut: row.credit,
        Notes: row.notes,
      })),
      filename: 'vyaparpro-daybook',
    });
  };

  const handleExportPdf = () => {
    if (activeTab === 'expenses') {
      exportTableToPdf({
        title: `Per-Expense Day Book — ${activeBusiness?.name || ''}`,
        subtitle: `Period: ${periodSubtitle} | Total Expenses: ${formatINR(data?.totals.totalExpenses || 0)}`,
        columns: ['Date', 'Category', 'Vendor / Payee', 'Account', 'Net', 'GST', 'Total Paid', 'Notes'],
        rows: filteredExpenseEntries.map((e) => [
          e.date,
          e.category,
          e.partyOrVendor || '-',
          e.accountName,
          e.netAmount.toFixed(2),
          e.gstAmount.toFixed(2),
          e.amount.toFixed(2),
          e.notes || '-',
        ]),
        filename: 'vyaparpro-daybook-expenses',
      });
      return;
    }

    exportTableToPdf({
      title: `Daily Day Book — ${activeBusiness?.name || ''}`,
      subtitle: `Period: ${periodSubtitle} | Transactions: ${filteredFlatEntries.length}`,
      columns: ['Date', 'Type', 'Reference', 'Party', 'Account', 'Debit / In', 'Credit / Out', 'Notes'],
      rows: filteredFlatEntries.map((r) => [
        r.date,
        r.typeLabel,
        r.reference,
        r.party,
        r.accountName,
        r.debit > 0 ? r.debit.toFixed(2) : '-',
        r.credit > 0 ? r.credit.toFixed(2) : '-',
        r.notes,
      ]),
      filename: 'vyaparpro-daybook',
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Day Book</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Day-by-day transaction register, cash movement, and per-expense breakdown
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => openExpenseModal()}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#163866] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Daily Expense</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Date Controls & Quick Active Days */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={applyPresetAll}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  dateMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Days
              </button>
              <button
                type="button"
                onClick={applyPresetToday}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  dateMode === 'single' && selectedDate === TODAY_ISO
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={applyPresetLast7Days}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  dateMode === 'range' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Date Range
              </button>
            </div>

            {dateMode === 'single' ? (
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            ) : dateMode === 'range' ? (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDateMode('single');
                    setSelectedDate(data?.availableDates[0] || TODAY_ISO);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>Pick Single Date</span>
                </button>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-500">
            Showing <span className="font-semibold text-slate-800">{periodSubtitle}</span>
          </div>
        </div>

        {/* Active Dates Jump Bar */}
        {data && data.availableDates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 mr-1">Jump to active day:</span>
            {data.availableDates.slice(0, 8).map((d) => {
              const isFocused = dateMode === 'single' && selectedDate === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDateMode('single');
                    setSelectedDate(d);
                  }}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors whitespace-nowrap ${
                    isFocused
                      ? 'bg-[#0F294A] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {formatDate(d)}
                </button>
              );
            })}
            {dateMode !== 'all' && (
              <button
                type="button"
                onClick={applyPresetAll}
                className="px-2 py-1 text-[11px] font-medium text-[#0F294A] hover:underline whitespace-nowrap"
              >
                Show all dates
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={loadDayBook} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Transactions Logged</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {loading && !data ? '—' : data?.totals.totalTransactions ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Across {data?.totals.activeDays ?? 0} active day{(data?.totals.activeDays ?? 0) === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Cash & Bank Inflow</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {loading && !data ? '—' : formatINR(data?.totals.totalCashIn ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Sales Billed: {formatINR(data?.totals.totalSales ?? 0)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Daily / Period Expenses</div>
          <div className="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">
            {loading && !data ? '—' : formatINR(data?.totals.totalExpenses ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            {data?.totals.expenseCount ?? 0} expense entries · GST {formatINR(data?.totals.totalExpenseGst ?? 0)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Net Cash Flow</div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              (data?.totals.netCashFlow ?? 0) >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {loading && !data ? '—' : formatINR(data?.totals.netCashFlow ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Purchases Billed: {formatINR(data?.totals.totalPurchases ?? 0)}
          </div>
        </div>
      </div>

      {/* View Switcher & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                activeTab === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily Transactions ({filteredFlatEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                activeTab === 'expenses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per-Expense Breakdown ({filteredExpenseEntries.length})
            </button>
          </div>

          {activeTab === 'daily' && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'expenses', label: 'Expenses' },
                  { id: 'sales', label: 'Sales' },
                  { id: 'purchases', label: 'Purchases' },
                  { id: 'payments', label: 'Payments' },
                  { id: 'returns', label: 'Returns' },
                ] as { id: TypeFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    typeFilter === f.id ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search party, voucher, expense, notes..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20"
          />
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : activeTab === 'daily' ? (
        /* Daily Transactions Grouped By Date */
        filteredDailySummaries.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <div className="text-sm font-semibold text-slate-900">No transactions recorded for this selection</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Switch back to All Days, pick another active date, or log a new daily expense for {periodSubtitle}.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {dateMode !== 'all' && (
                <button
                  type="button"
                  onClick={applyPresetAll}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Show All Dates
                </button>
              )}
              <button
                type="button"
                onClick={() => openExpenseModal()}
                className="rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#163866]"
              >
                + Add Daily Expense
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredDailySummaries.map((day) => (
              <section key={day.date} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                {/* Day Header with Per-Day & Per-Expense Totals */}
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-display text-sm font-bold text-slate-900">{formatDate(day.date)}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-600">
                      {day.filteredEntries.length} entr{day.filteredEntries.length === 1 ? 'y' : 'ies'}
                    </span>
                    {day.expenseCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-medium text-red-600 font-mono tabular-nums">
                          {day.expenseCount} Expense{day.expenseCount === 1 ? '' : 's'}: {formatINR(day.expensesTotal)}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="text-slate-600">
                      Sales: <strong className="text-slate-900">{formatINR(day.salesTotal)}</strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-600">
                      Purchases: <strong className="text-slate-900">{formatINR(day.purchasesTotal)}</strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-600">
                      Net Cash:{' '}
                      <strong className={day.netCashFlow >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                        {day.netCashFlow >= 0 ? '+' : ''}
                        {formatINR(day.netCashFlow)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => openExpenseModal(day.date)}
                      className="no-print font-sans text-[11px] font-medium text-[#0F294A] hover:underline ml-1 whitespace-nowrap"
                    >
                      + Log Expense
                    </button>
                  </div>
                </div>

                {/* Day Transactions Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Type</th>
                        <th className="px-4 py-2.5 font-medium">Voucher / Ref</th>
                        <th className="px-4 py-2.5 font-medium">Party / Expense Head</th>
                        <th className="px-4 py-2.5 font-medium">Account & Mode</th>
                        <th className="px-4 py-2.5 font-medium text-right">Debit / In</th>
                        <th className="px-4 py-2.5 font-medium text-right">Credit / Out</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {day.filteredEntries.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`font-medium ${
                                row.entryKind === 'expense' || row.entryKind === 'payment_out'
                                  ? 'text-red-600'
                                  : row.entryKind === 'income' || row.entryKind === 'payment_in'
                                  ? 'text-emerald-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {row.typeLabel}
                            </span>
                            {row.status === 'cancelled' && (
                              <span className="ml-1.5 text-[10px] text-red-600">(Cancelled)</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#0F294A] whitespace-nowrap">{row.reference}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">
                              {row.entryKind === 'expense' ? `${row.category} · ${row.party}` : row.party}
                            </div>
                            <div className="text-[11px] text-slate-500">{row.notes}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="text-slate-700">{row.accountName}</div>
                            <div className="text-[11px] text-slate-400">{row.paymentMethod}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-medium">
                            {row.debit > 0 ? formatINR(row.debit) : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-600 font-medium">
                            {row.credit > 0 ? formatINR(row.credit) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Day Expense Mini-Strip when expenses exist on that day */}
                {day.expenses.length > 0 && typeFilter === 'all' && (
                  <div className="border-t border-slate-100 bg-red-50/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="text-slate-600">
                      <span className="font-semibold text-red-700">Per-Expense Summary ({formatDate(day.date)}):</span>{' '}
                      {day.expenses
                        .map(
                          (e) =>
                            `${e.category}${e.partyOrVendor ? ` (${e.partyOrVendor})` : ''}: ${formatINR(e.amount)}`
                        )
                        .join(' · ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('expenses')}
                      className="no-print font-medium text-[#0F294A] hover:underline whitespace-nowrap"
                    >
                      View all expense details
                    </button>
                  </div>
                )}
              </section>
            ))}
          </div>
        )
      ) : (
        /* Per-Expense Breakdown & Itemized Ledger */
        <div className="space-y-6">
          {/* Category Rollup */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Expenses by Category ({periodSubtitle})</h2>
                <p className="text-[11px] text-slate-500">
                  Categorized breakdown showing net operating cost, recoverable GST, and total cash outflow
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-red-600 tabular-nums">
                {formatINR(data?.totals.totalExpenses ?? 0)}
              </span>
            </div>

            {!data || data.expenseBreakdown.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-xs font-medium text-slate-700">No expenses logged in this period.</div>
                <button
                  type="button"
                  onClick={() => openExpenseModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log First Expense</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Expense Category</th>
                      <th className="px-4 py-2.5 font-medium text-right">Entries</th>
                      <th className="px-4 py-2.5 font-medium text-right">Net Expense</th>
                      <th className="px-4 py-2.5 font-medium text-right">GST Input</th>
                      <th className="px-4 py-2.5 font-medium text-right">Total Paid</th>
                      <th className="px-4 py-2.5 font-medium w-44">Share of Expenses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.expenseBreakdown.map((cat) => (
                      <tr key={cat.category} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{cat.category}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">{cat.count}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(cat.netAmount)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                          {formatINR(cat.gstAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-red-600">
                          {formatINR(cat.totalAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-[#0F294A] rounded-full"
                                style={{ width: `${Math.min(100, cat.sharePct)}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-[11px] text-slate-600 w-12 text-right">
                              {cat.sharePct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Itemized Per-Expense Ledger */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Individual Expense Entries ({filteredExpenseEntries.length})
              </h2>
              <button
                type="button"
                onClick={() => openExpenseModal()}
                className="no-print text-xs font-medium text-[#0F294A] hover:underline"
              >
                + Add Expense
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-4 py-2.5 font-medium">Category</th>
                    <th className="px-4 py-2.5 font-medium">Vendor / Payee</th>
                    <th className="px-4 py-2.5 font-medium">Paid Via</th>
                    <th className="px-4 py-2.5 font-medium">Notes / Receipt</th>
                    <th className="px-4 py-2.5 font-medium text-right">Net Expense</th>
                    <th className="px-4 py-2.5 font-medium text-right">GST</th>
                    <th className="px-4 py-2.5 font-medium text-right">Total Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenseEntries.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        No matching expense entries found.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenseEntries.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 whitespace-nowrap font-mono text-slate-600">
                          {formatDate(exp.date)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-red-600">{exp.category}</td>
                        <td className="px-4 py-2.5 text-slate-900">{exp.partyOrVendor || '—'}</td>
                        <td className="px-4 py-2.5">
                          <div className="text-slate-700">{exp.accountName}</div>
                          <div className="text-[11px] text-slate-400 uppercase">
                            {exp.paymentMethod.replace('_', ' ')}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          <div>{exp.notes || '—'}</div>
                          {(exp.reference || exp.receiptName) && (
                            <div className="text-[11px] text-slate-400 font-mono">
                              {[exp.reference, exp.receiptName].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(exp.netAmount)}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                          {formatINR(exp.gstAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-red-600">
                          {formatINR(exp.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Daily Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveExpense} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">Log Daily Expense</h3>
              <button type="button" onClick={() => setExpenseModalOpen(false)} className="text-slate-500 hover:text-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            {expenseError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {expenseError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Category</label>
                <input
                  list="daybook-expense-cats"
                  required
                  placeholder="e.g. Electricity, Freight"
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <datalist id="daybook-expense-cats">
                  {categories
                    .filter((c) => c.type === 'expense')
                    .map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  <option value="Electricity" />
                  <option value="Transportation" />
                  <option value="Packaging" />
                  <option value="Maintenance" />
                  <option value="Rent" />
                  <option value="Salaries" />
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Total Amount (₹)</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Recoverable GST (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={expenseForm.gstAmount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, gstAmount: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Paid From Account</label>
                <select
                  value={expenseForm.accountId}
                  onChange={(e) => setExpenseForm({ ...expenseForm, accountId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a.account.id} value={a.account.id}>
                      {a.account.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Vendor / Payee</label>
                <input
                  placeholder="e.g. GIDC Power / Logistics"
                  value={expenseForm.partyOrVendor}
                  onChange={(e) => setExpenseForm({ ...expenseForm, partyOrVendor: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Bill / Ref # (Optional)"
                value={expenseForm.reference}
                onChange={(e) => setExpenseForm({ ...expenseForm, reference: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
              <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 cursor-pointer truncate">
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{expenseForm.receiptName || 'Receipt (Optional)'}</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setExpenseForm({ ...expenseForm, receiptName: e.target.files?.[0]?.name || '' })}
                />
              </label>
            </div>

            <input
              placeholder="Notes / Particulars"
              value={expenseForm.notes}
              onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExpense}
                className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {savingExpense ? 'Saving...' : 'Save Expense'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
