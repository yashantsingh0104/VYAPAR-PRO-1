import { Calculator, X } from 'lucide-react';
import { formatINR } from '../lib/formatters.ts';
import type { CalculatedLineItem, CalculationTrace } from '../shared/types.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  items: CalculatedLineItem[];
  trace?: CalculationTrace;
  subtotal: number;
  totalGst: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  transportCharges?: number;
  additionalCharges?: number;
  invoiceDiscount?: number;
  grandTotal: number;
}

export function CalculationInspectorModal({
  open,
  onClose,
  title,
  items,
  trace,
  subtotal,
  totalGst,
  totalCgst,
  totalSgst,
  totalIgst,
  transportCharges = 0,
  additionalCharges = 0,
  invoiceDiscount = 0,
  grandTotal,
}: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A] text-white">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Calculation Engine Breakdown</h3>
              <p className="text-xs text-slate-500">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close breakdown"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Tax Supply Mode</div>
              <div className="mt-1 font-semibold text-slate-900">
                {trace?.supplyType === 'inter_state' ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Pricing Mode</div>
              <div className="mt-1 font-semibold text-slate-900">
                {trace?.pricingMode === 'inclusive' ? 'GST Inclusive' : 'GST Exclusive'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Rounding Rule</div>
              <div className="mt-1 font-semibold text-slate-900 capitalize">{trace?.roundingMode || 'nearest'}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Rounding Diff</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                {trace ? `${trace.roundingAdjustment >= 0 ? '+' : ''}${trace.roundingAdjustment.toFixed(2)}` : '0.00'}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Item</th>
                  <th className="px-3 py-2.5 font-medium text-right">Qty × Rate</th>
                  <th className="px-3 py-2.5 font-medium text-right">Discount</th>
                  <th className="px-3 py-2.5 font-medium text-right">Taxable</th>
                  <th className="px-3 py-2.5 font-medium text-right">GST Rate</th>
                  <th className="px-3 py-2.5 font-medium text-right">Tax Split</th>
                  <th className="px-3 py-2.5 font-medium text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{it.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {it.quantity} × {it.unitPrice.toFixed(2)} = {it.itemTotal.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      -{it.discountAmount.toFixed(2)} ({it.discountPct}%)
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {it.taxableAmount.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{it.gstRate}%</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {it.igst > 0
                        ? `IGST ${it.igst.toFixed(2)}`
                        : `C ${it.cgst.toFixed(2)} + S ${it.sgst.toFixed(2)}`}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {it.lineGrandTotal.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs text-slate-700">
              <div className="font-semibold text-slate-900 mb-2">Formulas Executed</div>
              {(trace?.formulaNotes || []).map((note, idx) => (
                <div key={idx} className="font-mono leading-relaxed text-[11px] text-slate-600">
                  {idx + 1}. {note}
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal (Taxable Value)</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINR(subtotal)}</span>
              </div>
              {totalIgst > 0 ? (
                <div className="flex justify-between text-slate-600">
                  <span>IGST Output/Input</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatINR(totalIgst)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>CGST</span>
                    <span className="font-mono tabular-nums text-slate-900">{formatINR(totalCgst)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>SGST</span>
                    <span className="font-mono tabular-nums text-slate-900">{formatINR(totalSgst)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Total GST</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">{formatINR(totalGst)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Transport + Additional Charges</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(transportCharges + additionalCharges)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Invoice Discount</span>
                <span className="font-mono tabular-nums text-red-600">-{formatINR(invoiceDiscount)}</span>
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-semibold text-slate-900">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatINR(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
