import { useEffect, useMemo, useState } from 'react';
import { ArrowRightCircle, Check, Download, MessageCircle, Plus, Trash2, X, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { exportQuotationPdf } from '../lib/exporters.ts';
import { buildWhatsAppShareUrl, formatDate, formatINR } from '../lib/formatters.ts';
import { calculateDocumentTotals } from '../shared/calculationEngine.ts';
import type { Customer, LineItemInput, Product, Quotation, ServiceItem } from '../shared/types.ts';

export function QuotationsPage({ initialAction }: { initialAction?: string }) {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [builderOpen, setBuilderOpen] = useState(initialAction === 'new');
  const [customerId, setCustomerId] = useState('');
  const [validUntil, setValidUntil] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [items, setItems] = useState<LineItemInput[]>([]);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [qRes, cRes, pRes, sRes] = await Promise.all([
        apiFetch<Quotation[]>('/api/quotations'),
        apiFetch<Customer[]>('/api/customers'),
        apiFetch<Product[]>('/api/products'),
        apiFetch<ServiceItem[]>('/api/services'),
      ]);
      setQuotations(qRes);
      setCustomers(cRes.filter((c) => !c.archived));
      setProducts(pRes);
      setServices(sRes);
      if (!customerId && cRes.length > 0) setCustomerId(cRes[0].id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load quotations');
    }
  };

  useEffect(() => {
    load();
  }, [activeBusiness?.id, activeBusiness?.businessType, catalogVersion]);

  useEffect(() => {
    if (initialAction === 'new') setBuilderOpen(true);
  }, [initialAction]);

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const liveCalc = useMemo(() => {
    return calculateDocumentTotals({
      rawItems: items,
      businessStateCode: activeBusiness?.stateCode || '27',
      partyStateCode: selectedCustomer?.stateCode || activeBusiness?.stateCode || '27',
      additionalCharges,
      roundingMode: activeBusiness?.roundingMode || 'nearest',
    });
  }, [items, activeBusiness, selectedCustomer, additionalCharges]);

  const estCost = liveCalc.items.reduce((s, it) => s + it.estimatedCostTotal, 0);
  const estProfit = liveCalc.subtotal - estCost;

  const createQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || items.length === 0) return;
    try {
      await apiFetch('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({ customerId, validUntil, items, additionalCharges, notes }),
      });
      setBuilderOpen(false);
      setItems([]);
      setAdditionalCharges(0);
      setNotes('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create quotation');
    }
  };

  const updateStatus = async (id: string, status: 'accepted' | 'rejected') => {
    await apiFetch(`/api/quotations/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
    await load();
  };

  const convertToInvoice = async (q: Quotation) => {
    setError('');
    setMessage('');
    try {
      const res = await apiFetch<{ invoice: { invoiceNumber: string } }>(`/api/quotations/${q.id}/convert`, {
        method: 'POST',
      });
      setMessage(`Converted ${q.quotationNumber} into Sales Invoice ${res.invoice.invoiceNumber}`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Conversion failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Quotations & Estimates</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Estimated margin preview, WhatsApp sharing, and 1-click invoice conversion without duplicate stock impact
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBuilderOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163866] self-start"
        >
          <Plus className="h-4 w-4" />
          <span>New Quotation</span>
        </button>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">{error}</div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">Quotation #</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Date / Valid Until</th>
                <th className="px-4 py-3 font-medium text-right">Taxable</th>
                <th className="px-4 py-3 font-medium text-right">GST</th>
                <th className="px-4 py-3 font-medium text-right">Grand Total</th>
                <th className="px-4 py-3 font-medium text-right">Est. Profit</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotations.map((q) => {
                const cust = customers.find((c) => c.id === q.customerId);
                return (
                  <tr key={q.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0F294A]">{q.quotationNumber}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{q.customerName}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatDate(q.quotationDate)} · Valid {formatDate(q.validUntil)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(q.subtotal)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(q.totalGst)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(q.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {formatINR(q.estimatedProfit)}
                    </td>
                    <td className="px-4 py-3 capitalize font-medium">
                      {q.status === 'converted' ? (
                        <span className="text-emerald-700">Converted ({q.convertedInvoiceNumber})</span>
                      ) : q.status === 'rejected' ? (
                        <span className="text-red-600">Rejected</span>
                      ) : q.status === 'accepted' ? (
                        <span className="text-emerald-700">Accepted</span>
                      ) : (
                        <span className="text-amber-700">{q.status}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {q.status !== 'converted' && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateStatus(q.id, 'accepted')}
                              title="Accept"
                              className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateStatus(q.id, 'rejected')}
                              title="Reject"
                              className="p-1.5 rounded text-red-600 hover:bg-red-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => convertToInvoice(q)}
                              className="flex items-center gap-1 rounded bg-[#0F294A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#163866] whitespace-nowrap"
                            >
                              <ArrowRightCircle className="h-3 w-3" />
                              <span>Convert to Invoice</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => activeBusiness && exportQuotationPdf(q, activeBusiness)}
                          className="p-1.5 rounded text-slate-500 hover:bg-slate-100"
                          title="Download PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={buildWhatsAppShareUrl(
                            cust?.phone,
                            `Quotation ${q.quotationNumber} from ${activeBusiness?.name}: Total ${formatINR(q.grandTotal)} (valid until ${q.validUntil}).`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={createQuotation}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">Create Quotation</h3>
              <button type="button" onClick={() => setBuilderOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Valid Until</label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value=""
                onChange={(e) => {
                  const p = products.find((x) => x.id === e.target.value);
                  if (p) {
                    setItems((prev) => [
                      ...prev,
                      {
                        itemType: 'product',
                        itemId: p.id,
                        name: p.name,
                        hsnSacCode: p.hsnCode,
                        unit: p.unit,
                        quantity: 1,
                        unitPrice: p.wholesalePrice || p.sellingPrice,
                        discountPct: 0,
                        gstRate: p.gstRate,
                        pricingMode: p.pricingMode,
                        costPrice: p.purchasePrice,
                      },
                    ]);
                  }
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="">+ Add Product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ₹{p.wholesalePrice || p.sellingPrice}
                  </option>
                ))}
              </select>

              <select
                value=""
                onChange={(e) => {
                  const s = services.find((x) => x.id === e.target.value);
                  if (s) {
                    setItems((prev) => [
                      ...prev,
                      {
                        itemType: 'service',
                        itemId: s.id,
                        name: s.name,
                        hsnSacCode: s.sacCode,
                        unit: 'Job',
                        quantity: 1,
                        unitPrice: s.servicePrice,
                        discountPct: 0,
                        gstRate: s.gstRate,
                        pricingMode: s.pricingMode,
                        costPrice: 0,
                      },
                    ]);
                  }
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="">+ Add Service...</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — ₹{s.servicePrice}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 w-20">Qty</th>
                    <th className="px-3 py-2 w-24">Price</th>
                    <th className="px-3 py-2 w-20">Disc %</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-2 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-medium">{it.name}</td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) =>
                            setItems((p) =>
                              p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x))
                            )
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={it.unitPrice}
                          onChange={(e) =>
                            setItems((p) =>
                              p.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x))
                            )
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={it.discountPct}
                          onChange={(e) =>
                            setItems((p) =>
                              p.map((x, i) => (i === idx ? { ...x, discountPct: Number(e.target.value) || 0 } : x))
                            )
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        {liveCalc.items[idx]?.lineGrandTotal.toFixed(2)}
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">Additional Charges (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={additionalCharges}
                  onChange={(e) => setAdditionalCharges(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Terms & quotation notes..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(liveCalc.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>GST</span>
                  <span className="font-mono tabular-nums">{formatINR(liveCalc.totalGst)}</span>
                </div>
                <div className="flex justify-between font-semibold text-sm border-t border-slate-200 pt-1.5">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatINR(liveCalc.grandTotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-medium pt-1">
                  <span>Estimated Profit</span>
                  <span className="font-mono tabular-nums">{formatINR(estProfit)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={items.length === 0}
                className="rounded-lg bg-[#0F294A] px-5 py-2 text-xs font-medium text-white hover:bg-[#163866]"
              >
                Save Quotation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
