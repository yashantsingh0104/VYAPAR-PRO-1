import { useEffect, useState } from 'react';
import { Heart, MapPin, Phone, Search, Send, Star, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { NearbyCompany } from '../shared/types.ts';

interface EnrichedCompany extends NearbyCompany {
  isFavorite: boolean;
}

export function NearbyCompaniesPage() {
  const { activeBusiness, apiFetch } = useAuth();
  const [companies, setCompanies] = useState<EnrichedCompany[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<EnrichedCompany | null>(null);
  const [rfqCompany, setRfqCompany] = useState<EnrichedCompany | null>(null);
  const [rfqText, setRfqText] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = async () => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (category !== 'all') params.set('category', category);
    const res = await apiFetch<EnrichedCompany[]>(`/api/nearby-companies?${params.toString()}`);
    setCompanies(res);
    if (!selected && res.length > 0) setSelected(res[0]);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeBusiness?.id, category]);

  const toggleFavorite = async (id: string) => {
    await apiFetch(`/api/nearby-companies/${id}/favorite`, { method: 'POST' });
    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, isFavorite: !c.isFavorite } : c)));
    if (selected?.id === id) setSelected((s) => (s ? { ...s, isFavorite: !s.isFavorite } : null));
  };

  const sendRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfqCompany) return;
    const res = await apiFetch<{ message: string }>(`/api/nearby-companies/${rfqCompany.id}/request-quote`, {
      method: 'POST',
      body: JSON.stringify({ itemsText: rfqText }),
    });
    setFeedback(res.message);
    setRfqCompany(null);
    setRfqText('');
  };

  // Normalize lat/lng onto a clean 400x260 interactive proximity map canvas
  const mapCoords = (c: EnrichedCompany) => {
    const minLat = 18.6;
    const maxLat = 19.25;
    const minLng = 72.8;
    const maxLng = 73.9;
    const x = 35 + ((c.lng - minLng) / (maxLng - minLng)) * 330;
    const y = 230 - ((c.lat - minLat) / (maxLat - minLat)) * 195;
    return { x: Math.max(24, Math.min(376, x)), y: Math.max(24, Math.min(236, y)) };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Companies Near Me</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Discover B2B wholesalers, manufacturers, distributors, transport & packaging partners · Clearly labelled
            demonstration directory
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700 flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="flex gap-2 flex-1"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by company name, product, or city..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
            Search
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {['all', 'Manufacturer', 'Wholesaler', 'Distributor', 'Retailer', 'Transport', 'Packaging'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                category === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {cat === 'all' ? 'All' : cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Directory List */}
        <div className="lg:col-span-7 space-y-3">
          {companies.map((c) => (
            <div
              key={c.id}
              onClick={() => setSelected(c)}
              className={`rounded-xl border bg-white p-4 cursor-pointer transition-colors ${
                selected?.id === c.id ? 'border-[#0F294A]' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-500">
                    {c.category} · {c.city}, {c.state} · {c.distanceKm} km away · Demonstration Listing
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{c.name}</h3>
                  <p className="text-xs text-slate-600 mt-1">{c.address}</p>
                  <div className="mt-2 text-xs text-slate-700">
                    <span className="font-medium">Supplies:</span> {c.products.join(' · ')}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(c.id);
                    }}
                    className={`p-1.5 rounded-lg border border-slate-200 ${
                      c.isFavorite ? 'text-red-600 bg-red-50' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    title="Toggle Favorite"
                  >
                    <Heart className="h-3.5 w-3.5" fill={c.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                  <span className="flex items-center gap-1 text-xs font-mono text-slate-700">
                    <Star className="h-3 w-3 text-amber-500" fill="currentColor" />
                    {c.rating}
                  </span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="font-mono text-slate-500">GSTIN: {c.gstin}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRfqCompany(c);
                    setRfqText(c.products.slice(0, 2).join(', '));
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#163866]"
                >
                  <Send className="h-3 w-3" />
                  <span>Request Quote</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Interactive Proximity Map + Selected Company Profile */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-semibold text-slate-900">Regional Proximity Map</div>
              <span className="text-[11px] text-slate-500">{activeBusiness?.city || 'Mumbai'} Hub</span>
            </div>
            <svg viewBox="0 0 400 260" className="w-full rounded-lg border border-slate-200 bg-slate-50">
              <defs>
                <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
                  <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#e2e8f0" strokeWidth="0.7" />
                </pattern>
              </defs>
              <rect width="400" height="260" fill="url(#grid)" />
              <circle cx="80" cy="110" r="45" fill="none" stroke="#cbd5e1" strokeDasharray="4 4" />
              <circle cx="80" cy="110" r="95" fill="none" stroke="#cbd5e1" strokeDasharray="4 4" />
              <circle cx="80" cy="110" r="155" fill="none" stroke="#cbd5e1" strokeDasharray="4 4" />
              {/* Your Business Pin */}
              <circle cx="80" cy="110" r="6" fill="#16A34A" stroke="#fff" strokeWidth="2" />
              <text x="90" y="114" fontSize="9" fill="#0f172a" fontWeight="600">
                Your Business
              </text>

              {companies.map((c) => {
                const { x, y } = mapCoords(c);
                const isSel = selected?.id === c.id;
                return (
                  <g key={c.id} className="cursor-pointer" onClick={() => setSelected(c)}>
                    <circle
                      cx={x}
                      cy={y}
                      r={isSel ? 8 : 5.5}
                      fill={isSel ? '#DC2626' : '#0F294A'}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text x={x + 9} y={y + 3} fontSize="8.5" fill="#1e293b" fontWeight={isSel ? '700' : '500'}>
                      {c.name.slice(0, 18)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {selected && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="text-[11px] text-slate-500">
                {selected.category} · {selected.distanceKm} km from {activeBusiness?.city}
              </div>
              <h3 className="font-display text-base font-bold text-slate-900">{selected.name}</h3>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <span>{selected.address}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono">{selected.phone}</span>
                </div>
              </div>
              <div className="text-xs text-slate-700 pt-2 border-t border-slate-100">
                <div className="font-medium mb-1">Key Products & Capabilities</div>
                <div>{selected.products.join(', ')}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRfqCompany(selected);
                  setRfqText(selected.products.join(', '));
                }}
                className="w-full rounded-lg bg-[#0F294A] py-2 text-xs font-medium text-white hover:bg-[#163866]"
              >
                Request B2B Quotation
              </button>
            </div>
          )}
        </div>
      </div>

      {rfqCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={sendRfq} className="w-full max-w-md rounded-xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Request Quotation · {rfqCompany.name}</h3>
              <button type="button" onClick={() => setRfqCompany(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={rfqText}
              onChange={(e) => setRfqText(e.target.value)}
              placeholder="Specify products, quantities, and delivery city..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRfqCompany(null)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Send Inquiry
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
