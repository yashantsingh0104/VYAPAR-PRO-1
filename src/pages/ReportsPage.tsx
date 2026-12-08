import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { exportTableToPdf, exportToExcel } from '../lib/exporters.ts';
import { formatDate, formatINR } from '../lib/formatters.ts';
import type { Account, DashboardSummary } from '../shared/types.ts';

interface ReportsResponse {
  summary: DashboardSummary;
  dayBook: {
    id: string;
    date: string;
    type: string;
    reference: string;
    party: string;
    debit: number;
    credit: number;
    status: string;
    notes: string;
  }[];
  productReport: {
    id: string;
    name: string;
    sku: string;
    stockSold: number;
    stockPurchased: number;
    availableStock: number;
    purchasePrice: number;
    sellingPrice: number;
    unitMargin: number;
    marginPct: number;
    stockValue: number;
    suggestedPurchaseQty: number;
  }[];
  cashAndBank: { account: Account; balance: number; totalIn: number; totalOut: number }[];
  customerOutstandingReport: { id: string; name: string; phone: string; totalReceivables: number; totalReceived: number; outstanding: number }[];
  supplierOutstandingReport: { id: string; name: string; phone: string; totalPayables: number; totalPaid: number; outstanding: number }[];
}

export function ReportsPage() {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState<'pnl' | 'daybook' | 'products' | 'outstanding' | 'cashbook'>('pnl');
  const [data, setData] = useState<ReportsResponse | null>(null);

  const load = async () => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const res = await apiFetch<ReportsResponse>(`/api/reports?${params.toString()}`);
    setData(res);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeBusiness?.id, activeBusiness?.businessType, catalogVersion, from, to]);

  if (!data) {
    return <div className="p-8 text-center text-xs text-slate-500">Generating financial reports...</div>;
  }

  const handleExportPdf = () => {
    if (tab === 'daybook') {
      exportTableToPdf({
        title: `Day Book — ${activeBusiness?.name}`,
        subtitle: `Period: ${from || 'Beginning'} to ${to || 'Present'}`,
        columns: ['Date', 'Type', 'Reference', 'Party', 'Debit', 'Credit', 'Notes'],
        rows: data.dayBook.map((d) => [d.date, d.type, d.reference, d.party, d.debit.toFixed(2), d.credit.toFixed(2), d.notes]),
        filename: 'vyaparpro-daybook',
      });
    } else if (tab === 'products') {
      exportTableToPdf({
        title: `Product & Stock Report — ${activeBusiness?.name}`,
        columns: ['Product', 'SKU', 'Sold', 'Purchased', 'Available', 'Cost', 'Sell', 'Margin %', 'Stock Value'],
        rows: data.productReport.map((p) => [
          p.name,
          p.sku,
          p.stockSold,
          p.stockPurchased,
          p.availableStock,
          p.purchasePrice,
          p.sellingPrice,
          `${p.marginPct}%`,
          p.stockValue.toFixed(2),
        ]),
        filename: 'vyaparpro-product-report',
      });
    } else {
      exportTableToPdf({
        title: `Profit & Loss Statement — ${activeBusiness?.name}`,
        columns: ['Metric', 'Amount (INR)'],
        rows: [
          ['Net Sales Revenue (Excl. GST)', formatINR(data.summary.totalSalesNetOfGst)],
          ['Less: Cost of Goods Sold (COGS)', formatINR(data.summary.cogs)],
          ['Gross Profit', formatINR(data.summary.grossProfit)],
          ['Plus: Other Operating Income', formatINR(data.summary.totalOtherIncome)],
          ['Less: Operating Expenses', formatINR(data.summary.totalExpenses)],
          ['Net Profit', formatINR(data.summary.netProfit)],
          ['Profit Margin %', `${data.summary.profitMarginPct.toFixed(2)}%`],
        ],
        filename: 'vyaparpro-profit-loss',
      });
    }
  };

  const handleExportExcel = () => {
    if (tab === 'daybook') {
      exportToExcel({ sheetName: 'DayBook', rows: data.dayBook, filename: 'vyaparpro-daybook' });
    } else if (tab === 'products') {
      exportToExcel({ sheetName: 'Products', rows: data.productReport, filename: 'vyaparpro-products-report' });
    } else if (tab === 'outstanding') {
      exportToExcel({
        sheetName: 'Outstanding',
        rows: [
          ...data.customerOutstandingReport.map((c) => ({ Type: 'Customer', ...c })),
          ...data.supplierOutstandingReport.map((s) => ({ Type: 'Supplier', ...s })),
        ],
        filename: 'vyaparpro-outstanding',
      });
    } else {
      exportToExcel({
        sheetName: 'ProfitAndLoss',
        rows: [
          { LineItem: 'Net Sales Revenue (Excl. GST)', Amount: data.summary.totalSalesNetOfGst },
          { LineItem: 'Cost of Goods Sold (COGS)', Amount: data.summary.cogs },
          { LineItem: 'Gross Profit', Amount: data.summary.grossProfit },
          { LineItem: 'Other Operating Income', Amount: data.summary.totalOtherIncome },
          { LineItem: 'Operating Expenses', Amount: data.summary.totalExpenses },
          { LineItem: 'Net Profit', Amount: data.summary.netProfit },
        ],
        filename: 'vyaparpro-profit-loss',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Reports & Financial Analytics</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Consistent calculation engine across P&L, Day Book, Stock, Outstanding & Cash/Bank Books
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit no-print">
        {[
          { id: 'pnl', label: 'Profit & Loss' },
          { id: 'daybook', label: `Day Book (${data.dayBook.length})` },
          { id: 'products', label: 'Product & Stock Report' },
          { id: 'outstanding', label: 'Outstanding Receivables & Payables' },
          { id: 'cashbook', label: 'Cash & Bank Book' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pnl' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-xs">
            <div className="border-b border-slate-200 pb-3 flex justify-between items-center">
              <h2 className="text-sm font-semibold text-slate-900">Statement of Profit & Loss</h2>
              <span className="text-slate-500">Tax-Exclusive Accounting Policy</span>
            </div>
            <div className="space-y-2.5">
              <div className="flex justify-between">
                <span className="text-slate-700">Total Recognized Turnover (Excl. GST & Credit Notes)</span>
                <span className="font-mono tabular-nums font-semibold">{formatINR(data.summary.totalSalesNetOfGst)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-700">Less: Cost of Goods Sold (COGS)</span>
                <span className="font-mono tabular-nums text-red-600">-{formatINR(data.summary.cogs)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold text-sm">
                <span>Gross Profit</span>
                <span className="font-mono tabular-nums text-emerald-700">{formatINR(data.summary.grossProfit)}</span>
              </div>
              <div className="flex justify-between pt-2">
                <span className="text-slate-700">Plus: Other Operating Income</span>
                <span className="font-mono tabular-nums text-emerald-700">+{formatINR(data.summary.totalOtherIncome)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-700">Less: Operating Expenses (Excl. Recoverable GST)</span>
                <span className="font-mono tabular-nums text-red-600">-{formatINR(data.summary.totalExpenses)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                <span>Net Profit</span>
                <span
                  className={`font-mono tabular-nums ${
                    data.summary.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatINR(data.summary.netProfit)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Net Profit Margin</span>
                <span className="font-mono tabular-nums font-semibold">{data.summary.profitMarginPct.toFixed(2)}%</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 font-semibold text-sm text-slate-900">
              Monthly Turnover & Net Profit
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Month</th>
                    <th className="px-4 py-2.5 text-right">Turnover</th>
                    <th className="px-4 py-2.5 text-right">Expenses</th>
                    <th className="px-4 py-2.5 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.summary.monthlySalesSeries.map((row) => (
                    <tr key={row.month} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{row.month}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F294A]">
                        {formatINR(row.sales)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-600">
                        {formatINR(row.expenses)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          row.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatINR(row.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'daybook' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Party / Particulars</th>
                  <th className="px-4 py-3 text-right">Debit / In</th>
                  <th className="px-4 py-3 text-right">Credit / Out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.dayBook.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{formatDate(row.date)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.type}</td>
                    <td className="px-4 py-2.5 font-mono text-[#0F294A]">{row.reference}</td>
                    <td className="px-4 py-2.5">
                      <div className="text-slate-900">{row.party}</div>
                      <div className="text-[11px] text-slate-500">{row.notes}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                      {row.debit > 0 ? formatINR(row.debit) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-600">
                      {row.credit > 0 ? formatINR(row.credit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Sold</th>
                  <th className="px-4 py-3 text-right">Purchased</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Cost / Sell</th>
                  <th className="px-4 py-3 text-right">Profit Margin</th>
                  <th className="px-4 py-3 text-right">Stock Valuation</th>
                  <th className="px-4 py-3 text-right">To Purchase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.productReport.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{p.sku}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{p.stockSold}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{p.stockPurchased}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{p.availableStock}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatINR(p.purchasePrice)} / {formatINR(p.sellingPrice)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {formatINR(p.unitMargin)} ({p.marginPct}%)
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatINR(p.stockValue)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F294A] font-semibold">
                      {p.suggestedPurchaseQty > 0 ? `+${p.suggestedPurchaseQty}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'outstanding' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3 font-semibold text-sm">Customer Receivables</div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5 text-right">Billed</th>
                  <th className="px-4 py-2.5 text-right">Received</th>
                  <th className="px-4 py-2.5 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.customerOutstandingReport.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(c.totalReceivables)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(c.totalReceived)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-red-600">
                      {formatINR(c.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3 font-semibold text-sm">Supplier Payables</div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5 text-right">Payables</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.supplierOutstandingReport.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(s.totalPayables)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(s.totalPaid)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-red-600">
                      {formatINR(s.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'cashbook' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.cashAndBank.map(({ account, balance, totalIn, totalOut }) => (
            <div key={account.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="text-[11px] uppercase text-slate-500">{account.type} Book</div>
              <div className="text-sm font-semibold text-slate-900">{account.name}</div>
              <div className="font-mono text-xl font-bold tabular-nums">{formatINR(balance)}</div>
              <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 space-y-1">
                <div className="flex justify-between">
                  <span>Opening</span>
                  <span className="font-mono tabular-nums">{formatINR(account.openingBalance)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Total In</span>
                  <span className="font-mono tabular-nums">+{formatINR(totalIn)}</span>
                </div>
                <div className="flex justify-between text-red-600">
                  <span>Total Out</span>
                  <span className="font-mono tabular-nums">-{formatINR(totalOut)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
