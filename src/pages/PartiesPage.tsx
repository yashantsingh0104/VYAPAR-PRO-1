import { useEffect, useState } from 'react';
import { Archive, BookOpen, Download, MessageCircle, Plus, Search, Ticket, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { exportTableToPdf, exportToExcel } from '../lib/exporters.ts';
import { buildWhatsAppShareUrl, formatDate, formatINR } from '../lib/formatters.ts';
import type { LedgerLine } from '../shared/calculationEngine.ts';
import type { BusinessMember, Complaint, Customer, Supplier } from '../shared/types.ts';

interface EnrichedCustomer extends Customer {
  outstandingBalance: number;
  totalPurchases: number;
  totalPaid: number;
}

interface EnrichedSupplier extends Supplier {
  outstandingPayable: number;
  totalPurchased: number;
  totalPaid: number;
}

export function PartiesPage() {
  const { activeBusiness, apiFetch } = useAuth();
  const [tab, setTab] = useState<'customers' | 'suppliers' | 'care'>('customers');
  const [customers, setCustomers] = useState<EnrichedCustomer[]>([]);
  const [suppliers, setSuppliers] = useState<EnrichedSupplier[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Add Customer / Supplier / Ticket Modals
  const [custModal, setCustModal] = useState(false);
  const [supModal, setSupModal] = useState(false);
  const [ticketModal, setTicketModal] = useState(false);

  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    stateName: activeBusiness?.stateName || 'Maharashtra',
    stateCode: activeBusiness?.stateCode || '27',
    gstin: '',
    openingBalance: 0,
    creditLimit: 100000,
  });

  const [supForm, setSupForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    stateName: activeBusiness?.stateName || 'Maharashtra',
    stateCode: activeBusiness?.stateCode || '27',
    gstin: '',
    openingBalance: 0,
  });

  const [ticketForm, setTicketForm] = useState({
    customerId: '',
    type: 'complaint' as 'complaint' | 'service_request' | 'inquiry',
    subject: '',
    description: '',
    priority: 'medium' as 'low' | 'medium' | 'high',
    assignedToId: '',
    followUpDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  });

  // Ledger Drawer/Modal
  const [ledgerData, setLedgerData] = useState<{
    title: string;
    subtitle: string;
    outstanding: number;
    entries: LedgerLine[];
  } | null>(null);

  // Selected Ticket Interaction
  const [activeTicket, setActiveTicket] = useState<Complaint | null>(null);
  const [interactionNote, setInteractionNote] = useState('');

  const load = async () => {
    const [cRes, sRes, cmpRes, empRes] = await Promise.all([
      apiFetch<EnrichedCustomer[]>('/api/customers'),
      apiFetch<EnrichedSupplier[]>('/api/suppliers'),
      apiFetch<Complaint[]>('/api/complaints'),
      apiFetch<{ employees: BusinessMember[] }>('/api/employees'),
    ]);
    setCustomers(cRes);
    setSuppliers(sRes);
    setComplaints(cmpRes);
    setMembers(empRes.employees);
    if (!ticketForm.customerId && cRes.length > 0) {
      setTicketForm((p) => ({ ...p, customerId: cRes[0].id }));
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeBusiness?.id]);

  const openCustomerLedger = async (c: EnrichedCustomer) => {
    const res = await apiFetch<{ outstanding: number; entries: LedgerLine[] }>(`/api/customers/${c.id}/ledger`);
    setLedgerData({
      title: `Customer Ledger · ${c.name}`,
      subtitle: `GSTIN: ${c.gstin || 'Unregistered'} · Phone: ${c.phone}`,
      outstanding: res.outstanding,
      entries: res.entries,
    });
  };

  const openSupplierLedger = async (s: EnrichedSupplier) => {
    const res = await apiFetch<{ outstanding: number; entries: LedgerLine[] }>(`/api/suppliers/${s.id}/ledger`);
    setLedgerData({
      title: `Supplier Ledger · ${s.name}`,
      subtitle: `GSTIN: ${s.gstin || 'Unregistered'} · Contact: ${s.contactPerson || s.phone}`,
      outstanding: res.outstanding,
      entries: res.entries,
    });
  };

  const saveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/customers', { method: 'POST', body: JSON.stringify(custForm) });
    setCustModal(false);
    setCustForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      stateName: activeBusiness?.stateName || 'Maharashtra',
      stateCode: activeBusiness?.stateCode || '27',
      gstin: '',
      openingBalance: 0,
      creditLimit: 100000,
    });
    await load();
  };

  const saveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
    setSupModal(false);
    setSupForm({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      stateName: activeBusiness?.stateName || 'Maharashtra',
      stateCode: activeBusiness?.stateCode || '27',
      gstin: '',
      openingBalance: 0,
    });
    await load();
  };

  const saveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/complaints', { method: 'POST', body: JSON.stringify(ticketForm) });
    setTicketModal(false);
    setTicketForm((p) => ({ ...p, subject: '', description: '' }));
    await load();
  };

  const updateTicket = async (id: string, body: Record<string, unknown>) => {
    const updated = await apiFetch<Complaint>(`/api/complaints/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    setActiveTicket(updated);
    await load();
  };

  const toggleArchiveCustomer = async (c: EnrichedCustomer) => {
    await apiFetch(`/api/customers/${c.id}`, {
      method: 'PUT',
      body: JSON.stringify({ archived: !c.archived }),
    });
    await load();
  };

  const q = search.trim().toLowerCase();
  const filteredCustomers = customers.filter(
    (c) => (showArchived || !c.archived) && (c.name.toLowerCase().includes(q) || c.phone.includes(q))
  );
  const filteredSuppliers = suppliers.filter(
    (s) => (showArchived || !s.archived) && (s.name.toLowerCase().includes(q) || s.phone.includes(q))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Customers, Suppliers & Care</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Party ledgers, credit limits, smart payment reminders & service tickets
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === 'customers' && (
            <button
              type="button"
              onClick={() => setCustModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Customer</span>
            </button>
          )}
          {tab === 'suppliers' && (
            <button
              type="button"
              onClick={() => setSupModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Supplier</span>
            </button>
          )}
          {tab === 'care' && (
            <button
              type="button"
              onClick={() => setTicketModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log Care Ticket</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'customers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Customers ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'suppliers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Suppliers ({suppliers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('care')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'care' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Customer Care ({complaints.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            <span>Show Archived</span>
          </label>
          <div className="relative w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Customers Table */}
      {tab === 'customers' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">GSTIN / State</th>
                  <th className="px-4 py-3 font-medium text-right">Credit Limit</th>
                  <th className="px-4 py-3 font-medium text-right">Billed</th>
                  <th className="px-4 py-3 font-medium text-right">Received</th>
                  <th className="px-4 py-3 font-medium text-right">Outstanding</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map((c) => {
                  const reminderMsg = `Namaste ${c.name}, gentle payment reminder from ${activeBusiness?.name}. Your current outstanding balance is ${formatINR(c.outstandingBalance)}. Please share payment confirmation at your earliest convenience.`;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.phone} · {c.city}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-slate-700">{c.gstin || 'Unregistered'}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.stateName} ({c.stateCode})
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {formatINR(c.creditLimit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(c.totalPurchases)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatINR(c.totalPaid)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          c.outstandingBalance > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(c.outstandingBalance)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openCustomerLedger(c)}
                            className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-[#0F294A] hover:bg-slate-100"
                          >
                            <BookOpen className="h-3 w-3" />
                            <span>Ledger</span>
                          </button>
                          {c.outstandingBalance > 0 && (
                            <a
                              href={buildWhatsAppShareUrl(c.phone, reminderMsg)}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50"
                              title="Send WhatsApp Payment Reminder"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleArchiveCustomer(c)}
                            className="p-1.5 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title={c.archived ? 'Restore' : 'Archive'}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Suppliers Table */}
      {tab === 'suppliers' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Supplier</th>
                  <th className="px-4 py-3 font-medium">GSTIN / State</th>
                  <th className="px-4 py-3 font-medium text-right">Total Purchased</th>
                  <th className="px-4 py-3 font-medium text-right">Total Paid</th>
                  <th className="px-4 py-3 font-medium text-right">Payable</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{s.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.contactPerson} · {s.phone} · {s.city}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-slate-700">{s.gstin || 'Unregistered'}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.stateName} ({s.stateCode})
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(s.totalPurchased)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(s.totalPaid)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                        s.outstandingPayable > 0 ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(s.outstandingPayable)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openSupplierLedger(s)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-[#0F294A] hover:bg-slate-100"
                      >
                        <BookOpen className="h-3 w-3" />
                        <span>Ledger</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Customer Care Tickets */}
      {tab === 'care' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {complaints.map((cmp) => (
            <div key={cmp.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {cmp.ticketNumber} · {cmp.type.replace('_', ' ')} · Follow-up {formatDate(cmp.followUpDate)}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{cmp.subject}</h3>
                  <div className="text-xs text-slate-600 mt-0.5">Customer: {cmp.customerName}</div>
                </div>
                <span
                  className={`text-xs font-semibold capitalize ${
                    cmp.status === 'resolved' || cmp.status === 'closed'
                      ? 'text-emerald-700'
                      : cmp.priority === 'high'
                      ? 'text-red-600'
                      : 'text-amber-700'
                  }`}
                >
                  {cmp.status.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-600">{cmp.description}</p>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">Assigned: {cmp.assignedToName || 'Unassigned'}</span>
                <button
                  type="button"
                  onClick={() => setActiveTicket(cmp)}
                  className="flex items-center gap-1 font-medium text-[#0F294A] hover:underline"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  <span>Manage & Log Interaction ({cmp.interactions.length})</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ledger Modal */}
      {ledgerData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">{ledgerData.title}</h3>
                <p className="text-xs text-slate-500">{ledgerData.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportTableToPdf({
                      title: ledgerData.title,
                      subtitle: ledgerData.subtitle,
                      columns: ['Date', 'Voucher', 'Type', 'Description', 'Debit', 'Credit', 'Balance'],
                      rows: ledgerData.entries.map((e) => [
                        e.date,
                        e.voucherNumber,
                        e.type,
                        e.description,
                        e.debit.toFixed(2),
                        e.credit.toFixed(2),
                        e.runningBalance.toFixed(2),
                      ]),
                      filename: 'party-ledger',
                    })
                  }
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToExcel({
                      sheetName: 'Ledger',
                      rows: ledgerData.entries.map((e) => ({
                        Date: e.date,
                        Voucher: e.voucherNumber,
                        Type: e.type,
                        Description: e.description,
                        Debit: e.debit,
                        Credit: e.credit,
                        RunningBalance: e.runningBalance,
                      })),
                      filename: 'party-ledger',
                    })
                  }
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                >
                  Excel
                </button>
                <button type="button" onClick={() => setLedgerData(null)} className="p-1.5">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-6">
              <div className="mb-4 flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs">
                <span className="font-medium text-slate-600">Net Closing Balance</span>
                <span
                  className={`font-mono text-base font-bold tabular-nums ${
                    ledgerData.outstanding > 0 ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {formatINR(ledgerData.outstanding)}
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Voucher</th>
                    <th className="px-3 py-2">Type & Details</th>
                    <th className="px-3 py-2 text-right">Debit</th>
                    <th className="px-3 py-2 text-right">Credit</th>
                    <th className="px-3 py-2 text-right">Running Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerData.entries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600">{formatDate(e.date)}</td>
                      <td className="px-3 py-2 font-mono font-medium">{e.voucherNumber}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{e.type}</div>
                        <div className="text-[11px] text-slate-500">{e.description}</div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{e.debit > 0 ? formatINR(e.debit) : '—'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700">
                        {e.credit > 0 ? formatINR(e.credit) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        {formatINR(e.runningBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {custModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveCustomer} className="w-full max-w-lg rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Add New Customer</h3>
              <button type="button" onClick={() => setCustModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              placeholder="Customer / Company Name"
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Phone"
                value={custForm.phone}
                onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Email"
                value={custForm.email}
                onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="GSTIN"
                value={custForm.gstin}
                onChange={(e) => setCustForm({ ...custForm, gstin: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono uppercase"
              />
              <input
                placeholder="State Name"
                value={custForm.stateName}
                onChange={(e) => setCustForm({ ...custForm, stateName: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="State Code (e.g. 27)"
                value={custForm.stateCode}
                onChange={(e) => setCustForm({ ...custForm, stateCode: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <input
              placeholder="Address & City"
              value={custForm.address}
              onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Opening Balance (₹)</label>
                <input
                  type="number"
                  value={custForm.openingBalance}
                  onChange={(e) => setCustForm({ ...custForm, openingBalance: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Credit Limit (₹)</label>
                <input
                  type="number"
                  value={custForm.creditLimit}
                  onChange={(e) => setCustForm({ ...custForm, creditLimit: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCustModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Supplier Modal */}
      {supModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveSupplier} className="w-full max-w-lg rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Register Supplier</h3>
              <button type="button" onClick={() => setSupModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              placeholder="Supplier Company Name"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Contact Person"
                value={supForm.contactPerson}
                onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Phone"
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="GSTIN"
                value={supForm.gstin}
                onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono uppercase"
              />
              <input
                placeholder="City"
                value={supForm.city}
                onChange={(e) => setSupForm({ ...supForm, city: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="State Code"
                value={supForm.stateCode}
                onChange={(e) => setSupForm({ ...supForm, stateCode: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSupModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Customer Care Ticket Modal */}
      {ticketModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveTicket} className="w-full max-w-lg rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Log Customer Care Ticket</h3>
              <button type="button" onClick={() => setTicketModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={ticketForm.customerId}
              onChange={(e) => setTicketForm({ ...ticketForm, customerId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={ticketForm.type}
                onChange={(e) =>
                  setTicketForm({ ...ticketForm, type: e.target.value as 'complaint' | 'service_request' | 'inquiry' })
                }
                className="rounded-lg border border-slate-200 px-2 py-2 text-xs bg-white"
              >
                <option value="complaint">Complaint</option>
                <option value="service_request">Service Request</option>
                <option value="inquiry">Inquiry</option>
              </select>
              <select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value as 'low' | 'medium' | 'high' })}
                className="rounded-lg border border-slate-200 px-2 py-2 text-xs bg-white"
              >
                <option value="low">Low Priority</option>
                <option value="medium">Medium</option>
                <option value="high">High Priority</option>
              </select>
              <select
                value={ticketForm.assignedToId}
                onChange={(e) => setTicketForm({ ...ticketForm, assignedToId: e.target.value })}
                className="rounded-lg border border-slate-200 px-2 py-2 text-xs bg-white"
              >
                <option value="">Assign Staff...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              placeholder="Ticket Subject"
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              placeholder="Issue or service request details..."
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTicketModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Create Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ticket Interaction Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs font-mono text-slate-500">{activeTicket.ticketNumber}</div>
                <h3 className="text-base font-semibold text-slate-900">{activeTicket.subject}</h3>
              </div>
              <button type="button" onClick={() => setActiveTicket(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600">Status:</label>
              <select
                value={activeTicket.status}
                onChange={(e) => updateTicket(activeTicket.id, { status: e.target.value })}
                className="rounded border border-slate-200 px-2.5 py-1 text-xs bg-white"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto bg-slate-50 rounded-lg p-3">
              {activeTicket.interactions.length === 0 ? (
                <div className="text-xs text-slate-400">No interaction notes logged yet.</div>
              ) : (
                activeTicket.interactions.map((i) => (
                  <div key={i.id} className="text-xs border-b border-slate-200/70 pb-2 last:border-0">
                    <div className="font-medium text-slate-900">
                      {i.author} · <span className="text-slate-400 font-normal">{i.date}</span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{i.note}</div>
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={interactionNote}
                onChange={(e) => setInteractionNote(e.target.value)}
                placeholder="Add follow-up or resolution note..."
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!interactionNote.trim()) return;
                  await updateTicket(activeTicket.id, { interactionNote });
                  setInteractionNote('');
                }}
                className="rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
              >
                Log Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
