import { useEffect, useMemo, useState } from 'react';
import { Calculator, Download, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { CalculationInspectorModal } from '../components/CalculationInspectorModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { exportPurchasePdf } from '../lib/exporters.ts';
import { formatDate, formatINR } from '../lib/formatters.ts';
import { calculateDocumentTotals } from '../shared/calculationEngine.ts';
import type { Account, LineItemInput, Product, PurchaseInvoice, Supplier } from '../shared/types.ts';

export function PurchasesPage({ initialAction }: { initialAction?: string }) {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [accounts, setAccounts] = useState<{ account: Account; balance: number }[]>([]);
  const [builderOpen, setBuilderOpen] = useState(initialAction === 'new');
  const [error, setError] = useState('');

  // Form State
  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [itcEligible, setItcEligible] = useState(true);
  const [billAttachmentName, setBillAttachmentName] = useState('');
  const [items, setItems] = useState<LineItemInput[]>([]);
  const [transportCharges, setTransportCharges] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [invoiceDiscount, setInvoiceDiscount] = useState(0);
  const [initialPayment, setInitialPayment] = useState(0);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [notes, setNotes] = useState('');

  const [inspectedPurchase, setInspectedPurchase] = useState<PurchaseInvoice | null>(null);
  const [returnPurchase, setReturnPurchase] = useState<PurchaseInvoice | null>(null);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<number, number>>({});

  const load = async () => {
    try {
      const [pRes, sRes, prodRes, accRes] = await Promise.all([
        apiFetch<PurchaseInvoice[]>('/api/purchase-invoices'),
        apiFetch<Supplier[]>('/api/suppliers'),
        apiFetch<Product[]>('/api/products'),
        apiFetch<{ account: Account; balance: number }[]>('/api/accounts'),
      ]);
      setPurchases(pRes);
      setSuppliers(sRes.filter((s) => !s.archived));
      setProducts(prodRes);
      setAccounts(accRes);
      if (!supplierId && sRes.length > 0) setSupplierId(sRes[0].id);
      if (!paymentAccountId && accRes.length > 0) setPaymentAccountId(accRes[0].account.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load purchases');
    }
  };

  useEffect(() => {
    load();
  }, [activeBusiness?.id, activeBusiness?.businessType, catalogVersion]);

  useEffect(() => {
    if (initialAction === 'new') setBuilderOpen(true);
  }, [initialAction]);

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);

  const liveCalc = useMemo(() => {
    return calculateDocumentTotals({
      rawItems: items,
      businessStateCode: activeBusiness?.stateCode || '27',
      partyStateCode: selectedSupplier?.stateCode || activeBusiness?.stateCode || '27',
      transportCharges,
      additionalCharges,
      invoiceDiscount,
      roundingMode: activeBusiness?.roundingMode || 'nearest',
    });
  }, [items, activeBusiness, selectedSupplier, transportCharges, additionalCharges, invoiceDiscount]);

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || items.length === 0) return;
    setError('');
    try {
      await apiFetch('/api/purchase-invoices', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          supplierInvoiceNumber,
          purchaseDate,
          dueDate,
          itcEligible,
          billAttachmentName,
          items,
          transportCharges,
          additionalCharges,
          invoiceDiscount,
          initialPayment,
          paymentAccountId,
          notes,
        }),
      });
      setBuilderOpen(false);
      setItems([]);
      setSupplierInvoiceNumber('');
      setTransportCharges(0);
      setAdditionalCharges(0);
      setInvoiceDiscount(0);
      setInitialPayment(0);
      setBillAttachmentName('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to record purchase');
    }
  };

  const handlePurchaseReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnPurchase) return;
    const returnItems = returnPurchase.items
      .map((it, idx) => ({ ...it, quantity: Number(returnQtyMap[idx]) || 0 }))
      .filter((it) => it.quantity > 0);
    if (returnItems.length === 0) return;
    await apiFetch(`/api/purchase-invoices/${returnPurchase.id}/return`, {
      method: 'POST',
      body: JSON.stringify({ items: returnItems, reason: 'Defective or excess supplier stock returned' }),
    });
    setReturnPurchase(null);
    setReturnQtyMap({});
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Purchase Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Supplier bills, Input Tax Credit (ITC) tracking, automatic stock inward updates & Debit Notes
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBuilderOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163866] self-start"
        >
          <Plus className="h-4 w-4" />
          <span>Record Purchase Bill</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">{error}</div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">Purchase # / Bill #</th>
                <th className="px-4 py-3 font-medium">Supplier</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium text-right">Taxable</th>
                <th className="px-4 py-3 font-medium text-right">Input GST</th>
                <th className="px-4 py-3 font-medium text-right">Total</th>
                <th className="px-4 py-3 font-medium text-right">Payable</th>
                <th className="px-4 py-3 font-medium">ITC / Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((pur) => (
                <tr key={pur.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-[#0F294A]">{pur.purchaseNumber}</div>
                    <div className="text-[11px] text-slate-500">Bill: {pur.supplierInvoiceNumber}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{pur.supplierName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{pur.supplierGstin || 'Unregistered'}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(pur.purchaseDate)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(pur.subtotal)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(pur.totalGst)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(pur.grandTotal)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                      pur.amountPayable > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(pur.amountPayable)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="capitalize font-medium text-slate-800">{pur.status.replace('_', ' ')}</div>
                    <div className="text-[10px] text-slate-500">
                      {pur.itcEligible && pur.supplierGstin ? 'ITC Eligible' : 'Ineligible ITC'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectedPurchase(pur)}
                        className="p-1.5 rounded text-slate-500 hover:bg-slate-100"
                        title="Inspect Calculation"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => activeBusiness && exportPurchasePdf(pur, activeBusiness)}
                        className="p-1.5 rounded text-slate-500 hover:bg-slate-100"
                        title="Download PDF"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReturnPurchase(pur);
                          setReturnQtyMap({});
                        }}
                        className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-red-600"
                        title="Purchase Return / Debit Note"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSavePurchase}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">Record Purchase Invoice</h3>
                <p className="text-xs text-slate-500">Confirmed purchases automatically increase warehouse stock</p>
              </div>
              <button type="button" onClick={() => setBuilderOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.stateCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Invoice #</label>
                <input
                  required
                  value={supplierInvoiceNumber}
                  onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                  placeholder="SUP/26-27/102"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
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
                        quantity: 10,
                        unitPrice: p.purchasePrice,
                        discountPct: 0,
                        gstRate: p.gstRate,
                        pricingMode: 'exclusive',
                        costPrice: p.purchasePrice,
                      },
                    ]);
                  }
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="">+ Add Purchased Product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Last cost ₹{p.purchasePrice})
                  </option>
                ))}
              </select>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Attach Supplier Bill</label>
                <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span className="truncate">{billAttachmentName || 'Choose PDF / Image...'}</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => setBillAttachmentName(e.target.files?.[0]?.name || '')}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 pb-2">
                <input
                  type="checkbox"
                  checked={itcEligible}
                  onChange={(e) => setItcEligible(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Eligible for Input Tax Credit (ITC)</span>
              </label>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2 w-20">Qty</th>
                    <th className="px-3 py-2 w-28">Purchase Rate</th>
                    <th className="px-3 py-2 w-20">Disc %</th>
                    <th className="px-3 py-2 w-20">GST %</th>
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
                          step="0.01"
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
                      <td className="px-3 py-2 font-mono">{it.gstRate}%</td>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Transport Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={transportCharges}
                    onChange={(e) => setTransportCharges(Number(e.target.value) || 0)}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Additional Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={additionalCharges}
                    onChange={(e) => setAdditionalCharges(Number(e.target.value) || 0)}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Purchase Discount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={invoiceDiscount}
                    onChange={(e) => setInvoiceDiscount(Number(e.target.value) || 0)}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Paid Now (₹)</label>
                  <input
                    type="number"
                    min={0}
                    max={liveCalc.grandTotal}
                    value={initialPayment}
                    onChange={(e) => setInitialPayment(Number(e.target.value) || 0)}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Account</label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.account.id} value={a.account.id}>
                        {a.account.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span>Taxable Purchase</span>
                  <span className="font-mono tabular-nums">{formatINR(liveCalc.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Input GST ({liveCalc.supplyType === 'inter_state' ? 'IGST' : 'CGST+SGST'})</span>
                  <span className="font-mono tabular-nums">{formatINR(liveCalc.totalGst)}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t border-slate-200 pt-2">
                  <span>Purchase Total</span>
                  <span className="font-mono tabular-nums">{formatINR(liveCalc.grandTotal)}</span>
                </div>
                <div className="flex justify-between text-red-600 font-semibold">
                  <span>Amount Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(Math.max(0, liveCalc.grandTotal - initialPayment))}
                  </span>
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
                Confirm Purchase & Update Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {returnPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handlePurchaseReturn}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Purchase Return (Debit Note) · {returnPurchase.purchaseNumber}</h3>
              <button type="button" onClick={() => setReturnPurchase(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            {returnPurchase.items.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between border border-slate-200 rounded-lg p-3 text-xs">
                <div>
                  <div className="font-medium">{it.name}</div>
                  <div className="text-slate-500">Purchased: {it.quantity} {it.unit}</div>
                </div>
                <input
                  type="number"
                  min={0}
                  max={it.quantity}
                  value={returnQtyMap[idx] || 0}
                  onChange={(e) => setReturnQtyMap((prev) => ({ ...prev, [idx]: Number(e.target.value) || 0 }))}
                  className="w-20 rounded border border-slate-200 px-2 py-1 text-right font-mono"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReturnPurchase(null)} className="rounded border border-slate-200 px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded bg-red-600 px-4 py-1.5 text-xs font-medium text-white">
                Issue Debit Note & Reduce Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {inspectedPurchase && (
        <CalculationInspectorModal
          open={Boolean(inspectedPurchase)}
          onClose={() => setInspectedPurchase(null)}
          title={`${inspectedPurchase.purchaseNumber} · ${inspectedPurchase.supplierName}`}
          items={inspectedPurchase.items}
          trace={inspectedPurchase.calculationTrace}
          subtotal={inspectedPurchase.subtotal}
          totalGst={inspectedPurchase.totalGst}
          totalCgst={inspectedPurchase.totalCgst}
          totalSgst={inspectedPurchase.totalSgst}
          totalIgst={inspectedPurchase.totalIgst}
          transportCharges={inspectedPurchase.transportCharges}
          additionalCharges={inspectedPurchase.additionalCharges}
          invoiceDiscount={inspectedPurchase.invoiceDiscount}
          grandTotal={inspectedPurchase.grandTotal}
        />
      )}
    </div>
  );
}
