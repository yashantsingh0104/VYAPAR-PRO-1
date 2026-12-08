import { useEffect, useState } from 'react';
import { Briefcase, CalendarCheck, Play, Plus, RotateCcw, Shield, Upload, X } from 'lucide-react';
import { useAuth, type BusinessWithRole } from '../context/AuthContext.tsx';
import { BRAND_NAME, BRAND_TAGLINE, setCustomBrandLogo, triggerSplashPreview, useBrandLogo } from '../lib/brand.ts';
import { formatDate, formatINR } from '../lib/formatters.ts';
import { BUSINESS_TYPES, type AttendanceRecord, type AuditLog, type BusinessMember, type BusinessType, type UserRole } from '../shared/types.ts';

interface EnrichedEmployee extends BusinessMember {
  invoicesCount: number;
  salesTotal: number;
}

const CUSTOM_INDUSTRY_OPTION = '__custom__';
const isPresetBusinessType = (val: string) => (BUSINESS_TYPES as readonly string[]).includes(val);

export function TeamAndSettingsPage({ initialAction }: { initialAction?: string }) {
  const {
    user,
    businesses,
    activeBusiness,
    switchBusiness,
    addBusinessLocally,
    updateActiveBusinessLocally,
    refreshSession,
    apiFetch,
  } = useAuth();
  const { logoUrl, isCustom } = useBrandLogo();

  const [tab, setTab] = useState<'business' | 'team' | 'audit' | 'profile'>(
    initialAction === 'new-business' ? 'business' : 'business'
  );
  const [employees, setEmployees] = useState<EnrichedEmployee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Business Settings Form
  const [bizForm, setBizForm] = useState({
    name: activeBusiness?.name || '',
    legalName: activeBusiness?.legalName || '',
    businessType: (activeBusiness?.businessType || 'Wholesaler') as BusinessType,
    gstin: activeBusiness?.gstin || '',
    stateName: activeBusiness?.stateName || 'Maharashtra',
    stateCode: activeBusiness?.stateCode || '27',
    city: activeBusiness?.city || '',
    address: activeBusiness?.address || '',
    phone: activeBusiness?.phone || '',
    invoicePrefix: activeBusiness?.invoicePrefix || 'INV-26',
    quotationPrefix: activeBusiness?.quotationPrefix || 'QTN-26',
    purchasePrefix: activeBusiness?.purchasePrefix || 'PUR-26',
    roundingMode: activeBusiness?.roundingMode || 'nearest',
    valuationMethod: activeBusiness?.valuationMethod || 'weighted_average',
    defaultPricingMode: activeBusiness?.defaultPricingMode || 'exclusive',
  });
  const [bizUseCustomType, setBizUseCustomType] = useState(
    activeBusiness ? !isPresetBusinessType(activeBusiness.businessType) : false
  );

  // Profile Form
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');

  // Modals
  const [newBizModal, setNewBizModal] = useState(initialAction === 'new-business');
  const [newBizForm, setNewBizForm] = useState({
    name: '',
    businessType: 'Automobile Industry' as BusinessType,
    gstin: '',
    city: 'Pune',
    stateName: 'Maharashtra',
    stateCode: '27',
  });
  const [newBizUseCustom, setNewBizUseCustom] = useState(false);
  const [newBizCustomIndustry, setNewBizCustomIndustry] = useState('');
  const [newBizCustomCategories, setNewBizCustomCategories] = useState('');
  const [newBizError, setNewBizError] = useState('');
  const [creatingBiz, setCreatingBiz] = useState(false);

  const [empModal, setEmpModal] = useState(false);
  const [empForm, setEmpForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'staff' as UserRole,
    department: 'Sales',
    designation: 'Billing Executive',
    salaryMonthly: 25000,
    password: '',
  });

  const load = async () => {
    try {
      const [empRes, audRes] = await Promise.all([
        apiFetch<{ employees: EnrichedEmployee[]; attendance: AttendanceRecord[] }>('/api/employees'),
        apiFetch<AuditLog[]>('/api/audit-logs'),
      ]);
      setEmployees(empRes.employees);
      setAttendance(empRes.attendance);
      setAuditLogs(audRes);
    } catch {
      // ignore if restricted
    }
  };

  useEffect(() => {
    if (activeBusiness) {
      setBizForm({
        name: activeBusiness.name,
        legalName: activeBusiness.legalName,
        businessType: activeBusiness.businessType,
        gstin: activeBusiness.gstin,
        stateName: activeBusiness.stateName,
        stateCode: activeBusiness.stateCode,
        city: activeBusiness.city,
        address: activeBusiness.address,
        phone: activeBusiness.phone,
        invoicePrefix: activeBusiness.invoicePrefix,
        quotationPrefix: activeBusiness.quotationPrefix,
        purchasePrefix: activeBusiness.purchasePrefix,
        roundingMode: activeBusiness.roundingMode,
        valuationMethod: activeBusiness.valuationMethod,
        defaultPricingMode: activeBusiness.defaultPricingMode,
      });
      setBizUseCustomType(!isPresetBusinessType(activeBusiness.businessType));
    }
    load();
  }, [activeBusiness?.id]);

  useEffect(() => {
    if (initialAction === 'new-business') {
      setNewBizError('');
      setNewBizModal(true);
    }
  }, [initialAction]);

  const openNewBizModal = () => {
    setNewBizError('');
    setNewBizModal(true);
  };

  const closeNewBizModal = () => {
    setNewBizModal(false);
    setNewBizError('');
  };

  const saveBusinessSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const effectiveType = bizForm.businessType.trim();
    if (!effectiveType) {
      setError('Please enter a Type of Business or Custom Industry Name.');
      return;
    }
    try {
      const updated = await apiFetch<BusinessWithRole>('/api/businesses/current', {
        method: 'PUT',
        body: JSON.stringify({ ...bizForm, businessType: effectiveType }),
      });
      updateActiveBusinessLocally(updated);
      setMessage('Business profile & calculation engine settings updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update settings');
    }
  };

  const createBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewBizError('');
    const effectiveBusinessType = (newBizUseCustom ? newBizCustomIndustry : newBizForm.businessType).trim();
    if (!effectiveBusinessType) {
      setNewBizError('Please enter your custom industry name.');
      return;
    }
    setCreatingBiz(true);
    try {
      const created = await apiFetch<BusinessWithRole>('/api/businesses', {
        method: 'POST',
        body: JSON.stringify({
          ...newBizForm,
          businessType: effectiveBusinessType,
          customCategories: newBizUseCustom ? newBizCustomCategories : undefined,
        }),
      });
      addBusinessLocally(created);
      setNewBizModal(false);
      setNewBizForm({ name: '', businessType: 'Automobile Industry', gstin: '', city: 'Pune', stateName: 'Maharashtra', stateCode: '27' });
      setNewBizUseCustom(false);
      setNewBizCustomIndustry('');
      setNewBizCustomCategories('');
      setMessage(`Switched to new isolated business workspace: ${created.name} (${created.businessType})`);
    } catch (err: unknown) {
      setNewBizError(err instanceof Error ? err.message : 'Failed to create business');
    } finally {
      setCreatingBiz(false);
    }
  };

  const addEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/employees', { method: 'POST', body: JSON.stringify(empForm) });
      setEmpModal(false);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add employee');
    }
  };

  const markAttendance = async (memberId: string, status: 'present' | 'half_day' | 'absent') => {
    await apiFetch('/api/employees/attendance', {
      method: 'POST',
      body: JSON.stringify({ memberId, status }),
    });
    await load();
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ name: profileName, phone: profilePhone }),
    });
    await refreshSession();
    setMessage('User profile updated.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Team, Businesses & Settings</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Multi-business isolation, RBAC permissions, attendance, audit logs & calculation engine configuration
          </p>
        </div>
        <button
          type="button"
          onClick={openNewBizModal}
          className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white self-start"
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>Create New Business</span>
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

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit">
        {[
          { id: 'business', label: 'Business & Calculation Settings' },
          { id: 'team', label: `Employees & Attendance (${employees.length})` },
          { id: 'audit', label: `Audit Trail (${auditLogs.length})` },
          { id: 'profile', label: 'User Profile & Workspaces' },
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

      {tab === 'business' && (
        <form onSubmit={saveBusinessSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 max-w-4xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
              <input
                value={bizForm.name}
                onChange={(e) => setBizForm({ ...bizForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Legal Entity Name</label>
              <input
                value={bizForm.legalName}
                onChange={(e) => setBizForm({ ...bizForm, legalName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type of Business / Industry</label>
              <select
                value={bizUseCustomType || !isPresetBusinessType(bizForm.businessType) ? CUSTOM_INDUSTRY_OPTION : bizForm.businessType}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_INDUSTRY_OPTION) {
                    setBizUseCustomType(true);
                    if (isPresetBusinessType(bizForm.businessType)) {
                      setBizForm({ ...bizForm, businessType: '' });
                    }
                  } else {
                    setBizUseCustomType(false);
                    setBizForm({ ...bizForm, businessType: val as BusinessType });
                  }
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {BUSINESS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value={CUSTOM_INDUSTRY_OPTION}>+ Create Custom Industry Type...</option>
              </select>
              {(bizUseCustomType || !isPresetBusinessType(bizForm.businessType)) && (
                <input
                  required
                  placeholder="Enter custom industry (e.g. Textile Machinery)"
                  value={bizForm.businessType}
                  onChange={(e) => setBizForm({ ...bizForm, businessType: e.target.value })}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F294A] focus:outline-none"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN</label>
              <input
                value={bizForm.gstin}
                onChange={(e) => setBizForm({ ...bizForm, gstin: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
                <input
                  value={bizForm.stateName}
                  onChange={(e) => setBizForm({ ...bizForm, stateName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">State Code</label>
                <input
                  value={bizForm.stateCode}
                  onChange={(e) => setBizForm({ ...bizForm, stateCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registered Address</label>
              <input
                value={bizForm.address}
                onChange={(e) => setBizForm({ ...bizForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Calculation Engine & Numbering Policy</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Rounding Rule</label>
                <select
                  value={bizForm.roundingMode}
                  onChange={(e) =>
                    setBizForm({ ...bizForm, roundingMode: e.target.value as 'nearest' | 'floor' | 'ceil' | 'none' })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="nearest">Nearest Rupee (Standard)</option>
                  <option value="floor">Round Down (Floor)</option>
                  <option value="ceil">Round Up (Ceil)</option>
                  <option value="none">Exact Paise (No Rounding)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Inventory Valuation Method</label>
                <select
                  value={bizForm.valuationMethod}
                  onChange={(e) =>
                    setBizForm({ ...bizForm, valuationMethod: e.target.value as 'weighted_average' | 'fifo' })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="weighted_average">Weighted Average Cost</option>
                  <option value="fifo">FIFO (First-In, First-Out)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Default Pricing Mode</label>
                <select
                  value={bizForm.defaultPricingMode}
                  onChange={(e) =>
                    setBizForm({ ...bizForm, defaultPricingMode: e.target.value as 'exclusive' | 'inclusive' })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="exclusive">GST Exclusive</option>
                  <option value="inclusive">GST Inclusive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sales Invoice Prefix</label>
                <input
                  value={bizForm.invoicePrefix}
                  onChange={(e) => setBizForm({ ...bizForm, invoicePrefix: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quotation Prefix</label>
                <input
                  value={bizForm.quotationPrefix}
                  onChange={(e) => setBizForm({ ...bizForm, quotationPrefix: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Prefix</label>
                <input
                  value={bizForm.purchasePrefix}
                  onChange={(e) => setBizForm({ ...bizForm, purchasePrefix: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!activeBusiness?.permissions.canManageSettings}
              className="rounded-lg bg-[#0F294A] px-5 py-2 text-xs font-medium text-white hover:bg-[#163866] disabled:opacity-50"
            >
              {activeBusiness?.permissions.canManageSettings
                ? 'Save Business Settings'
                : 'Owner Role Required to Edit'}
            </button>
          </div>
        </form>
      )}

      {tab === 'team' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Shield className="h-4 w-4 text-[#0F294A]" />
              <span>Your Current Role: <strong className="capitalize text-slate-900">{activeBusiness?.role}</strong></span>
            </div>
            {activeBusiness?.permissions.canManageEmployees && (
              <button
                type="button"
                onClick={() => setEmpModal(true)}
                className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Team Member</span>
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role & Dept</th>
                  <th className="px-4 py-3 text-right">Salary / Mo</th>
                  <th className="px-4 py-3 text-right">Employee Sales</th>
                  <th className="px-4 py-3 text-right">Today Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => {
                  const today = new Date().toISOString().slice(0, 10);
                  const todayRec = attendance.find((a) => a.memberId === emp.id && a.date === today);
                  return (
                    <tr key={emp.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{emp.name}</div>
                        <div className="text-[11px] text-slate-500">{emp.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="capitalize font-semibold text-[#0F294A]">{emp.role}</div>
                        <div className="text-[11px] text-slate-500">
                          {emp.designation} · {emp.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(emp.salaryMonthly)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatINR(emp.salesTotal)} ({emp.invoicesCount} inv)
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(['present', 'half_day', 'absent'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => markAttendance(emp.id, st)}
                              className={`rounded px-2 py-1 text-[11px] capitalize border ${
                                todayRec?.status === st
                                  ? st === 'present'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : st === 'absent'
                                    ? 'bg-red-600 text-white border-red-600'
                                    : 'bg-amber-600 text-white border-amber-600'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {st.replace('_', ' ')}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-3">
              <CalendarCheck className="h-4 w-4 text-[#0F294A]" />
              <span>Recent Attendance Log</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {attendance.slice(0, 6).map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-200 p-3 flex justify-between items-center">
                  <div>
                    <div className="font-medium text-slate-900">{a.memberName}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatDate(a.date)} · {a.checkIn}–{a.checkOut}
                    </div>
                  </div>
                  <span className="capitalize font-semibold text-emerald-700">{a.status.replace('_', ' ')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Activity Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(a.timestamp).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{a.userName}</td>
                  <td className="px-4 py-2.5 font-mono text-[#0F294A]">{a.action}</td>
                  <td className="px-4 py-2.5 text-slate-700">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Official App Brand Identity</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Displayed consistently across the opening screen, login, navigation bar, and profile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={triggerSplashPreview}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-100 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 text-[#DC2626]" />
                  <span>Preview Splash</span>
                </button>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex h-32 w-52 sm:w-60 shrink-0 items-center justify-center rounded-lg bg-white p-2 border border-slate-200">
                  <img src={logoUrl} alt={BRAND_NAME} className="h-full w-full object-contain" />
                </div>
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div className="font-display text-sm font-bold text-[#0F294A]">{BRAND_NAME}</div>
                  <div className="text-xs font-medium text-slate-600">{BRAND_TAGLINE}</div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163866]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Logo File</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setCustomBrandLogo(reader.result);
                              setMessage('Official Spare Parts Industries logo updated across the app.');
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomBrandLogo(null);
                          setMessage('Restored default Spare Parts Industries logo.');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset Default</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={saveProfile} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-14 items-center justify-center rounded-lg bg-white border border-slate-200 p-1 shrink-0">
                  <img src={logoUrl} alt={BRAND_NAME} className="h-full w-full object-contain" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Your Account Profile</h3>
                  <div className="text-[11px] text-slate-500">{BRAND_NAME}</div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  disabled
                  value={user?.email || ''}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Update Profile
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Your Business Workspaces ({businesses.length})</h3>
            <p className="text-xs text-slate-500">
              Each business maintains completely isolated invoices, customers, inventory, and ledgers.
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Business</th>
                    <th className="px-3 py-2.5 font-medium">Type of Business</th>
                    <th className="px-3 py-2.5 font-medium">Location & GSTIN</th>
                    <th className="px-3 py-2.5 font-medium text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businesses.map((b) => (
                    <tr key={b.id} className={b.id === activeBusiness?.id ? 'bg-slate-50/80' : ''}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{b.name}</div>
                        <div className="text-[11px] text-slate-500 capitalize">Role: {b.role}</div>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#0F294A]">{b.businessType}</td>
                      <td className="px-3 py-2.5 text-slate-600">
                        <div>{b.city}</div>
                        <div className="text-[11px] font-mono text-slate-500">{b.gstin || 'N/A'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {b.id === activeBusiness?.id ? (
                          <span className="text-xs font-semibold text-emerald-700">Active</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => switchBusiness(b.id)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium hover:bg-slate-100"
                          >
                            Switch
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {newBizModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={createBusiness} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Register New Business Workspace</h3>
              <button type="button" onClick={closeNewBizModal}>
                <X className="h-4 w-4" />
              </button>
            </div>
            {newBizError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {newBizError}
              </div>
            )}
            <input
              required
              placeholder="Business Name"
              value={newBizForm.name}
              onChange={(e) => setNewBizForm({ ...newBizForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Type of Business / Industry</label>
              <select
                value={newBizUseCustom ? CUSTOM_INDUSTRY_OPTION : newBizForm.businessType}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_INDUSTRY_OPTION) {
                    setNewBizUseCustom(true);
                  } else {
                    setNewBizUseCustom(false);
                    setNewBizForm({ ...newBizForm, businessType: val as BusinessType });
                  }
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {BUSINESS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value={CUSTOM_INDUSTRY_OPTION}>+ Create Custom Industry Type...</option>
              </select>
            </div>
            {newBizUseCustom && (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Custom Industry Name
                  </label>
                  <input
                    required
                    placeholder="e.g. Solar & Renewable Energy, Textile Machinery"
                    value={newBizCustomIndustry}
                    onChange={(e) => setNewBizCustomIndustry(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#0F294A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Starter Product Categories (optional, comma-separated)
                  </label>
                  <input
                    placeholder="e.g. Solar Panels, Inverters, Mounting Kits"
                    value={newBizCustomCategories}
                    onChange={(e) => setNewBizCustomCategories(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#0F294A] focus:outline-none"
                  />
                </div>
              </div>
            )}
            <input
              placeholder="GSTIN (Optional)"
              value={newBizForm.gstin}
              onChange={(e) => setNewBizForm({ ...newBizForm, gstin: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono uppercase"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="City"
                value={newBizForm.city}
                onChange={(e) => setNewBizForm({ ...newBizForm, city: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="State"
                value={newBizForm.stateName}
                onChange={(e) => setNewBizForm({ ...newBizForm, stateName: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Code"
                value={newBizForm.stateCode}
                onChange={(e) => setNewBizForm({ ...newBizForm, stateCode: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={closeNewBizModal} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingBiz}
                className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {creatingBiz ? 'Creating...' : 'Create Workspace'}
              </button>
            </div>
          </form>
        </div>
      )}

      {empModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={addEmployee} className="w-full max-w-md rounded-xl bg-white p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-base">Add Team Member</h3>
              <button type="button" onClick={() => setEmpModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              placeholder="Full Name"
              value={empForm.name}
              onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={empForm.email}
              onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={empForm.role}
                onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as UserRole })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="staff">Staff / Employee</option>
                <option value="manager">Manager</option>
                <option value="owner">Owner / Admin</option>
              </select>
              <input
                type="number"
                placeholder="Monthly Salary (₹)"
                value={empForm.salaryMonthly}
                onChange={(e) => setEmpForm({ ...empForm, salaryMonthly: Number(e.target.value) || 0 })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Department"
                value={empForm.department}
                onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Designation"
                value={empForm.designation}
                onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <input
              type="password"
              placeholder="Initial Password (default: Welcome@2026)"
              value={empForm.password}
              onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEmpModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-medium text-white">
                Save Employee
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
