import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { BRAND_NAME, useBrandLogo } from '../lib/brand.ts';
import type { BusinessNotification, BusinessType, Customer, Product, SalesInvoice, Supplier } from '../shared/types.ts';

export type NavKey =
  | 'dashboard'
  | 'sales'
  | 'quotations'
  | 'purchases'
  | 'parties'
  | 'products'
  | 'inventory'
  | 'daybook'
  | 'finance'
  | 'gst'
  | 'reports'
  | 'nearby'
  | 'ai'
  | 'settings';

interface NavGroup {
  label: string;
  items: { key: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operations',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { key: 'sales', label: 'Sales & Invoices', icon: Receipt },
      { key: 'quotations', label: 'Quotations', icon: FileText },
      { key: 'purchases', label: 'Purchases', icon: ShoppingBag },
    ],
  },
  {
    label: 'Catalog & Stock',
    items: [
      { key: 'products', label: 'Products & Services', icon: Package },
      { key: 'inventory', label: 'Stock & Warehouses', icon: Warehouse },
      { key: 'parties', label: 'Parties & Care', icon: Users },
    ],
  },
  {
    label: 'Finance & Tax',
    items: [
      { key: 'daybook', label: 'Day Book', icon: BookOpen },
      { key: 'finance', label: 'Payments & Ledger', icon: ArrowLeftRight },
      { key: 'gst', label: 'GST & Taxation', icon: FileSpreadsheet },
      { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Intelligence & Org',
    items: [
      { key: 'ai', label: 'AI Business Analyst', icon: Bot },
      { key: 'nearby', label: 'Companies Near Me', icon: MapPin },
      { key: 'settings', label: 'Team & Settings', icon: Settings },
    ],
  },
];

interface Props {
  activeNav: NavKey;
  onNavigate: (key: NavKey, subAction?: string) => void;
  children: React.ReactNode;
}

export function LayoutShell({ activeNav, onNavigate, children }: Props) {
  const { user, businesses, activeBusiness, switchBusiness, switchIndustryCatalog, logout, apiFetch } = useAuth();
  const { logoUrl } = useBrandLogo();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bizOpen, setBizOpen] = useState(false);
  const [switchingIndustry, setSwitchingIndustry] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Operations: true,
    'Catalog & Stock': true,
    'Finance & Tax': true,
    'Intelligence & Org': true,
  });

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const [notifications, setNotifications] = useState<BusinessNotification[]>([]);
  const [searchIndex, setSearchIndex] = useState<{
    customers: Customer[];
    suppliers: Supplier[];
    products: Product[];
    invoices: SalesInvoice[];
  }>({ customers: [], suppliers: [], products: [], invoices: [] });

  useEffect(() => {
    if (!activeBusiness) return;
    apiFetch<BusinessNotification[]>('/api/notifications')
      .then(setNotifications)
      .catch(() => {});
  }, [activeBusiness, activeNav, apiFetch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setBizOpen(false);
        setQuickOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen || !activeBusiness) return;
    Promise.all([
      apiFetch<Customer[]>('/api/customers'),
      apiFetch<Supplier[]>('/api/suppliers'),
      apiFetch<Product[]>('/api/products'),
      apiFetch<SalesInvoice[]>('/api/sales-invoices'),
    ])
      .then(([customers, suppliers, products, invoices]) => {
        setSearchIndex({ customers, suppliers, products, invoices });
      })
      .catch(() => {});
  }, [searchOpen, activeBusiness, apiFetch]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; title: string; subtitle: string; nav: NavKey }[] = [];
    searchIndex.invoices
      .filter((i) => i.invoiceNumber.toLowerCase().includes(q) || i.customerName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((i) =>
        results.push({ type: 'Invoice', title: i.invoiceNumber, subtitle: i.customerName, nav: 'sales' })
      );
    searchIndex.products
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.includes(q))
      .slice(0, 4)
      .forEach((p) =>
        results.push({ type: 'Product', title: p.name, subtitle: `${p.sku} · HSN ${p.hsnCode}`, nav: 'products' })
      );
    searchIndex.customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 4)
      .forEach((c) =>
        results.push({ type: 'Customer', title: c.name, subtitle: c.city || c.phone, nav: 'parties' })
      );
    searchIndex.suppliers
      .filter((s) => s.name.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((s) =>
        results.push({ type: 'Supplier', title: s.name, subtitle: s.city || s.phone, nav: 'parties' })
      );
    return results;
  }, [searchQuery, searchIndex]);

  const activeNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeNav)?.label || 'Dashboard';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B192C] text-white select-none">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between px-3 border-b border-white/[0.08] border-t-2 border-t-[#DC2626]">
        {!collapsed ? (
          <div className="flex h-11 flex-1 mr-2 items-center justify-center rounded-lg bg-white px-2.5 py-1 shadow-sm overflow-hidden">
            <img src={logoUrl} alt={BRAND_NAME} className="h-full w-full object-contain" />
          </div>
        ) : (
          <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-white p-0.5 shadow-sm">
            <img src={logoUrl} alt={BRAND_NAME} className="h-full w-full object-contain" />
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-md p-1.5 text-slate-400 hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Embedded Quick Search inside Sidebar */}
      {!collapsed && (
        <div className="px-3 pt-3 pb-1">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center justify-between rounded-lg bg-white/[0.06] border border-white/[0.08] px-3 py-1.5 text-xs text-slate-400 hover:bg-white/[0.1] hover:text-slate-200 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </span>
            <kbd className="font-mono text-[10px] text-slate-400 bg-white/[0.06] px-1.5 py-0.5 rounded">⌘K</kbd>
          </button>
        </div>
      )}

      {/* Collapsible Accordion Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3">
        {NAV_GROUPS.map((group) => {
          const isOpen = openGroups[group.label] ?? true;
          return (
            <div key={group.label}>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  className="w-full flex items-center justify-between px-2.5 py-1 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400/90 hover:text-slate-200 transition-colors"
                >
                  <span>{group.label}</span>
                  <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                </button>
              )}
              {(collapsed || isOpen) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeNav === item.key;
                    const showLowStockCount = item.key === 'inventory' && unreadCount > 0;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          onNavigate(item.key);
                          setMobileOpen(false);
                        }}
                        title={collapsed ? item.label : undefined}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#172E4D] text-white border border-white/10 shadow-sm'
                            : 'text-slate-300/90 hover:bg-white/[0.06] hover:text-white border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!collapsed && showLowStockCount && (
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">{unreadCount}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom User Card */}
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('settings');
              setMobileOpen(false);
            }}
            title="View Profile & Brand Identity"
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-lg hover:bg-white/5 p-1 -m-1 transition-colors"
          >
            <div className="relative h-8 w-12 shrink-0 rounded-md bg-white px-1 py-0.5 border border-slate-300 flex items-center justify-center">
              <img src={logoUrl} alt={BRAND_NAME} className="h-full w-full object-contain" />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">{user?.name}</div>
                <div className="truncate text-[11px] text-slate-300 capitalize">{activeBusiness?.role || 'Owner'}</div>
              </div>
            )}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#EEF3F8] text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-[#0B192C] ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="lg:hidden flex h-9 w-14 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 px-1 py-0.5">
              <img src={logoUrl} alt={BRAND_NAME} className="h-full w-full object-contain" />
            </div>

            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="truncate font-medium text-slate-500">{activeBusiness?.name}</span>
              <span aria-hidden="true" className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap">{activeNavLabel}</span>
            </div>
            <div className="sm:hidden font-semibold text-sm text-slate-900 truncate">{activeNavLabel}</div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-[#F4F7FA] px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100 whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden md:inline">Search Spare Parts Industries...</span>
              <span className="md:hidden">Search</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-slate-400 bg-white border border-slate-200 px-1.5 py-0.5 rounded">⌘K</kbd>
            </button>

            {/* Business Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setBizOpen((v) => !v);
                  setNotifOpen(false);
                  setQuickOpen(false);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Building2 className="h-3.5 w-3.5 text-[#0F294A]" />
                <span className="hidden xl:inline max-w-[140px] truncate">{activeBusiness?.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {bizOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg p-2 z-40">
                  <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                    Switch Business Workspace ({businesses.length})
                  </div>
                  <div className="space-y-1 mt-1 max-h-56 overflow-y-auto pr-0.5">
                    {businesses.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          switchBusiness(b.id);
                          setBizOpen(false);
                        }}
                        className={`w-full text-left rounded-lg px-2.5 py-2 text-xs transition-colors ${
                          b.id === activeBusiness?.id
                            ? 'bg-slate-100 font-semibold text-[#0F294A]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="truncate">{b.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {b.businessType} · {b.city} · {b.role}
                        </div>
                      </button>
                    ))}
                  </div>

                  {(activeBusiness?.role === 'owner' || activeBusiness?.role === 'manager') && (
                    <div className="border-t border-slate-100 mt-2 pt-2">
                      <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                        Switch Active Workspace Industry & Products
                      </div>
                      <div className="space-y-0.5 mt-1">
                        {(
                          [
                            'Automobile Industry',
                            'Industrial Machinery Industry',
                            'Electrical Industry',
                            'Electronics Industry',
                            'Construction and Heavy Equipments',
                          ] as BusinessType[]
                        ).map((ind) => {
                          const isCurrent = activeBusiness?.businessType === ind;
                          return (
                            <button
                              key={ind}
                              type="button"
                              disabled={switchingIndustry}
                              onClick={async () => {
                                setSwitchingIndustry(true);
                                try {
                                  await switchIndustryCatalog(ind);
                                  setBizOpen(false);
                                } finally {
                                  setSwitchingIndustry(false);
                                }
                              }}
                              className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                                isCurrent
                                  ? 'bg-[#0F294A]/10 font-semibold text-[#0F294A]'
                                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <span className="truncate">{ind}</span>
                              {isCurrent && <span className="text-[10px] text-[#0F294A]">Active</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-slate-100 mt-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBizOpen(false);
                        onNavigate('settings', 'new-business');
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      <span>Add Another Business</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setBizOpen(false);
                  setQuickOpen(false);
                }}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-lg z-40">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <span className="text-xs font-semibold text-slate-900">Alerts & Notifications</span>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-[11px] font-medium text-[#0F294A] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">No active alerts.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markRead(n.id);
                            if (n.type === 'low_stock') onNavigate('inventory');
                            if (n.type === 'overdue_invoice') onNavigate('sales');
                            if (n.type === 'pending_quotation') onNavigate('quotations');
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            n.read ? 'opacity-60' : 'bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                n.severity === 'critical'
                                  ? 'text-red-700'
                                  : n.severity === 'warning'
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {n.title}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">{n.createdAt.slice(0, 10)}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Action Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen((v) => !v);
                  setNotifOpen(false);
                  setBizOpen(false);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163866] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Quick Action</span>
              </button>
              {quickOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      onNavigate('sales', 'new');
                    }}
                    className="w-full text-left rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    + New Sales Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      onNavigate('quotations', 'new');
                    }}
                    className="w-full text-left rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    + New Quotation
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      onNavigate('purchases', 'new');
                    }}
                    className="w-full text-left rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    + New Purchase Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      onNavigate('finance', 'new-payment');
                    }}
                    className="w-full text-left rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    + Record Payment In/Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 pt-20 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoices, products, SKUs, barcodes, customers, suppliers..."
                className="flex-1 text-sm text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {searchQuery.trim() === '' ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Type to search across {activeBusiness?.name}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No matching records found.</div>
              ) : (
                searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                      onNavigate(res.nav);
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">{res.title}</div>
                      <div className="text-xs text-slate-500">{res.subtitle}</div>
                    </div>
                    <span className="text-xs font-medium text-[#0F294A]">{res.type}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
