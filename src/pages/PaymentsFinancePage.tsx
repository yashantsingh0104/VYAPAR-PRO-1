import { useEffect, useState } from 'react';
import { CheckSquare, Plus, Square, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatDate, formatINR } from '../lib/formatters.ts';
import type {
  Account,
  Category,
  Customer,
  IncomeExpense,
  Payment,
  PurchaseInvoice,
  SalesInvoice,
  Supplier,
} from '../shared/types.ts';

export function PaymentsFinancePage({ initialAction }: { initialAction?: string }) {
  const { activeBusiness, apiFetch } = useAuth();
  const [tab, setTab] = useState<'payments' | 'income_expense' | 'accounts'>(
    initialAction === 'new-expense' ? 'income_expense' : 'payments'
  );
  const [payments, setPayments] = useState<Payment[]>([]);
  const [incomeExpenses, setIncomeExpenses] = useState<IncomeExpense[]>([]);
  const [accounts, setAccounts] = useState<{ account: Account; balance: number; totalIn: number; totalOut: number }[]>(
    []
  );
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoice[]>([]);
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [payModal, setPayModal] = useState(initialAction === 'new-payment');
  const [ieModal, setIeModal] = useState(initialAction === 'new-expense');
  const [accModal, setAccModal] = useState(false);

  const [payForm, setPayForm] = useState({
    direction: 'inward' as 'inward' | 'outward',
    partyId: '',
    linkedInvoiceId: '',
    amount: 0,
    paymentMethod: 'bank_transfer' as 'cash' | 'upi' | 'bank_transfer' | 'cheque',
    accountId: '',
    date: new Date().toISOString().slice(0, 10),
    reference: '',
    isAdvance: false,
    notes: '',
  });

  const [ieForm, setIeForm] = useState({
    entryType: 'expense' as 'income' | 'expense',
    category: 'Rent',
    date: new Date().toISOString().slice(0, 10),
    amount: 0,
    gstAmount: 0,
    accountId: '',
    partyOrVendor: '',
    reference: '',
    receiptName: '',
    notes: '',
  });

  const [accForm, setAccForm] = useState({
    name: '',
    type: 'bank' as 'cash' | 'bank',
    bankName: '',
    accountNumber: '',
    openingBalance: 0,
  });

  const load = async () => {
    const [pRes, ieRes, accRes, cRes, sRes, invRes, purRes, catRes] = await Promise.all([
      apiFetch<Payment[]>('/api/payments'),
      apiFetch<IncomeExpense[]>('/api/income-expenses'),
      apiFetch<{ account: Account; balance: number; totalIn: number; totalOut: number }[]>('/api/accounts'),
      apiFetch<Customer[]>('/api/customers'),
      apiFetch<Supplier[]>('/api/suppliers'),
      apiFetch<SalesInvoice[]>('/api/sales-invoices'),
      apiFetch<PurchaseInvoice[]>('/api/purchase-invoices'),
      apiFetch<Category[]>('/api/categories'),
    ]);
    setPayments(pRes);
    setIncomeExpenses(ieRes);
    setAccounts(accRes);
    setCustomers(cRes);
    setSuppliers(sRes);
    setSalesInvoices(invRes.filter((i) => i.amountDue > 0 && i.status !== 'cancelled'));
    setPurchaseInvoices(purRes.filter((p) => p.amountPayable > 0 && p.status !== 'cancelled'));
    setCategories(catRes);

    if (accRes.length > 0 && !payForm.accountId) {
      setPayForm((f) => ({ ...f, accountId: accRes[0].account.id }));
      setIeForm((f) => ({ ...f, accountId: accRes[0].account.id }));
    }
    if (cRes.length > 0 && !payForm.partyId) {
      setPayForm((f) => ({ ...f, partyId: cRes[0].id }));
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeBusiness?.id]);

  useEffect(() => {
    if (initialAction === 'new-payment') {
      setTab('payments');
      setPayModal(true);
    } else if (initialAction === 'new-expense') {
      setTab('income_expense');
      setIeModal(true);
    }
  }, [initialAction]);

  const savePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/payments', { method: 'POST', body: JSON.stringify(payForm) });
    setPayModal(false);
    await load();
  };

  const toggleReconcile = async (id: string) => {
    await apiFetch(`/api/payments/${id}/reconcile`, { method: 'POST' });
    await load();
  };

  const saveIncomeExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/income-expenses', { method: 'POST', body: JSON.stringify(ieForm) });
    setIeModal(false);
    await load();
  };

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/accounts', { method: 'POST', body: JSON.stringify(accForm) });
    setAccModal(false);
    await load();
  };

  const totalInward = payments.filter((p) => p.direction === 'inward').reduce((s, p) => s + p.amount, 0);
  const totalOutward = payments.filter((p) => p.direction === 'outward').reduce((s, p) => s + p.amount, 0);
  const totalDirectIncome = incomeExpenses.filter((e) => e.entryType === 'income').reduce((s, e) => s + e.netAmount, 0);
  const totalOperatingExpenses = incomeExpenses
    .filter((e) => e.entryType === 'expense')
    .reduce((s, e) => s + e.netAmount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Payments, Income & Cash/Bank</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Inward receipts, outward vouchers, reconciliation, operating expenses & multi-account balances
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPayModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Record Payment</span>
          </button>
          <button
            type="button"
            onClick={() => setIeModal(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Income / Expense</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Inward Receipts</div>
          <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatINR(totalInward)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Outward Payments</div>
          <div className="mt-1 font-mono text-xl font-semibold text-red-600 tabular-nums">{formatINR(totalOutward)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Other Direct Income</div>
          <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatINR(totalDirectIncome)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Operating Expenses</div>
          <div className="mt-1 font-mono text-xl font-semibold text-red-600 tabular-nums">
            {formatINR(totalOperatingExpenses)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit">
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'payments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Payments & Vouchers ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('income_expense')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'income_expense' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Income & Expenses ({incomeExpenses.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md ${
            tab === 'accounts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Cash & Bank Accounts ({accounts.length})
        </button>
      </div>

      {tab === 'payments' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Voucher #</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Party</th>
                  <th className="px-4 py-3 font-medium">Method & Account</th>
                  <th className="px-4 py-3 font-medium">Linked Invoices</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-center">Reconciled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-[#0F294A]">{p.voucherNumber}</div>
                      <div className="text-[11px] text-slate-500 capitalize">
                        {p.direction} {p.isAdvance ? '· Advance' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(p.date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.partyName}</td>
                    <td className="px-4 py-3">
                      <div className="uppercase text-[11px] font-semibold text-slate-700">
                        {p.paymentMethod.replace('_', ' ')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.accountName} {p.reference ? `· ${p.reference}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-mono text-[11px]">
                      {p.allocations.length > 0
                        ? p.allocations.map((a) => `${a.invoiceNumber} (${formatINR(a.amount)})`).join(', ')
                        : 'Unallocated Advance'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                        p.direction === 'inward' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {p.direction === 'inward' ? '+' : '-'}
                      {formatINR(p.amount)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleReconcile(p.id)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0F294A]"
                      >
                        {p.reconciled ? (
                          <CheckSquare className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-400" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'income_expense' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Type & Category</th>
                  <th className="px-4 py-3 font-medium">Party / Notes</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium text-right">Net Amount</th>
                  <th className="px-4 py-3 font-medium text-right">Total Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incomeExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="px-4 py-3">
                      <div className={`font-semibold ${e.entryType === 'income' ? 'text-emerald-700' : 'text-red-600'}`}>
                        {e.category}
                      </div>
                      <div className="text-[11px] text-slate-500 capitalize">{e.entryType}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{e.partyOrVendor || '—'}</div>
                      <div className="text-[11px] text-slate-500">{e.notes || e.receiptName || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{e.accountName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(e.netAmount)}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                        e.entryType === 'income' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formatINR(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setAccModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Cash / Bank Account</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {accounts.map(({ account, balance, totalIn, totalOut }) => (
              <div key={account.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div>
                  <div className="text-[11px] uppercase text-slate-500 font-medium">{account.type} Account</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{account.name}</h3>
                </div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{formatINR(balance)}</div>
                <div className="grid grid-cols-3 border-t border-slate-100 pt-3 text-[11px]">
                  <div>
                    <div className="text-slate-400">Opening</div>
                    <div className="font-mono tabular-nums">{formatINR(account.openingBalance)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Inflows</div>
                    <div className="font-mono tabular-nums text-emerald-700">+{formatINR(totalIn)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Outflows</div>
                    <div className="font-mono tabular-nums text-red-600">-{formatINR(totalOut)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={savePayment} className="w-full max-w-lg rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Record Payment</h3>
              <button type="button" onClick={() => setPayModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={payForm.direction}
                onChange={(e) => {
                  const dir = e.target.value as 'inward' | 'outward';
                  setPayForm({
                    ...payForm,
                    direction: dir,
                    partyId: dir === 'inward' ? customers[0]?.id || '' : suppliers[0]?.id || '',
                    linkedInvoiceId: '',
                  });
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="inward">Inward Receipt (Customer)</option>
                <option value="outward">Outward Payment (Supplier)</option>
              </select>
              <input
                type="date"
                value={payForm.date}
                onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <select
              value={payForm.partyId}
              onChange={(e) => setPayForm({ ...payForm, partyId: e.target.value, linkedInvoiceId: '' })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {(payForm.direction === 'inward' ? customers : suppliers).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={payForm.linkedInvoiceId}
              onChange={(e) => {
                const invId = e.target.value;
                let autoAmt = payForm.amount;
                if (payForm.direction === 'inward') {
                  const inv = salesInvoices.find((i) => i.id === invId);
                  if (inv) autoAmt = inv.amountDue;
                } else {
                  const pur = purchaseInvoices.find((p) => p.id === invId);
                  if (pur) autoAmt = pur.amountPayable;
                }
                setPayForm({ ...payForm, linkedInvoiceId: invId, amount: autoAmt });
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="">Advance / Unlinked Payment</option>
              {payForm.direction === 'inward'
                ? salesInvoices
                    .filter((i) => i.customerId === payForm.partyId)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.invoiceNumber} — Due {formatINR(i.amountDue)}
                      </option>
                    ))
                : purchaseInvoices
                    .filter((p) => p.supplierId === payForm.partyId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.purchaseNumber} — Payable {formatINR(p.amountPayable)}
                      </option>
                    ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                min={1}
                step="0.01"
                placeholder="Amount (₹)"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) || 0 })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
              <select
                value={payForm.paymentMethod}
                onChange={(e) =>
                  setPayForm({
                    ...payForm,
                    paymentMethod: e.target.value as 'cash' | 'upi' | 'bank_transfer' | 'cheque',
                  })
                }
                className="rounded-lg border border-slate-200 px-2 py-2 text-xs bg-white"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
              </select>
              <select
                value={payForm.accountId}
                onChange={(e) => setPayForm({ ...payForm, accountId: e.target.value })}
                className="rounded-lg border border-slate-200 px-2 py-2 text-xs bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>
                    {a.account.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              placeholder="UTR / Reference / Cheque #"
              value={payForm.reference}
              onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Income / Expense Modal */}
      {ieModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveIncomeExpense} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Add Income / Expense</h3>
              <button type="button" onClick={() => setIeModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={ieForm.entryType}
                onChange={(e) => {
                  const t = e.target.value as 'income' | 'expense';
                  setIeForm({ ...ieForm, entryType: t, category: t === 'income' ? 'Commission' : 'Rent' });
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="expense">Expense</option>
                <option value="income">Other Income</option>
              </select>
              <input
                type="date"
                value={ieForm.date}
                onChange={(e) => setIeForm({ ...ieForm, date: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                list="ie-cats"
                required
                placeholder="Category"
                value={ieForm.category}
                onChange={(e) => setIeForm({ ...ieForm, category: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <datalist id="ie-cats">
                {categories
                  .filter((c) => c.type === ieForm.entryType)
                  .map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
              </datalist>
              <select
                value={ieForm.accountId}
                onChange={(e) => setIeForm({ ...ieForm, accountId: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>
                    {a.account.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Total Amount (₹)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={ieForm.amount}
                  onChange={(e) => setIeForm({ ...ieForm, amount: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Recoverable GST (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={ieForm.gstAmount}
                  onChange={(e) => setIeForm({ ...ieForm, gstAmount: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <input
              placeholder="Vendor / Source"
              value={ieForm.partyOrVendor}
              onChange={(e) => setIeForm({ ...ieForm, partyOrVendor: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>{ieForm.receiptName || 'Attach Receipt (Optional)'}</span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => setIeForm({ ...ieForm, receiptName: e.target.files?.[0]?.name || '' })}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIeModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save Entry
              </button>
            </div>
          </form>
        </div>
      )}

      {accModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveAccount} className="w-full max-w-sm rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <h3 className="font-semibold text-base">Add Cash / Bank Account</h3>
            <input
              required
              placeholder="Account Name"
              value={accForm.name}
              onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <select
              value={accForm.type}
              onChange={(e) => setAccForm({ ...accForm, type: e.target.value as 'cash' | 'bank' })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="bank">Bank Account</option>
              <option value="cash">Cash Account</option>
            </select>
            <input
              type="number"
              placeholder="Opening Balance (₹)"
              value={accForm.openingBalance}
              onChange={(e) => setAccForm({ ...accForm, openingBalance: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAccModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save Account
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
