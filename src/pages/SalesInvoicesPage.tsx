import { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Calculator,
  CheckCircle,
  Download,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CalculationInspectorModal } from '../components/CalculationInspectorModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { exportSalesInvoicePdf } from '../lib/exporters.ts';
import { buildWhatsAppShareUrl, formatDate, formatINR } from '../lib/formatters.ts';
import { calculateDocumentTotals } from '../shared/calculationEngine.ts';
import type {
  Account,
  Customer,
  InvoiceStatus,
  LineItemInput,
  PricingMode,
  Product,
  SalesInvoice,
  ServiceItem,
} from '../shared/types.ts';

interface Props {
  initialAction?: string;
}

export function SalesInvoicesPage({ initialAction }: Props) {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [accounts, setAccounts] = useState<{ account: Account; balance: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  // Builder Modal
  const [builderOpen, setBuilderOpen] = useState(initialAction === 'new');
  const [customerId, setCustomerId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
  const [barcodeInput, setBarcodeInput] = useState('');
  const [items, setItems] = useState<LineItemInput[]>([]);
  const [transportCharges, setTransportCharges] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [invoiceDiscount, setInvoiceDiscount] = useState(0);
  const [initialPayment, setInitialPayment] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'bank_transfer' | 'cheque'>('upi');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Inspector & Print / Return Modals
  const [inspectedInvoice, setInspectedInvoice] = useState<SalesInvoice | null>(null);
  const [returnInvoice, setReturnInvoice] = useState<SalesInvoice | null>(null);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<number, number>>({});
  const [returnReason, setReturnReason] = useState('Damaged or excess stock returned');

  const [payModalInvoice, setPayModalInvoice] = useState<SalesInvoice | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payRef, setPayRef] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [invRes, custRes, prodRes, srvRes, accRes] = await Promise.all([
        apiFetch<SalesInvoice[]>('/api/sales-invoices'),
        apiFetch<Customer[]>('/api/customers'),
        apiFetch<Product[]>('/api/products'),
        apiFetch<ServiceItem[]>('/api/services'),
        apiFetch<{ account: Account; balance: number }[]>('/api/accounts'),
      ]);
      setInvoices(invRes);
      setCustomers(custRes.filter((c) => !c.archived));
      setProducts(prodRes);
      setServices(srvRes);
      setAccounts(accRes);
      if (!customerId && custRes.length > 0) setCustomerId(custRes[0].id);
      if (!paymentAccountId && accRes.length > 0) setPaymentAccountId(accRes[0].account.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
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
      transportCharges,
      additionalCharges,
      invoiceDiscount,
      roundingMode: activeBusiness?.roundingMode || 'nearest',
    });
  }, [items, activeBusiness, selectedCustomer, transportCharges, additionalCharges, invoiceDiscount]);

  const addProductLine = (prod: Product) => {
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.itemType === 'product' && i.itemId === prod.id);
      if (existingIdx >= 0) {
        return prev.map((it, idx) => (idx === existingIdx ? { ...it, quantity: it.quantity + 1 } : it));
      }
      return [
        ...prev,
        {
          itemType: 'product',
          itemId: prod.id,
          name: prod.name,
          hsnSacCode: prod.hsnCode,
          unit: prod.unit,
          quantity: 1,
          unitPrice: prod.sellingPrice,
          discountPct: 0,
          gstRate: prod.gstRate,
          pricingMode: prod.pricingMode,
          costPrice: prod.purchasePrice,
        },
      ];
    });
  };

  const addServiceLine = (srv: ServiceItem) => {
    setItems((prev) => [
      ...prev,
      {
        itemType: 'service',
        itemId: srv.id,
        name: srv.name,
        hsnSacCode: srv.sacCode,
        unit: 'Job',
        quantity: 1,
        unitPrice: srv.servicePrice,
        discountPct: 0,
        gstRate: srv.gstRate,
        pricingMode: srv.pricingMode,
        costPrice: 0,
      },
    ]);
  };

  const handleBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const match = products.find(
      (p) => p.barcode.toLowerCase() === code || p.sku.toLowerCase() === code || p.productCode.toLowerCase() === code
    );
    if (match) {
      addProductLine(match);
      setBarcodeInput('');
      setError('');
    } else {
      setError(`No product matched barcode/SKU "${barcodeInput}"`);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || items.length === 0) {
      setError('Select a customer and add at least one product or service');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('/api/sales-invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          invoiceDate,
          dueDate,
          items,
          transportCharges,
          additionalCharges,
          invoiceDiscount,
          initialPayment,
          paymentMethod,
          paymentAccountId,
          notes,
        }),
      });
      setBuilderOpen(false);
      setItems([]);
      setTransportCharges(0);
      setAdditionalCharges(0);
      setInvoiceDiscount(0);
      setInitialPayment(0);
      setNotes('');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save invoice');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice || payAmount <= 0) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          direction: 'inward',
          partyId: payModalInvoice.customerId,
          linkedInvoiceId: payModalInvoice.id,
          amount: payAmount,
          paymentMethod,
          accountId: paymentAccountId,
          reference: payRef || `PAY-${payModalInvoice.invoiceNumber}`,
        }),
      });
      setPayModalInvoice(null);
      setPayRef('');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Payment recording failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSalesReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnInvoice) return;
    const returnItems = returnInvoice.items
      .map((it, idx) => ({ ...it, quantity: Number(returnQtyMap[idx]) || 0 }))
      .filter((it) => it.quantity > 0);
    if (returnItems.length === 0) {
      setError('Enter return quantity for at least one item');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/sales-invoices/${returnInvoice.id}/return`, {
        method: 'POST',
        body: JSON.stringify({ items: returnItems, reason: returnReason }),
      });
      setReturnInvoice(null);
      setReturnQtyMap({});
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sales return failed');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q);
  });

  const statusText = (s: InvoiceStatus) => {
    if (s === 'paid') return <span className="text-emerald-700 font-semibold">Paid</span>;
    if (s === 'partially_paid') return <span className="text-amber-700 font-semibold">Partial</span>;
    if (s === 'overdue') return <span className="text-red-600 font-semibold">Overdue</span>;
    if (s === 'cancelled') return <span className="text-slate-400 font-semibold">Cancelled</span>;
    return <span className="text-slate-700 font-semibold">Unpaid</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Sales & GST Invoices</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Automated GST splitting (CGST/SGST/IGST), barcode billing, partial payments & Credit Notes
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBuilderOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163866] whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>New Sales Invoice</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 flex justify-between items-center">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'paid', 'partially_paid', 'unpaid', 'overdue', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice # or customer..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Invoices Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-medium">Invoice #</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Date / Due</th>
                <th className="px-4 py-3 font-medium text-right">Taxable</th>
                <th className="px-4 py-3 font-medium text-right">GST</th>
                <th className="px-4 py-3 font-medium text-right">Grand Total</th>
                <th className="px-4 py-3 font-medium text-right">Balance Due</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Loading invoices...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No invoices match this filter.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const cust = customers.find((c) => c.id === inv.customerId);
                  const waText = `Hello ${inv.customerName}, Invoice ${inv.invoiceNumber} dated ${inv.invoiceDate} for ${formatINR(inv.grandTotal)}. Balance due: ${formatINR(inv.amountDue)}. Regards, ${activeBusiness?.name}`;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-[#0F294A]">{inv.invoiceNumber}</div>
                        {inv.quotationNumber && (
                          <div className="text-[10px] text-slate-500">From {inv.quotationNumber}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{inv.customerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {inv.supplyType === 'inter_state' ? 'Inter-State IGST' : 'Intra-State CGST+SGST'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        <div>{formatDate(inv.invoiceDate)}</div>
                        <div className="text-[11px] text-slate-400">Due {formatDate(inv.dueDate)}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(inv.subtotal)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectedInvoice(inv)}
                          className="font-mono tabular-nums text-[#0F294A] underline decoration-dotted hover:text-blue-700"
                          title="Inspect GST & calculation breakdown"
                        >
                          {formatINR(inv.totalGst)}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(inv.grandTotal)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          inv.amountDue > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(inv.amountDue)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{statusText(inv.status)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {inv.amountDue > 0 && inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModalInvoice(inv);
                                setPayAmount(inv.amountDue);
                              }}
                              className="rounded px-2 py-1 text-[11px] font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              title="Record Payment"
                            >
                              Collect
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInspectedInvoice(inv)}
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Inspect Calculation Formulas"
                          >
                            <Calculator className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => activeBusiness && exportSalesInvoicePdf(inv, activeBusiness)}
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Download PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Print Invoice"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={buildWhatsAppShareUrl(cust?.phone, waText)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50"
                            title="Share via WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                          {inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnInvoice(inv);
                                setReturnQtyMap({});
                              }}
                              className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-red-600"
                              title="Sales Return / Credit Note"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Sales Invoice Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6">
          <div className="w-full max-w-5xl max-h-[94vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">Create Sales Invoice</h2>
                <p className="text-xs text-slate-500">
                  Live Calculation Engine active ·{' '}
                  {liveCalc.supplyType === 'inter_state' ? 'Inter-State Supply (IGST)' : 'Intra-State Supply (CGST + SGST)'}
                </p>
              </div>
              <button type="button" onClick={() => setBuilderOpen(false)} className="rounded-lg p-2 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="p-6 space-y-6">
              {/* Top Details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.stateName} · {c.stateCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Add Product / Service / Barcode Scanner */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Barcode className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      <input
                        value={barcodeInput}
                        onChange={(e) => setBarcodeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleBarcodeScan(e);
                          }
                        }}
                        placeholder="Scan barcode or SKU + Enter..."
                        className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleBarcodeScan}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100"
                    >
                      Scan
                    </button>
                  </div>

                  <select
                    value=""
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      if (prod) addProductLine(prod);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">+ Add Product from Catalog...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — ₹{p.sellingPrice} (GST {p.gstRate}%)
                      </option>
                    ))}
                  </select>

                  <select
                    value=""
                    onChange={(e) => {
                      const srv = services.find((s) => s.id === e.target.value);
                      if (srv) addServiceLine(srv);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">+ Add Service...</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — ₹{s.servicePrice} (GST {s.gstRate}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Item</th>
                      <th className="px-3 py-2.5 font-medium w-20">Qty</th>
                      <th className="px-3 py-2.5 font-medium w-28">Unit Price</th>
                      <th className="px-3 py-2.5 font-medium w-20">Disc %</th>
                      <th className="px-3 py-2.5 font-medium w-24">GST %</th>
                      <th className="px-3 py-2.5 font-medium w-28">Pricing</th>
                      <th className="px-3 py-2.5 font-medium text-right">Taxable</th>
                      <th className="px-3 py-2.5 font-medium text-right">GST</th>
                      <th className="px-3 py-2.5 font-medium text-right">Total</th>
                      <th className="px-2 py-2.5 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-6 text-center text-slate-400">
                          Scan a barcode or select products/services above to calculate totals.
                        </td>
                      </tr>
                    ) : (
                      items.map((raw, idx) => {
                        const calcItem = liveCalc.items[idx];
                        return (
                          <tr key={idx}>
                            <td className="px-3 py-2">
                              <div className="font-medium text-slate-900">{raw.name}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {raw.itemType === 'product' ? 'HSN' : 'SAC'} {raw.hsnSacCode || '—'}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min={1}
                                value={raw.quantity}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, quantity: Number(e.target.value) || 0 } : p))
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
                                value={raw.unitPrice}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, unitPrice: Number(e.target.value) || 0 } : p))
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
                                step="0.5"
                                value={raw.discountPct}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, discountPct: Number(e.target.value) || 0 } : p))
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={raw.gstRate}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, gstRate: Number(e.target.value) } : p))
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-1.5 py-1 bg-white font-mono"
                              >
                                {[0, 5, 12, 18, 28].map((r) => (
                                  <option key={r} value={r}>
                                    {r}%
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={raw.pricingMode}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((p, i) =>
                                      i === idx ? { ...p, pricingMode: e.target.value as PricingMode } : p
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-1.5 py-1 bg-white"
                              >
                                <option value="exclusive">Excl. GST</option>
                                <option value="inclusive">Incl. GST</option>
                              </select>
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {calcItem?.taxableAmount.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {calcItem?.gstAmount.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                              {calcItem?.lineGrandTotal.toFixed(2)}
                            </td>
                            <td className="px-2 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Charges, Payment & Live Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                  <div className="text-xs font-semibold text-slate-900">Charges, Discounts & Payment</div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Transport (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={transportCharges}
                        onChange={(e) => setTransportCharges(Number(e.target.value) || 0)}
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Additional (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={additionalCharges}
                        onChange={(e) => setAdditionalCharges(Number(e.target.value) || 0)}
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Invoice Disc (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={invoiceDiscount}
                        onChange={(e) => setInvoiceDiscount(Number(e.target.value) || 0)}
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Amount Paid Now (₹)</label>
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
                      <label className="block text-[11px] text-slate-600 mb-1">Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as 'upi' | 'cash' | 'bank_transfer' | 'cheque')}
                        className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="upi">UPI</option>
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="cheque">Cheque</option>
                      </select>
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
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setInitialPayment(liveCalc.grandTotal)}
                      className="text-[11px] font-medium text-emerald-700 hover:underline"
                    >
                      Mark Full Paid ({formatINR(liveCalc.grandTotal)})
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => setInitialPayment(0)}
                      className="text-[11px] font-medium text-slate-600 hover:underline"
                    >
                      Credit / Unpaid
                    </button>
                  </div>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Invoice remarks or delivery LR details..."
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                  <div className="font-semibold text-slate-900 mb-2">Automatic Calculation Summary</div>
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal (Taxable Value)</span>
                    <span className="font-mono tabular-nums text-slate-900">{formatINR(liveCalc.subtotal)}</span>
                  </div>
                  {liveCalc.supplyType === 'intra_state' ? (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>CGST</span>
                        <span className="font-mono tabular-nums text-slate-900">{formatINR(liveCalc.totalCgst)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>SGST</span>
                        <span className="font-mono tabular-nums text-slate-900">{formatINR(liveCalc.totalSgst)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-slate-600">
                      <span>IGST</span>
                      <span className="font-mono tabular-nums text-slate-900">{formatINR(liveCalc.totalIgst)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Transport + Additional − Inv. Discount</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatINR(transportCharges + additionalCharges - invoiceDiscount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Rounding ({liveCalc.calculationTrace.roundingMode})</span>
                    <span className="font-mono tabular-nums">
                      {liveCalc.calculationTrace.roundingAdjustment >= 0 ? '+' : ''}
                      {liveCalc.calculationTrace.roundingAdjustment.toFixed(2)}
                    </span>
                  </div>
                  <div className="border-t border-slate-200 pt-2 flex justify-between text-base font-bold text-slate-900">
                    <span>Grand Total</span>
                    <span className="font-mono tabular-nums">{formatINR(liveCalc.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-xs pt-1">
                    <span className="text-slate-600">Balance Due After Initial Payment</span>
                    <span className="font-mono tabular-nums font-semibold text-red-600">
                      {formatINR(Math.max(0, liveCalc.grandTotal - initialPayment))}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || items.length === 0}
                  className="flex items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2 text-xs font-medium text-white hover:bg-[#163866] disabled:opacity-50"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>{submitting ? 'Saving...' : 'Generate GST Invoice'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      {payModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Collect Payment · {payModalInvoice.invoiceNumber}</h3>
              <button type="button" onClick={() => setPayModalInvoice(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600">
              Customer: <span className="font-medium text-slate-900">{payModalInvoice.customerName}</span> · Due:{' '}
              <span className="font-mono font-semibold text-red-600">{formatINR(payModalInvoice.amountDue)}</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount Received (₹)</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'upi' | 'cash' | 'bank_transfer' | 'cheque')}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Deposit Account</label>
                <select
                  value={paymentAccountId}
                  onChange={(e) => setPaymentAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a.account.id} value={a.account.id}>
                      {a.account.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reference / UTR #</label>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UPI / NEFT Ref"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModalInvoice(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                {submitting ? 'Saving...' : 'Save Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sales Return / Credit Note Modal */}
      {returnInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSalesReturn}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Sales Return & Credit Note · {returnInvoice.invoiceNumber}
              </h3>
              <button type="button" onClick={() => setReturnInvoice(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {returnInvoice.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between border border-slate-200 rounded-lg p-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{it.name}</div>
                    <div className="text-slate-500">Sold Qty: {it.quantity} {it.unit}</div>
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
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Return Reason</label>
              <input
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnInvoice(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Issue Credit Note & Restore Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Calculation Engine Inspector */}
      {inspectedInvoice && (
        <CalculationInspectorModal
          open={Boolean(inspectedInvoice)}
          onClose={() => setInspectedInvoice(null)}
          title={`${inspectedInvoice.invoiceNumber} · ${inspectedInvoice.customerName}`}
          items={inspectedInvoice.items}
          trace={inspectedInvoice.calculationTrace}
          subtotal={inspectedInvoice.subtotal}
          totalGst={inspectedInvoice.totalGst}
          totalCgst={inspectedInvoice.totalCgst}
          totalSgst={inspectedInvoice.totalSgst}
          totalIgst={inspectedInvoice.totalIgst}
          transportCharges={inspectedInvoice.transportCharges}
          additionalCharges={inspectedInvoice.additionalCharges}
          invoiceDiscount={inspectedInvoice.invoiceDiscount}
          grandTotal={inspectedInvoice.grandTotal}
        />
      )}
    </div>
  );
}
