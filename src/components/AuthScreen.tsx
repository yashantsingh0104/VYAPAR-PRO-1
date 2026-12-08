import { useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, KeyRound, Lock, Mail, Phone, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { BRAND_NAME, BRAND_TAGLINE, useBrandLogo } from '../lib/brand.ts';
import { BUSINESS_TYPES } from '../shared/types.ts';

export function AuthScreen() {
  const { demoLogin, login, register } = useAuth();
  const { logoUrl } = useBrandLogo();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Login state
  const [email, setEmail] = useState('demo@vyaparpro.in');
  const [password, setPassword] = useState('Demo@2026');

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [bizName, setBizName] = useState('');
  const [bizType, setBizType] = useState('Wholesaler');
  const [bizUseCustom, setBizUseCustom] = useState(false);
  const [customBizType, setCustomBizType] = useState('');
  const [customCategories, setCustomCategories] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [stateCode, setStateCode] = useState('27');
  const [city, setCity] = useState('Mumbai');

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const handleDemo = async () => {
    setError('');
    setLoading(true);
    try {
      await demoLogin();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start demo workspace');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const effectiveType = (bizUseCustom ? customBizType : bizType).trim();
    if (!effectiveType) {
      setError('Please enter your custom industry name.');
      return;
    }
    setLoading(true);
    try {
      await register({
        name: regName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        businessName: bizName,
        businessType: effectiveType,
        ...(bizUseCustom && customCategories.trim() ? { customCategories: customCategories.trim() } : {}),
        gstin,
        stateName,
        stateCode,
        city,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate reset code');
      setInfo(`Verification code generated: ${data.resetCodePreview}`);
      setResetStep('confirm');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reset request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password reset failed');
      setInfo('Password updated. Sign in with your new credentials.');
      setMode('login');
      setEmail(resetEmail);
      setPassword('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EEF3F8] flex flex-col lg:flex-row">
      {/* Left Brand & Value Column */}
      <div className="lg:w-[46%] bg-[#0B192C] text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#DC2626] via-[#94A3B8] to-[#0B192C]" />
        <div>
          <div className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 shadow-sm">
            <img src={logoUrl} alt={BRAND_NAME} className="h-20 sm:h-24 w-auto max-w-[280px] object-contain" />
          </div>

          <div className="mt-10 max-w-md space-y-6">
            <h1 className="font-display text-3xl lg:text-4xl font-bold leading-tight text-balance">
              Accounting, GST billing, inventory & ledgers in one unified system.
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Built for automotive and industrial spare parts suppliers, wholesalers, distributors, and manufacturers.
              Every invoice, stock movement, payment, and GST return runs through one automated engine.
            </p>

            <div className="space-y-3 pt-2 text-sm text-slate-200">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-4 w-4 text-[#DC2626] shrink-0" />
                <span>Automated GST (CGST, SGST, IGST) & GSTR-1 / 3B preparation</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-4 w-4 text-[#DC2626] shrink-0" />
                <span>Real-time FIFO & weighted-average stock valuation</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-4 w-4 text-[#DC2626] shrink-0" />
                <span>Multi-business isolation with Owner, Manager & Staff roles</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-4 w-4 text-[#DC2626] shrink-0" />
                <span>Live database-grounded AI Business Analyst</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/15 pt-6 flex items-center justify-between text-xs text-slate-300">
          <span>Automotive, Machinery, Electrical & Heavy Equipment Catalogs Ready</span>
          <ShieldCheck className="h-4 w-4 text-[#DC2626]" />
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 bg-[#EEF3F8]">
        {/* Mobile Brand Identity Card */}
        <div className="lg:hidden mb-5 flex flex-col items-center text-center">
          <div className="rounded-xl bg-white px-4 py-2.5 border border-slate-200 shadow-sm">
            <img src={logoUrl} alt={BRAND_NAME} className="h-20 w-auto max-w-[250px] object-contain" />
          </div>
        </div>

        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
          {/* Quick Demo Banner */}
          <button
            type="button"
            onClick={handleDemo}
            disabled={loading}
            className="w-full mb-6 flex items-center justify-between rounded-lg bg-[#0F294A] px-4 py-3 text-left text-white hover:bg-[#163866] transition-colors disabled:opacity-60 border-b-2 border-[#DC2626]"
          >
            <div>
              <div className="text-sm font-semibold">Enter Demo Business Workspace</div>
              <div className="text-xs text-slate-300">Owner access · Multi-industry workspaces ready</div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#DC2626]" />
          </button>

          {/* Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register Business
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError('');
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'forgot' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reset Password
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
              {info}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#0F294A]"
                    placeholder="you@company.in"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg border border-slate-900 bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign In to VyaparPro'}
              </button>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                <div className="font-medium text-slate-700">Role-based test accounts:</div>
                <div className="flex justify-between">
                  <span>Owner: demo@vyaparpro.in</span>
                  <span className="font-mono">Demo@2026</span>
                </div>
                <div className="flex justify-between">
                  <span>Manager: priya.nair@vyaparpro.in</span>
                  <span className="font-mono">Manager@2026</span>
                </div>
                <div className="flex justify-between">
                  <span>Staff: vikram.patel@vyaparpro.in</span>
                  <span className="font-mono">Staff@2026</span>
                </div>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <div className="relative">
                    <UserIcon className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-2 text-xs"
                      placeholder="Aarav Mehta"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <div className="relative">
                    <Phone className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-2 text-xs"
                      placeholder="+91 98200 00000"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    placeholder="owner@business.in"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    placeholder="Min 6 chars"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
                <div className="relative">
                  <Building2 className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs"
                    placeholder="Mehta Trading Co."
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type of Business</label>
                  <select
                    value={bizUseCustom ? '__custom__' : bizType}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setBizUseCustom(true);
                      } else {
                        setBizUseCustom(false);
                        setBizType(val);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    <option value="__custom__">+ Create Custom Industry Type...</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN (Optional)</label>
                  <input
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono uppercase"
                    placeholder="27AABCM1234K1Z5"
                  />
                </div>
              </div>

              {bizUseCustom && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">Custom Industry Name</label>
                    <input
                      required
                      value={customBizType}
                      onChange={(e) => setCustomBizType(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      placeholder="e.g. Solar & Renewable Energy"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Starter Categories (Optional)</label>
                    <input
                      value={customCategories}
                      onChange={(e) => setCustomCategories(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      placeholder="Panels, Inverters, Cables"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
                  <input
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">State Code</label>
                  <input
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono"
                    maxLength={2}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163866] transition-colors disabled:opacity-60"
              >
                {loading ? 'Creating Workspace...' : 'Create Account & Business'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <div className="space-y-4">
              {resetStep === 'request' ? (
                <form onSubmit={handleRequestReset} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Registered Email</label>
                    <div className="relative">
                      <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
                        placeholder="demo@vyaparpro.in"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163866]"
                  >
                    {loading ? 'Sending...' : 'Generate Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmReset} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">6-Digit Code</label>
                    <input
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                      placeholder="123456"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163866]"
                  >
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
