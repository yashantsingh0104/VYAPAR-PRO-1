import { useEffect, useState } from 'react';
import { Barcode, Download, Package, Pencil, Plus, Search, Upload, Wrench, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAuth } from '../context/AuthContext.tsx';
import { exportToExcel } from '../lib/exporters.ts';
import { formatINR } from '../lib/formatters.ts';
import type { Category, Product, ServiceItem, Supplier } from '../shared/types.ts';

interface EnrichedProduct extends Product {
  stock: {
    availableStock: number;
    stockValue: number;
    isLowStock: boolean;
  };
}

interface ProductFormState {
  name: string;
  productCode: string;
  sku: string;
  barcode: string;
  category: string;
  description: string;
  imageUrl: string;
  purchasePrice: string;
  sellingPrice: string;
  wholesalePrice: string;
  gstRate: number;
  hsnCode: string;
  unit: string;
  openingStock: string;
  minStock: string;
  maxDesiredStock: string;
  preferredSupplierId: string;
  pricingMode: 'exclusive' | 'inclusive';
}

interface ServiceFormState {
  name: string;
  description: string;
  category: string;
  servicePrice: string;
  sacCode: string;
  gstRate: number;
  pricingMode: 'exclusive' | 'inclusive';
}

const IMAGE_PRESETS = [
  { label: 'Mechanical Shaft Seal', url: '/src/assets/images/spare_mechanical_seal_1796673491559.jpg' },
  { label: 'SS-316L Pump Impeller', url: '/src/assets/images/spare_ss_impeller_1796673492646.jpg' },
  { label: 'PTFE Butterfly Valve', url: '/src/assets/images/spare_diaphragm_valve_1796673492761.jpg' },
  { label: 'Gearbox Jaw Coupling', url: '/src/assets/images/spare_gearbox_coupling_1796673492683.jpg' },
  { label: 'SS-316 Filter Element', url: '/src/assets/images/spare_filter_element_1796673493290.jpg' },
  { label: 'Flange Fasteners & Gaskets', url: '/src/assets/images/product_steel_fasteners_1796670276139.jpg' },
];

export function ProductsServicesPage() {
  const { activeBusiness, catalogVersion, apiFetch } = useAuth();
  const [tab, setTab] = useState<'products' | 'services' | 'categories'>('products');
  const [products, setProducts] = useState<EnrichedProduct[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [matchedProduct, setMatchedProduct] = useState<EnrichedProduct | null>(null);

  const [prodModal, setProdModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [srvModal, setSrvModal] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'product' | 'service' | 'expense'>('product');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const createEmptyProdForm = (): ProductFormState => ({
    name: '',
    productCode: '',
    sku: '',
    barcode: '',
    category: 'Pumps & Mechanical Seals',
    description: '',
    imageUrl: '',
    purchasePrice: '',
    sellingPrice: '',
    wholesalePrice: '',
    gstRate: 18,
    hsnCode: '',
    unit: 'Pcs',
    openingStock: '0',
    minStock: '10',
    maxDesiredStock: '60',
    preferredSupplierId: '',
    pricingMode: activeBusiness?.defaultPricingMode || 'exclusive',
  });

  const createEmptySrvForm = (): ServiceFormState => ({
    name: '',
    description: '',
    category: 'Pump Overhaul & Calibration',
    servicePrice: '',
    sacCode: '',
    gstRate: 18,
    pricingMode: activeBusiness?.defaultPricingMode || 'exclusive',
  });

  const [prodForm, setProdForm] = useState<ProductFormState>(createEmptyProdForm);
  const [srvForm, setSrvForm] = useState<ServiceFormState>(createEmptySrvForm);

  const load = async () => {
    try {
      const [pRes, sRes, cRes, supRes] = await Promise.all([
        apiFetch<EnrichedProduct[]>('/api/products'),
        apiFetch<ServiceItem[]>('/api/services'),
        apiFetch<Category[]>('/api/categories'),
        apiFetch<Supplier[]>('/api/suppliers'),
      ]);
      setProducts(pRes);
      setServices(sRes);
      setCategories(cRes);
      setSuppliers(supRes);
      if (matchedProduct) {
        const updated = pRes.find((p) => p.id === matchedProduct.id) || null;
        setMatchedProduct(updated);
      }
    } catch {
      // Handled by AuthContext on 401 or ignored cleanly on unmount
    }
  };

  useEffect(() => {
    setCategoryFilter('all');
    setMatchedProduct(null);
    void load();
  }, [activeBusiness?.id, activeBusiness?.businessType, catalogVersion]);

  const handleBarcodeLookup = (val: string) => {
    setBarcodeQuery(val);
    const q = val.trim().toLowerCase();
    if (!q) {
      setMatchedProduct(null);
      return;
    }
    const found = products.find((p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q);
    setMatchedProduct(found || null);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
    if (rows.length > 0) {
      await apiFetch('/api/products/import', {
        method: 'POST',
        body: JSON.stringify({ items: rows }),
      });
      await load();
    }
    e.target.value = '';
  };

  const openAddProduct = () => {
    setFormError('');
    setEditingProductId(null);
    setProdForm(createEmptyProdForm());
    setProdModal(true);
  };

  const openEditProduct = (p: EnrichedProduct) => {
    setFormError('');
    setEditingProductId(p.id);
    setProdForm({
      name: p.name,
      productCode: p.productCode || '',
      sku: p.sku || '',
      barcode: p.barcode || '',
      category: p.category || 'Pumps & Mechanical Seals',
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      purchasePrice: String(p.purchasePrice ?? 0),
      sellingPrice: String(p.sellingPrice ?? 0),
      wholesalePrice: String(p.wholesalePrice ?? 0),
      gstRate: p.gstRate ?? 18,
      hsnCode: p.hsnCode || '',
      unit: p.unit || 'Pcs',
      openingStock: String(p.openingStock ?? 0),
      minStock: String(p.minStock ?? 0),
      maxDesiredStock: String(p.maxDesiredStock ?? 0),
      preferredSupplierId: p.preferredSupplierId || '',
      pricingMode: p.pricingMode || 'exclusive',
    });
    setProdModal(true);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name: prodForm.name.trim(),
        productCode: prodForm.productCode.trim(),
        sku: prodForm.sku.trim(),
        barcode: prodForm.barcode.trim(),
        category: prodForm.category.trim() || 'General',
        description: prodForm.description.trim(),
        imageUrl: prodForm.imageUrl.trim() || undefined,
        purchasePrice: Math.max(0, Number(prodForm.purchasePrice) || 0),
        sellingPrice: Math.max(0, Number(prodForm.sellingPrice) || 0),
        wholesalePrice: Math.max(0, Number(prodForm.wholesalePrice) || Number(prodForm.sellingPrice) || 0),
        gstRate: Number(prodForm.gstRate),
        hsnCode: prodForm.hsnCode.trim(),
        unit: prodForm.unit.trim() || 'Pcs',
        openingStock: Math.max(0, Number(prodForm.openingStock) || 0),
        minStock: Math.max(0, Number(prodForm.minStock) || 0),
        maxDesiredStock: Math.max(0, Number(prodForm.maxDesiredStock) || 0),
        preferredSupplierId: prodForm.preferredSupplierId || '',
        pricingMode: prodForm.pricingMode,
      };
      if (editingProductId) {
        await apiFetch(`/api/products/${editingProductId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/products', { method: 'POST', body: JSON.stringify(payload) });
      }
      setProdModal(false);
      setEditingProductId(null);
      await load();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const openAddService = () => {
    setFormError('');
    setEditingServiceId(null);
    setSrvForm(createEmptySrvForm());
    setSrvModal(true);
  };

  const openEditService = (s: ServiceItem) => {
    setFormError('');
    setEditingServiceId(s.id);
    setSrvForm({
      name: s.name,
      description: s.description || '',
      category: s.category || 'Pump Overhaul & Calibration',
      servicePrice: String(s.servicePrice ?? 0),
      sacCode: s.sacCode || '',
      gstRate: s.gstRate ?? 18,
      pricingMode: s.pricingMode || 'exclusive',
    });
    setSrvModal(true);
  };

  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name: srvForm.name.trim(),
        description: srvForm.description.trim(),
        category: srvForm.category.trim() || 'Services',
        servicePrice: Math.max(0, Number(srvForm.servicePrice) || 0),
        sacCode: srvForm.sacCode.trim(),
        gstRate: Number(srvForm.gstRate),
        pricingMode: srvForm.pricingMode,
      };
      if (editingServiceId) {
        await apiFetch(`/api/services/${editingServiceId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/services', { method: 'POST', body: JSON.stringify(payload) });
      }
      setSrvModal(false);
      setEditingServiceId(null);
      await load();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save service');
    } finally {
      setSaving(false);
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim(), type: newCatType }),
    });
    setNewCatName('');
    await load();
  };

  const saveCategoryEdit = async (cat: Category) => {
    const trimmed = editingCatName.trim();
    if (!trimmed) return;
    await apiFetch(`/api/categories/${cat.id}`, {
      method: 'PUT',
      body: JSON.stringify({ name: trimmed, type: cat.type }),
    });
    setEditingCatId(null);
    setEditingCatName('');
    await load();
  };

  const productCategories = Array.from(new Set(products.map((p) => p.category)));
  const filteredProducts = products.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    );
  });

  const filteredServices = services.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.sacCode.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Products & Services Catalog</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeBusiness?.name} · {activeBusiness?.businessType} · HSN/SAC taxation, wholesale & retail pricing, barcode lookup & margins
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" />
            <span>Import Excel</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportExcel} />
          </label>
          <button
            type="button"
            onClick={() =>
              exportToExcel({
                sheetName: 'Products',
                rows: products.map((p) => ({
                  name: p.name,
                  sku: p.sku,
                  barcode: p.barcode,
                  category: p.category,
                  hsnCode: p.hsnCode,
                  purchasePrice: p.purchasePrice,
                  sellingPrice: p.sellingPrice,
                  wholesalePrice: p.wholesalePrice,
                  gstRate: p.gstRate,
                  unit: p.unit,
                  availableStock: p.stock.availableStock,
                })),
                filename: 'vyaparpro-products',
              })
            }
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={() => (tab === 'services' ? openAddService() : openAddProduct())}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tab === 'services' ? 'Add Service' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      {/* Tabs + Barcode Scanner Lookup */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'products' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('services')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'services' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Services ({services.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'categories' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Categories ({categories.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Barcode className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={barcodeQuery}
              onChange={(e) => handleBarcodeLookup(e.target.value)}
              placeholder="Barcode lookup (e.g. 8901425001012)..."
              className="w-60 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs font-mono"
            />
          </div>
          {tab !== 'categories' && (
            <>
              {tab === 'products' && (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Categories</option>
                  {productCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search catalog..."
                  className="w-48 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {matchedProduct && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center justify-between text-xs">
          <div>
            <div className="font-semibold text-emerald-900">Barcode Matched: {matchedProduct.name}</div>
            <div className="text-emerald-800 mt-0.5">
              SKU {matchedProduct.sku} · Selling {formatINR(matchedProduct.sellingPrice)} · Available Stock:{' '}
              {matchedProduct.stock.availableStock} {matchedProduct.unit}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditProduct(matchedProduct)}
              className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100"
            >
              Edit Item
            </button>
            <button type="button" onClick={() => handleBarcodeLookup('')} className="text-emerald-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">SKU / Barcode / HSN</th>
                  <th className="px-4 py-3 font-medium text-right">Purchase</th>
                  <th className="px-4 py-3 font-medium text-right">Selling / Wholesale</th>
                  <th className="px-4 py-3 font-medium text-right">Unit Profit</th>
                  <th className="px-4 py-3 font-medium text-right">GST</th>
                  <th className="px-4 py-3 font-medium text-right">Stock</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const unitMargin = p.sellingPrice - p.purchasePrice;
                  const marginPct = p.sellingPrice > 0 ? (unitMargin / p.sellingPrice) * 100 : 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="h-11 w-11 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                          <div className="max-w-xs">
                            <div className="font-medium text-slate-900">{p.name}</div>
                            <div className="text-[11px] text-slate-500">{p.category}</div>
                            {p.description && (
                              <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{p.description}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        <div>{p.sku}</div>
                        <div className="text-slate-400">
                          {p.barcode} · HSN {p.hsnCode}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(p.purchasePrice)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{formatINR(p.sellingPrice)}</div>
                        <div className="text-[11px] text-slate-500">Whl: {formatINR(p.wholesalePrice)}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {formatINR(unitMargin)} ({marginPct.toFixed(1)}%)
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{p.gstRate}%</td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          p.stock.isLowStock ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {p.stock.availableStock} {p.unit}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'services' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredServices.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-5 flex justify-between gap-4">
              <div className="flex gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-[#0F294A] shrink-0">
                  <Wrench className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{s.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{s.description}</p>
                  <div className="text-[11px] text-slate-500 mt-2 font-mono">
                    {s.category} · SAC {s.sacCode} · GST {s.gstRate}%
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end justify-between shrink-0">
                <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatINR(s.servicePrice)}
                </div>
                <button
                  type="button"
                  onClick={() => openEditService(s)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'categories' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <form onSubmit={addCategory} className="flex flex-wrap gap-3">
            <input
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name..."
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs w-64"
            />
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as 'product' | 'service' | 'expense')}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="product">Product Category</option>
              <option value="service">Service Category</option>
              <option value="expense">Expense Category</option>
            </select>
            <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
              Add Category
            </button>
          </form>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 px-4 py-3 flex items-center justify-between gap-2 text-xs">
                {editingCatId === c.id ? (
                  <div className="flex items-center gap-2 w-full">
                    <input
                      value={editingCatName}
                      onChange={(e) => setEditingCatName(e.target.value)}
                      className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => saveCategoryEdit(c)}
                      className="rounded bg-[#0F294A] px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(null);
                        setEditingCatName('');
                      }}
                      className="rounded border border-slate-200 px-2 py-1 text-[11px]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="capitalize text-[11px] text-slate-500">{c.type}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(c.id);
                        setEditingCatName(c.name);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {prodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={saveProduct}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-semibold text-base">
                {editingProductId ? 'Edit Spare Part / Product' : 'Add Spare Part / Product'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setProdModal(false);
                  setEditingProductId(null);
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-600 mb-1">Product / Spare Part Name *</label>
                <input
                  required
                  placeholder="e.g. SiC/Viton Mechanical Shaft Seal (50mm)"
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-600 mb-1">Machine & Industry Specification</label>
                <input
                  placeholder="e.g. Used in oil refinery, dairy pasteurizer & chemical process pumps"
                  value={prodForm.description}
                  onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Product Code</label>
                <input
                  placeholder="VP-SEAL-50"
                  value={prodForm.productCode}
                  onChange={(e) => setProdForm({ ...prodForm, productCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">SKU</label>
                <input
                  placeholder="SIC-MS-050"
                  value={prodForm.sku}
                  onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Barcode</label>
                <input
                  placeholder="Leave blank to auto-generate"
                  value={prodForm.barcode}
                  onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">HSN Code</label>
                <input
                  placeholder="84842000"
                  value={prodForm.hsnCode}
                  onChange={(e) => setProdForm({ ...prodForm, hsnCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Category</label>
                <input
                  list="product-category-options"
                  placeholder="Category"
                  value={prodForm.category}
                  onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <datalist id="product-category-options">
                  {categories
                    .filter((c) => c.type === 'product')
                    .map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Unit</label>
                <input
                  placeholder="Set, Pcs, Kit, Box"
                  value={prodForm.unit}
                  onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Purchase Price (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={prodForm.purchasePrice}
                  onChange={(e) => setProdForm({ ...prodForm, purchasePrice: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Selling Price (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={prodForm.sellingPrice}
                  onChange={(e) => setProdForm({ ...prodForm, sellingPrice: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Wholesale Price (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={prodForm.wholesalePrice}
                  onChange={(e) => setProdForm({ ...prodForm, wholesalePrice: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">GST Rate (%)</label>
                <select
                  value={prodForm.gstRate}
                  onChange={(e) => setProdForm({ ...prodForm, gstRate: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Opening Stock</label>
                <input
                  type="number"
                  min="0"
                  value={prodForm.openingStock}
                  onChange={(e) => setProdForm({ ...prodForm, openingStock: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Min Stock Alert Level</label>
                <input
                  type="number"
                  min="0"
                  value={prodForm.minStock}
                  onChange={(e) => setProdForm({ ...prodForm, minStock: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Target Max Stock</label>
                <input
                  type="number"
                  min="0"
                  value={prodForm.maxDesiredStock}
                  onChange={(e) => setProdForm({ ...prodForm, maxDesiredStock: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Preferred Supplier</label>
                <select
                  value={prodForm.preferredSupplierId}
                  onChange={(e) => setProdForm({ ...prodForm, preferredSupplierId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="">None</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-600 mb-1">Product Image (Select Preset or URL)</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={IMAGE_PRESETS.some((p) => p.url === prodForm.imageUrl) ? prodForm.imageUrl : ''}
                    onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white sm:w-56"
                  >
                    <option value="">Choose spare part image...</option>
                    {IMAGE_PRESETS.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="/src/assets/images/..."
                    value={prodForm.imageUrl}
                    onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setProdModal(false);
                  setEditingProductId(null);
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingProductId ? 'Update Product' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {srvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveService} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-200 pb-2.5">
              <h3 className="font-semibold text-base">{editingServiceId ? 'Edit Service Item' : 'Add Service Item'}</h3>
              <button
                type="button"
                onClick={() => {
                  setSrvModal(false);
                  setEditingServiceId(null);
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</div>
            )}
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">Service Name *</label>
              <input
                required
                placeholder="Service Name"
                value={srvForm.name}
                onChange={(e) => setSrvForm({ ...srvForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">SAC Code</label>
                <input
                  placeholder="998719"
                  value={srvForm.sacCode}
                  onChange={(e) => setSrvForm({ ...srvForm, sacCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Service Price (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="2500"
                  value={srvForm.servicePrice}
                  onChange={(e) => setSrvForm({ ...srvForm, servicePrice: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Category</label>
                <input
                  value={srvForm.category}
                  onChange={(e) => setSrvForm({ ...srvForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">GST Rate (%)</label>
                <select
                  value={srvForm.gstRate}
                  onChange={(e) => setSrvForm({ ...srvForm, gstRate: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">Description</label>
              <textarea
                rows={2}
                placeholder="Description"
                value={srvForm.description}
                onChange={(e) => setSrvForm({ ...srvForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSrvModal(false);
                  setEditingServiceId(null);
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingServiceId ? 'Update Service' : 'Save Service'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
