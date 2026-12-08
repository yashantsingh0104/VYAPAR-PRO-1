import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { exportTableToPdf, exportToExcel } from '../lib/exporters.ts';
import { formatDate, formatINR } from '../lib/formatters.ts';
import type { PurchaseInvoice, ReturnNote, SalesInvoice } from '../shared/types.ts';

interface GstResponse {
  businessGstin: string;
  stateName: string;
  stateCode: string;
  salesRegister: SalesInvoice[];
  purchaseRegister: PurchaseInvoice[];
  returns: ReturnNote[];
  gstr1: {
    b2b: SalesInvoice[];
    b2c: SalesInvoice[];
    creditNotes: ReturnNote[];
    hsnSummary: { hsn: string; description: string; qty: number; taxableValue: number; cgst: number; sgst: number; igst: number; totalTax: number }[];
  };
  gstr3b: {
    statusLabel: string;
    outwardTaxableSupplies: number;
    outputCgst: number;
    outputSgst: number;
    outputIgst: number;
    totalOutputGst: number;
    inwardTaxableSupplies: number;
    eligibleItcCgst: number;
    eligibleItcSgst: number;
    eligibleItcIgst: number;
    totalEligibleItc: number;
    ineligibleItc: number;
    netPayableCgst: number;
    netPayableSgst: number;
    netPayableIgst: number;
    netTotalLiability: number;
  };
}

export function GstTaxPage() {
  const { activeBusiness, apiFetch } = useAuth();
  const [data, setData] = useState<GstResponse | null>(null);
  const [tab, setTab] = useState<'gstr3b' | 'gstr1' | 'sales_reg' | 'purchase_reg' | 'notes'>('gstr3b');

  useEffect(() => {
    apiFetch<GstResponse>('/api/gst').then(setData).catch(() => {});
  }, [activeBusiness?.id]);

  if (!data) {
    return <div className="p-8 text-center text-xs text-slate-500">Computing GST registers & tax credit...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Indian GST & Taxation</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            GSTIN {data.businessGstin || 'Unregistered'} · State {data.stateName} ({data.stateCode}) · GSTR-1 &
            GSTR-3B Preparation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportToExcel({
                sheetName: 'GSTR1_Sales',
                rows: data.salesRegister.map((s) => ({
                  Invoice: s.invoiceNumber,
                  Date: s.invoiceDate,
                  Customer: s.customerName,
                  GSTIN: s.customerGstin || 'B2C',
                  Supply: s.supplyType,
                  TaxableValue: s.subtotal,
                  CGST: s.totalCgst,
                  SGST: s.totalSgst,
                  IGST: s.totalIgst,
                  Total: s.grandTotal,
                })),
                filename: 'vyaparpro-gst-register',
              })
            }
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportTableToPdf({
                title: `GSTR-3B Preparation Summary — ${activeBusiness?.name}`,
                subtitle: `${data.gstr3b.statusLabel} | GSTIN: ${data.businessGstin}`,
                columns: ['Tax Head', 'Outward Taxable', 'Output Tax', 'Eligible ITC', 'Net Liability'],
                rows: [
                  ['CGST', formatINR(data.gstr3b.outwardTaxableSupplies), formatINR(data.gstr3b.outputCgst), formatINR(data.gstr3b.eligibleItcCgst), formatINR(data.gstr3b.netPayableCgst)],
                  ['SGST', formatINR(data.gstr3b.outwardTaxableSupplies), formatINR(data.gstr3b.outputSgst), formatINR(data.gstr3b.eligibleItcSgst), formatINR(data.gstr3b.netPayableSgst)],
                  ['IGST', formatINR(data.gstr3b.outwardTaxableSupplies), formatINR(data.gstr3b.outputIgst), formatINR(data.gstr3b.eligibleItcIgst), formatINR(data.gstr3b.netPayableIgst)],
                  ['Total', '', formatINR(data.gstr3b.totalOutputGst), formatINR(data.gstr3b.totalEligibleItc), formatINR(data.gstr3b.netTotalLiability)],
                ],
                filename: 'gstr3b-preparation-draft',
              })
            }
            className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download GSTR-3B PDF</span>
          </button>
        </div>
      </div>

      {/* Clear distinction between prepared draft and official GST filing */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-3 text-xs text-amber-900">
        <Info className="h-4 w-4 text-amber-700 shrink-0" />
        <span>
          <strong>{data.gstr3b.statusLabel}:</strong> These reports are automatically computed preparation summaries from
          your invoices, purchases, and credit/debit notes. Review and reconcile before filing on the official GST
          portal.
        </span>
      </div>

      {/* Top Tax Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Output GST</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatINR(data.gstr3b.totalOutputGst)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Taxable Outward: {formatINR(data.gstr3b.outwardTaxableSupplies)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Eligible Input Tax Credit (ITC)</div>
          <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatINR(data.gstr3b.totalEligibleItc)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Ineligible ITC: {formatINR(data.gstr3b.ineligibleItc)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Net GST Liability</div>
          <div
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              data.gstr3b.netTotalLiability > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatINR(data.gstr3b.netTotalLiability)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Output GST − Eligible ITC</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">GSTR-1 Supplies</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {data.gstr1.b2b.length} B2B · {data.gstr1.b2c.length} B2C
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{data.gstr1.hsnSummary.length} HSN/SAC Groups</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit">
        {[
          { id: 'gstr3b', label: 'GSTR-3B Summary' },
          { id: 'gstr1', label: 'GSTR-1 & HSN Summary' },
          { id: 'sales_reg', label: 'GST Sales Register' },
          { id: 'purchase_reg', label: 'GST Purchase Register' },
          { id: 'notes', label: `Credit & Debit Notes (${data.returns.length})` },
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

      {tab === 'gstr3b' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3 flex justify-between items-center">
            <h2 className="text-sm font-semibold text-slate-900">GSTR-3B Liability & ITC Offset Matrix</h2>
            <span className="text-xs text-amber-700 font-medium">{data.gstr3b.statusLabel}</span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Tax Component</th>
                <th className="px-4 py-3 font-medium text-right">Output Tax</th>
                <th className="px-4 py-3 font-medium text-right">Eligible Input ITC</th>
                <th className="px-4 py-3 font-medium text-right">Net Payable / (Credit)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-3 font-medium">CGST (Central GST)</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(data.gstr3b.outputCgst)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                  {formatINR(data.gstr3b.eligibleItcCgst)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                  {formatINR(data.gstr3b.netPayableCgst)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">SGST (State GST)</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(data.gstr3b.outputSgst)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                  {formatINR(data.gstr3b.eligibleItcSgst)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                  {formatINR(data.gstr3b.netPayableSgst)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">IGST (Integrated GST)</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(data.gstr3b.outputIgst)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                  {formatINR(data.gstr3b.eligibleItcIgst)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                  {formatINR(data.gstr3b.netPayableIgst)}
                </td>
              </tr>
              <tr className="bg-slate-50 font-semibold">
                <td className="px-4 py-3">Total GST</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(data.gstr3b.totalOutputGst)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                  {formatINR(data.gstr3b.totalEligibleItc)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-red-600">
                  {formatINR(data.gstr3b.netTotalLiability)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {tab === 'gstr1' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900">GSTR-1 HSN/SAC Wise Outward Summary</h2>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">HSN / SAC</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium text-right">Total Qty</th>
                <th className="px-4 py-3 font-medium text-right">Taxable Value</th>
                <th className="px-4 py-3 font-medium text-right">CGST</th>
                <th className="px-4 py-3 font-medium text-right">SGST</th>
                <th className="px-4 py-3 font-medium text-right">IGST</th>
                <th className="px-4 py-3 font-medium text-right">Total Tax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.gstr1.hsnSummary.map((h, i) => (
                <tr key={i}>
                  <td className="px-4 py-3 font-mono font-semibold text-[#0F294A]">{h.hsn}</td>
                  <td className="px-4 py-3 text-slate-800">{h.description}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{h.qty}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(h.taxableValue)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(h.cgst)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(h.sgst)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(h.igst)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                    {formatINR(h.totalTax)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'sales_reg' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Customer / GSTIN</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">CGST+SGST</th>
                <th className="px-4 py-3 text-right">IGST</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.salesRegister.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{s.invoiceNumber}</td>
                  <td className="px-4 py-3">
                    <div>{s.customerName}</div>
                    <div className="text-[11px] font-mono text-slate-500">{s.customerGstin || 'B2C Unregistered'}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(s.invoiceDate)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(s.subtotal)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatINR(s.totalCgst + s.totalSgst)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(s.totalIgst)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatINR(s.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'purchase_reg' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">Purchase #</th>
                <th className="px-4 py-3">Supplier / GSTIN</th>
                <th className="px-4 py-3">ITC Status</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">Input GST</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.purchaseRegister.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{p.purchaseNumber}</td>
                  <td className="px-4 py-3">
                    <div>{p.supplierName}</div>
                    <div className="text-[11px] font-mono text-slate-500">{p.supplierGstin || 'Unregistered'}</div>
                  </td>
                  <td className="px-4 py-3">
                    {p.itcEligible && p.supplierGstin ? (
                      <span className="text-emerald-700 font-medium">Eligible ITC</span>
                    ) : (
                      <span className="text-red-600 font-medium">Ineligible</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(p.subtotal)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(p.totalGst)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatINR(p.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'notes' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {data.returns.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No Credit Notes or Debit Notes have been issued yet. Issue returns from Sales or Purchase Invoices.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Note #</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Against</th>
                  <th className="px-4 py-3 text-right">GST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.returns.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{r.noteNumber}</td>
                    <td className="px-4 py-3 capitalize">{r.noteType.replace('_', ' ')}</td>
                    <td className="px-4 py-3">{r.partyName}</td>
                    <td className="px-4 py-3 font-mono">{r.invoiceNumber}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(r.totalGst)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatINR(r.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
