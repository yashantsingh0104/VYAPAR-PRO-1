import { useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatDate, formatINR } from '../lib/formatters.ts';
import type { Product, StockMovement, Warehouse } from '../shared/types.ts';

interface StockProduct extends Product {
  stock: {
    openingStock: number;
    stockInward: number;
    stockOutward: number;
    stockSold: number;
    stockPurchased: number;
    damagedStock: number;
    availableStock: number;
    unitCost: number;
    stockValue: number;
    isLowStock: boolean;
    suggestedPurchaseQty: number;
    avgDailySales: number;
    estimatedDaysRemaining: number | null;
  };
}

export function InventoryPage() {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [products, setProducts] = useState<StockProduct[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [tab, setTab] = useState<'overview' | 'movements' | 'warehouses'>('overview');

  const [adjustModal, setAdjustModal] = useState(false);
  const [transferModal, setTransferModal] = useState(false);
  const [whModal, setWhModal] = useState(false);
  const [error, setError] = useState('');

  const [adjForm, setAdjForm] = useState({
    productId: '',
    warehouseId: '',
    adjustmentType: 'increase' as 'increase' | 'decrease' | 'damaged',
    quantity: 1,
    notes: '',
  });

  const [trfForm, setTrfForm] = useState({
    productId: '',
    fromWarehouseId: '',
    toWarehouseId: '',
    quantity: 1,
    notes: '',
  });

  const [whForm, setWhForm] = useState({ name: '', location: '' });

  const load = async () => {
    const [pRes, wRes, mRes] = await Promise.all([
      apiFetch<StockProduct[]>('/api/products'),
      apiFetch<Warehouse[]>('/api/warehouses'),
      apiFetch<StockMovement[]>('/api/stock/movements'),
    ]);
    setProducts(pRes);
    setWarehouses(wRes);
    setMovements(mRes);
    if (pRes.length > 0 && !adjForm.productId) {
      setAdjForm((f) => ({ ...f, productId: pRes[0].id }));
      setTrfForm((f) => ({ ...f, productId: pRes[0].id }));
    }
    if (wRes.length > 0 && !adjForm.warehouseId) {
      setAdjForm((f) => ({ ...f, warehouseId: wRes[0].id }));
      setTrfForm((f) => ({
        ...f,
        fromWarehouseId: wRes[0].id,
        toWarehouseId: wRes[1]?.id || wRes[0].id,
      }));
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeBusiness?.id, activeBusiness?.businessType, catalogVersion]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/stock/adjust', { method: 'POST', body: JSON.stringify(adjForm) });
      setAdjustModal(false);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Stock adjustment failed');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/warehouses/transfer', { method: 'POST', body: JSON.stringify(trfForm) });
      setTransferModal(false);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Warehouse transfer failed');
    }
  };

  const handleAddWh = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/warehouses', { method: 'POST', body: JSON.stringify(whForm) });
    setWhModal(false);
    setWhForm({ name: '', location: '' });
    await load();
  };

  const totalValuation = products.reduce((s, p) => s + p.stock.stockValue, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Stock & Warehouse Inventory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Valuation Method: {activeBusiness?.valuationMethod === 'fifo' ? 'FIFO' : 'Weighted Average'} · Total
            Stock Value: <span className="font-mono font-semibold text-slate-900">{formatINR(totalValuation)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAdjustModal(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Stock Adjustment</span>
          </button>
          <button
            type="button"
            onClick={() => setTransferModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Warehouse Transfer</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">{error}</div>
      )}

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'overview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Stock Valuation & Reorder
        </button>
        <button
          type="button"
          onClick={() => setTab('movements')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'movements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Movement History ({movements.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('warehouses')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'warehouses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Warehouses ({warehouses.length})
        </button>
      </div>

      {tab === 'overview' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium text-right">Opening</th>
                  <th className="px-4 py-3 font-medium text-right">Inward</th>
                  <th className="px-4 py-3 font-medium text-right">Outward / Sold</th>
                  <th className="px-4 py-3 font-medium text-right">Available</th>
                  <th className="px-4 py-3 font-medium text-right">Unit Cost</th>
                  <th className="px-4 py-3 font-medium text-right">Stock Value</th>
                  <th className="px-4 py-3 font-medium text-right">Days Left</th>
                  <th className="px-4 py-3 font-medium text-right">Reorder Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {p.sku} · Min {p.minStock}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{p.stock.openingStock}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                      +{p.stock.stockInward}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-red-600">
                      -{p.stock.stockOutward} ({p.stock.stockSold} sold)
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-bold ${
                        p.stock.isLowStock ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      {p.stock.availableStock} {p.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(p.stock.unitCost)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatINR(p.stock.stockValue)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {p.stock.estimatedDaysRemaining !== null ? `${p.stock.estimatedDaysRemaining}d` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F294A]">
                      {p.stock.suggestedPurchaseQty > 0 ? `+${p.stock.suggestedPurchaseQty}` : 'OK'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Warehouse</th>
                  <th className="px-4 py-3 font-medium">Movement Type</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium text-right">Qty Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{formatDate(m.date)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{m.productName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{m.warehouseName}</td>
                    <td className="px-4 py-2.5 capitalize text-slate-700">{m.type.replace('_', ' ')}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{m.referenceNumber}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                        m.quantityChange >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'warehouses' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setWhModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Warehouse</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {warehouses.map((w) => (
              <div key={w.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{w.name}</h3>
                    <p className="text-xs text-slate-500">{w.location}</p>
                  </div>
                  {w.isPrimary && <span className="text-[11px] font-semibold text-[#0F294A]">Primary Hub</span>}
                </div>
                <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
                  {products.map((p) => (
                    <div key={p.id} className="flex justify-between text-slate-700">
                      <span className="truncate pr-2">{p.name}</span>
                      <span className="font-mono tabular-nums font-medium">
                        {p.warehouseStock[w.id] || 0} {p.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleAdjust} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Stock Adjustment / Damaged Stock</h3>
              <button type="button" onClick={() => setAdjustModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={adjForm.productId}
              onChange={(e) => setAdjForm({ ...adjForm, productId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={adjForm.warehouseId}
              onChange={(e) => setAdjForm({ ...adjForm, warehouseId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={adjForm.adjustmentType}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, adjustmentType: e.target.value as 'increase' | 'decrease' | 'damaged' })
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="increase">Increase Stock (+)</option>
                <option value="decrease">Decrease Stock (-)</option>
                <option value="damaged">Damaged / Write-Off (-)</option>
              </select>
              <input
                type="number"
                min={1}
                value={adjForm.quantity}
                onChange={(e) => setAdjForm({ ...adjForm, quantity: Number(e.target.value) || 1 })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <input
              placeholder="Reason / audit note"
              value={adjForm.notes}
              onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Apply Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {transferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleTransfer} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Inter-Warehouse Stock Transfer</h3>
              <button type="button" onClick={() => setTransferModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={trfForm.productId}
              onChange={(e) => setTrfForm({ ...trfForm, productId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">From Warehouse</label>
                <select
                  value={trfForm.fromWarehouseId}
                  onChange={(e) => setTrfForm({ ...trfForm, fromWarehouseId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">To Warehouse</label>
                <select
                  value={trfForm.toWarehouseId}
                  onChange={(e) => setTrfForm({ ...trfForm, toWarehouseId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <input
              type="number"
              min={1}
              value={trfForm.quantity}
              onChange={(e) => setTrfForm({ ...trfForm, quantity: Number(e.target.value) || 1 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTransferModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Transfer Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {whModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleAddWh} className="w-full max-w-sm rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <h3 className="font-semibold text-base">New Warehouse</h3>
            <input
              required
              placeholder="Warehouse Name"
              value={whForm.name}
              onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              placeholder="City / Location"
              value={whForm.location}
              onChange={(e) => setWhForm({ ...whForm, location: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setWhModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
